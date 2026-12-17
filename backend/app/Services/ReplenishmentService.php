<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductRequest;
use App\Models\PurchaseOrderItem;
use App\Models\ReorderPolicy;
use App\Models\ReplenishmentRecommendation;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\VendorQuotationItem;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ReplenishmentService
{
    private const GLOBAL_SCOPE = 'all';

    private array $metricSnapshotCache = [];

    public function __construct(private ProductRequestService $productRequestService)
    {
    }

    public function run(?int $companyId = null): Collection
    {
        $policies = $this->resolveEffectivePolicies($companyId);
        $metricSnapshots = $this->buildMetricSnapshots($policies);

        return $policies->map(fn (ReorderPolicy $policy) => $this->generateRecommendation($policy, $metricSnapshots))
            ->filter();
    }

    public function generateRecommendation(ReorderPolicy $policy, ?array $metricSnapshots = null): ?ReplenishmentRecommendation
    {
        $product = $policy->product;

        if (!$product) {
            return null;
        }

        $metricSnapshots = $metricSnapshots ?? $this->snapshotMetricsForPolicy($policy);

        $availableQty = $this->resolveMetric($metricSnapshots['available'], $policy->productId, $policy->sectorId);
        $onOrderQty = $this->resolveMetric($metricSnapshots['on_order'], $policy->productId, $policy->sectorId);
        $inTransitQty = $this->resolveMetric($metricSnapshots['in_transit'], $policy->productId, $policy->sectorId);
        $dailyDemandRate = $policy->dailyDemandRate > 0
            ? (float) $policy->dailyDemandRate
            : $this->resolveMetric($metricSnapshots['daily_demand'], $policy->productId, $policy->sectorId);
        $leadTimeDays = $policy->leadTimeDays > 0
            ? (int) $policy->leadTimeDays
            : (int) ($product->leadTimeDays ?? 0);
        $safetyStockQty = $policy->safetyStockQty > 0
            ? (float) $policy->safetyStockQty
            : (float) ($product->safetyStock ?? 0);
        $effectiveStock = $availableQty + $onOrderQty + $inTransitQty;
        $stockCoverDays = $dailyDemandRate > 0 ? round($effectiveStock / $dailyDemandRate, 2) : 9999.0;
        $leadTimeNeed = ($dailyDemandRate * $leadTimeDays) + $safetyStockQty;
        $recommendedQty = max(
            (float) $policy->preferredOrderQty,
            round(max($leadTimeNeed - $effectiveStock, 0), 4)
        );

        if ($recommendedQty <= 0 && $stockCoverDays >= $leadTimeDays && $effectiveStock > ($policy->reorderPointQty ?: 0)) {
            return null;
        }

        return ReplenishmentRecommendation::query()->updateOrCreate(
            [
                'companyId' => $policy->companyId,
                'productId' => $policy->productId,
                'sectorId' => $policy->sectorId,
                'status' => 'open',
            ],
            [
                'vendorId' => $policy->vendorId,
                'policyId' => $policy->id,
                'currentAvailableQty' => $availableQty,
                'onOrderQty' => $onOrderQty,
                'inTransitQty' => $inTransitQty,
                'dailyDemandRate' => $dailyDemandRate,
                'stockCoverDays' => $stockCoverDays,
                'leadTimeDays' => $leadTimeDays,
                'recommendedQty' => $recommendedQty,
                'reason' => $this->buildReason($product, $stockCoverDays, $leadTimeDays, $safetyStockQty),
            ]
        );
    }

    public function calculateDailyDemandRate(int $productId, ?int $sectorId = null): float
    {
        $issuedQty = StockLedger::query()
            ->where('productId', $productId)
            ->where('transactionType', 'issue')
            ->where('transactionDate', '>=', now()->subDays(30))
            ->when($sectorId !== null, fn ($query) => $query->where('sectorId', $sectorId))
            ->sum('outQty');

        return round(((float) $issuedQty) / 30, 4);
    }

    public function convertRecommendationToRequest(ReplenishmentRecommendation $recommendation, int $userId, array $overrides = []): ProductRequest
    {
        if ($recommendation->status === 'converted' && $recommendation->convertedRequest) {
            return $recommendation->convertedRequest;
        }

        $recommendation->loadMissing(['product', 'policy']);

        if ((float) $recommendation->recommendedQty <= 0) {
            throw new InvalidArgumentException('Recommendation quantity must be positive before conversion.');
        }

        $policy = $recommendation->policy;
        $product = $recommendation->product;

        return DB::transaction(function () use ($recommendation, $userId, $overrides, $policy, $product) {
            $request = ProductRequest::query()->create([
                'requestNo' => $this->productRequestService->generateRequestNo(),
                'requestType' => $overrides['requestType'] ?? 'consumption',
                'companyId' => $recommendation->companyId,
                'sectorId' => $recommendation->sectorId ?? $overrides['sectorId'],
                'departmentId' => $overrides['departmentId'] ?? null,
                'projectId' => $overrides['projectId'] ?? null,
                'priority' => $overrides['priority'] ?? 'high',
                'requiredDate' => $overrides['requiredDate'] ?? now()->addDays(max((int) $recommendation->leadTimeDays, 1))->toDateString(),
                'reason' => $overrides['reason'] ?? $recommendation->reason,
                'justification' => $overrides['justification'] ?? 'Auto-generated from replenishment recommendation.',
                'status' => 'draft',
                'createdBy' => $userId,
            ]);

            $request->items()->create([
                'productId' => $recommendation->productId,
                'requestedQty' => $recommendation->recommendedQty,
                'unit' => $product?->unit?->name ?? null,
                'estimatedUnitPrice' => $this->estimateUnitPrice($recommendation->productId, $policy?->vendorId),
                'remarks' => 'Generated from replenishment recommendation #' . $recommendation->id,
                'status' => 'pending',
            ]);

            $this->productRequestService->updateTotalAmount($request->fresh('items'));

            $recommendation->update([
                'status' => 'converted',
                'convertedRequestId' => $request->id,
            ]);

            return $request->fresh(['items.product']);
        });
    }

    private function getAvailableQty(int $productId, ?int $sectorId = null): float
    {
        // Issuable stock only — in_custody rows must not count toward reorder need.
        return (float) Stock::query()
            ->where('productId', $productId)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->when($sectorId !== null, fn ($query) => $query->where('sectorId', $sectorId))
            ->sum('availableQty');
    }

    private function getOnOrderQty(int $productId, ?int $sectorId = null): float
    {
        return (float) PurchaseOrderItem::query()
            ->where('productId', $productId)
            ->whereHas('purchaseOrder', function ($query) use ($sectorId) {
                $query->whereNotIn('status', ['cancelled', 'closed']);

                if ($sectorId !== null) {
                    $query->where('sectorId', $sectorId);
                }
            })
            ->get()
            ->sum(fn (PurchaseOrderItem $item) => max(((float) $item->quantity) - ((float) $item->receivedQty), 0));
    }

    private function getInTransitQty(int $productId, ?int $sectorId = null): float
    {
        return (float) Stock::query()
            ->where('productId', $productId)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->when($sectorId !== null, fn ($query) => $query->where('sectorId', $sectorId))
            ->sum('inTransitQty');
    }

    private function buildReason(Product $product, float $stockCoverDays, int $leadTimeDays, float $safetyStockQty): string
    {
        $label = $product->productName ?? $product->name ?? ('Product #' . $product->id);

        return "Projected stock cover for {$label} is {$stockCoverDays} day(s), below lead-time requirement {$leadTimeDays} day(s) with safety stock {$safetyStockQty}.";
    }

    private function estimateUnitPrice(int $productId, ?int $vendorId = null): float
    {
        $purchaseOrderPrice = PurchaseOrderItem::query()
            ->where('productId', $productId)
            ->when($vendorId !== null, function ($query) use ($vendorId) {
                $query->whereHas('purchaseOrder', fn ($builder) => $builder->where('vendorId', $vendorId));
            })
            ->orderByDesc('id')
            ->value('unitPrice');

        if ($purchaseOrderPrice !== null) {
            return (float) $purchaseOrderPrice;
        }

        $quotationPrice = VendorQuotationItem::query()
            ->where('productId', $productId)
            ->where('isAwarded', true)
            ->when($vendorId !== null, function ($query) use ($vendorId) {
                $query->whereHas('quotation', function ($builder) use ($vendorId) {
                    $builder->where('vendorId', $vendorId)
                        ->whereIn('status', ['selected', 'approved']);
                });
            })
            ->when($vendorId === null, function ($query) {
                $query->whereHas('quotation', fn ($builder) => $builder->whereIn('status', ['selected', 'approved']));
            })
            ->orderByDesc('id')
            ->value('unitPrice');

        return (float) ($quotationPrice ?? 0);
    }

    private function resolveEffectivePolicies(?int $companyId = null): Collection
    {
        $policies = ReorderPolicy::query()
            ->with(['product'])
            ->where('isActive', true)
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->get();

        return $policies
            ->groupBy(fn (ReorderPolicy $policy) => $policy->companyId . '-' . $policy->productId)
            ->flatMap(function (Collection $group) {
                $sectorPolicies = $group->filter(fn (ReorderPolicy $policy) => $policy->sectorId !== null)->values();

                if ($sectorPolicies->isNotEmpty()) {
                    return $sectorPolicies;
                }

                return $group->filter(fn (ReorderPolicy $policy) => $policy->sectorId === null)->values();
            })
            ->values();
    }

    private function buildMetricSnapshots(Collection $policies): array
    {
        if ($policies->isEmpty()) {
            return [
                'available' => ['global' => [], 'sector' => []],
                'on_order' => ['global' => [], 'sector' => []],
                'in_transit' => ['global' => [], 'sector' => []],
                'daily_demand' => ['global' => [], 'sector' => []],
            ];
        }

        $productIds = $policies->pluck('productId')->filter()->unique()->values();
        $sectorIds = $policies->pluck('sectorId')->filter(fn ($sectorId) => $sectorId !== null)->unique()->values();

        return [
            'available' => [
                'global' => $this->aggregateStockMetricByProduct($productIds, 'availableQty'),
                'sector' => $this->aggregateStockMetricByProductAndSector($productIds, $sectorIds, 'availableQty'),
            ],
            'on_order' => [
                'global' => $this->aggregateOpenOrderQtyByProduct($productIds),
                'sector' => $this->aggregateOpenOrderQtyByProductAndSector($productIds, $sectorIds),
            ],
            'in_transit' => [
                'global' => $this->aggregateStockMetricByProduct($productIds, 'inTransitQty'),
                'sector' => $this->aggregateStockMetricByProductAndSector($productIds, $sectorIds, 'inTransitQty'),
            ],
            'daily_demand' => [
                'global' => $this->aggregateIssuedQtyByProduct($productIds),
                'sector' => $this->aggregateIssuedQtyByProductAndSector($productIds, $sectorIds),
            ],
        ];
    }

    private function aggregateStockMetricByProduct(Collection $productIds, string $column): array
    {
        // Reorder metrics (availableQty / inTransitQty) count issuable,
        // available-pool stock only — in_custody rows are excluded.
        return Stock::query()
            ->select('productId', DB::raw(sprintf('SUM("%s") as total_metric', $column)))
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->whereIn('productId', $productIds)
            ->groupBy('productId')
            ->get()
            ->mapWithKeys(fn ($row) => [(int) $row->productId => (float) $row->total_metric])
            ->all();
    }

    private function aggregateStockMetricByProductAndSector(Collection $productIds, Collection $sectorIds, string $column): array
    {
        if ($sectorIds->isEmpty()) {
            return [];
        }

        return Stock::query()
            ->select('productId', 'sectorId', DB::raw(sprintf('SUM("%s") as total_metric', $column)))
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->whereIn('productId', $productIds)
            ->whereIn('sectorId', $sectorIds)
            ->groupBy('productId', 'sectorId')
            ->get()
            ->mapWithKeys(fn ($row) => [$this->metricKey((int) $row->productId, (int) $row->sectorId) => (float) $row->total_metric])
            ->all();
    }

    private function aggregateIssuedQtyByProduct(Collection $productIds): array
    {
        return StockLedger::query()
            ->select('productId', DB::raw('SUM("outQty") as total_metric'))
            ->whereIn('productId', $productIds)
            ->where('transactionType', 'issue')
            ->where('transactionDate', '>=', now()->subDays(30))
            ->groupBy('productId')
            ->get()
            ->mapWithKeys(fn ($row) => [(int) $row->productId => round(((float) $row->total_metric) / 30, 4)])
            ->all();
    }

    private function aggregateIssuedQtyByProductAndSector(Collection $productIds, Collection $sectorIds): array
    {
        if ($sectorIds->isEmpty()) {
            return [];
        }

        return StockLedger::query()
            ->select('productId', 'sectorId', DB::raw('SUM("outQty") as total_metric'))
            ->whereIn('productId', $productIds)
            ->whereIn('sectorId', $sectorIds)
            ->where('transactionType', 'issue')
            ->where('transactionDate', '>=', now()->subDays(30))
            ->groupBy('productId', 'sectorId')
            ->get()
            ->mapWithKeys(fn ($row) => [$this->metricKey((int) $row->productId, (int) $row->sectorId) => round(((float) $row->total_metric) / 30, 4)])
            ->all();
    }

    private function aggregateOpenOrderQtyByProduct(Collection $productIds): array
    {
        return PurchaseOrderItem::query()
            ->join('purchase_orders', 'purchase_order_items.poId', '=', 'purchase_orders.id')
            ->select('purchase_order_items.productId', DB::raw('SUM(GREATEST("purchase_order_items"."quantity" - COALESCE("purchase_order_items"."receivedQty", 0), 0)) as total_metric'))
            ->whereIn('purchase_order_items.productId', $productIds)
            ->whereNull('purchase_orders.deleted_at')
            ->whereNotIn('purchase_orders.status', ['cancelled', 'closed'])
            ->groupBy('purchase_order_items.productId')
            ->get()
            ->mapWithKeys(fn ($row) => [(int) $row->productId => (float) $row->total_metric])
            ->all();
    }

    private function aggregateOpenOrderQtyByProductAndSector(Collection $productIds, Collection $sectorIds): array
    {
        if ($sectorIds->isEmpty()) {
            return [];
        }

        return PurchaseOrderItem::query()
            ->join('purchase_orders', 'purchase_order_items.poId', '=', 'purchase_orders.id')
            ->select('purchase_order_items.productId', 'purchase_orders.sectorId', DB::raw('SUM(GREATEST("purchase_order_items"."quantity" - COALESCE("purchase_order_items"."receivedQty", 0), 0)) as total_metric'))
            ->whereIn('purchase_order_items.productId', $productIds)
            ->whereIn('purchase_orders.sectorId', $sectorIds)
            ->whereNull('purchase_orders.deleted_at')
            ->whereNotIn('purchase_orders.status', ['cancelled', 'closed'])
            ->groupBy('purchase_order_items.productId', 'purchase_orders.sectorId')
            ->get()
            ->mapWithKeys(fn ($row) => [$this->metricKey((int) $row->productId, (int) $row->sectorId) => (float) $row->total_metric])
            ->all();
    }

    private function resolveMetric(array $snapshot, int $productId, ?int $sectorId = null): float
    {
        if ($sectorId !== null) {
            return (float) ($snapshot['sector'][$this->metricKey($productId, $sectorId)] ?? 0.0);
        }

        return (float) ($snapshot['global'][$productId] ?? 0.0);
    }

    private function snapshotMetricsForPolicy(ReorderPolicy $policy): array
    {
        $cacheKey = $this->metricKey((int) $policy->productId, $policy->sectorId !== null ? (int) $policy->sectorId : null);

        if (!array_key_exists($cacheKey, $this->metricSnapshotCache)) {
            $this->metricSnapshotCache[$cacheKey] = $this->buildMetricSnapshots(collect([$policy]));
        }

        return $this->metricSnapshotCache[$cacheKey];
    }

    private function metricKey(int $productId, ?int $sectorId): string
    {
        return $productId . ':' . ($sectorId ?? self::GLOBAL_SCOPE);
    }
}