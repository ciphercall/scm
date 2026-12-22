<?php

namespace App\Services;

use App\Models\StockAlert;
use App\Models\StockAlertSnooze;
use App\Models\Stock;
use App\Models\Product;
use App\Models\StockLedger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;

class StockAlertService
{
    private array $movementStockSnapshots = [];

    private function productLabel(Product $product): string
    {
        return $product->productName ?? $product->name ?? ('Product #' . $product->id);
    }

    private function productCode(Product $product): ?string
    {
        return $product->productId ?? $product->sku ?? null;
    }

    /**
     * Generate all stock alerts for a company
     */
    public function generateAlerts(?int $companyId = null): array
    {
        $this->restoreExpiredSnoozes();

        $generated = [
            'low_stock' => 0,
            'out_of_stock' => 0,
            'expiring_soon' => 0,
            'expired' => 0,
            'slow_moving' => 0,
            'dead_stock' => 0,
            'overstock' => 0,
        ];

        $query = StockAlert::where('status', 'active')->where(function ($builder) {
            $builder->where('isSnoozed', false)->orWhereNull('isSnoozed');
        });

        if ($companyId !== null) {
            $query->where('companyId', $companyId);
        }

        $query->delete();

        // Generate low stock alerts
        $generated['low_stock'] = $this->generateLowStockAlerts($companyId);

        // Generate out of stock alerts
        $generated['out_of_stock'] = $this->generateOutOfStockAlerts($companyId);

        // Generate expiring alerts
        $generated['expiring_soon'] = $this->generateExpiringAlerts($companyId);

        // Generate expired alerts
        $generated['expired'] = $this->generateExpiredAlerts($companyId);

        // Generate slow moving alerts
        $generated['slow_moving'] = $this->generateSlowMovingAlerts($companyId);

        // Generate dead stock alerts
        $generated['dead_stock'] = $this->generateDeadStockAlerts($companyId);

        // Generate overstock alerts
        $generated['overstock'] = $this->generateOverstockAlerts($companyId);

        return $generated;
    }

    /**
     * Generate low stock alerts
     */
    public function generateLowStockAlerts(?int $companyId = null): int
    {
        $alerts = [];

        // Issuable stock only: in_custody rows are parked stock, not issuable.
        $availableStockBySector = Stock::query()
            ->select('productId', 'sectorId', DB::raw('SUM("availableQty") as total_available'))
            ->where('status', 'available')
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->groupBy('productId', 'sectorId');

        $products = Product::query()
            ->joinSub($availableStockBySector, 'available_stock', function ($join) {
                $join->on('products.id', '=', 'available_stock.productId');
            })
            ->leftJoin('sector_stock_policies as ssp', function ($join) {
                $join->on('ssp.productId', '=', 'products.id')
                    ->on('ssp.sectorId', '=', 'available_stock.sectorId')
                    ->where('ssp.isActive', true);
            })
            ->when($companyId !== null, fn ($query) => $query->where('products.companyId', $companyId))
            ->select([
                'products.id as product_id',
                'products.companyId as company_id',
                'products.reorderLevel as product_reorder_level',
                'products.maxQuantity as product_max_quantity',
                'products.productName as product_name',
                'available_stock.sectorId as sector_id',
                'available_stock.total_available as total_available',
                'ssp.minQty as policy_min_qty',
                'ssp.reorderLevel as policy_reorder_level',
                'ssp.maxQty as policy_max_qty',
            ])
            ->get()
            ->filter(function ($row) {
                $threshold = $this->effectiveLowStockThreshold($row);

                return $threshold > 0
                    && (float) $row->total_available > 0
                    && (float) $row->total_available <= $threshold;
            });

        foreach ($products as $product) {
            $threshold = $this->effectiveLowStockThreshold($product);
            $maxQty = $this->effectiveMaxQty($product);
            $percentage = ($threshold > 0)
                ? (((float) $product->total_available) / $threshold) * 100
                : 100;
            $severity = $percentage <= 25 ? 'critical' : ($percentage <= 50 ? 'high' : 'medium');

            $alerts[] = [
                'productId' => $product->product_id,
                'sectorId' => $product->sector_id,
                'companyId' => $product->company_id,
                'alertType' => 'low_stock',
                'currentQty' => $product->total_available,
                'thresholdQty' => $threshold,
                'reorderQty' => $maxQty,
                'message' => 'Stock level for ' . $this->productLabelFromAttributes($product->product_name, null, (int) $product->product_id) . ' is low. Current: ' . $product->total_available . ', Reorder Level: ' . $threshold,
                'severity' => $severity,
                'status' => 'active',
            ];
        }

        $count = $this->persistGeneratedAlerts($alerts);
        $this->notifyLowStock($alerts);

        return $count;
    }

    /**
     * PCNS: one notification per product per day for low stock alerts.
     * The event deep-links to the product page (stock alerts have no detail
     * route), and the daily dedupe window keeps the daily job from re-spamming.
     */
    private function notifyLowStock(array $alerts): void
    {
        if ($alerts === []) {
            return;
        }
        $eventKey = \App\Pcns\Events::key('inventory.low_stock');
        if (! \App\Pcns\Outbox::enabled($eventKey)) {
            return;
        }
        $suffix = 'low_stock:'.now()->toDateString();
        foreach ($alerts as $alert) {
            $record = \App\Pcns\Events::product($alert['productId'] ?? null);
            if (! $record) {
                continue;
            }
            DB::transaction(function () use ($eventKey, $record, $suffix) {
                \App\Pcns\Outbox::emit($eventKey, $record, ['dedupe_suffix' => $suffix]);
            });
        }
    }

    /**
     * Generate out of stock alerts
     */
    public function generateOutOfStockAlerts(?int $companyId = null): int
    {
        $alerts = [];

        // Issuable stock only: in_custody rows are parked stock, not issuable.
        $availableStockByProduct = Stock::query()
            ->select('productId', DB::raw('SUM("availableQty") as total_available'))
            ->where('status', 'available')
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->groupBy('productId');

        $recentIssuesByProduct = StockLedger::query()
            ->select('productId', DB::raw('COUNT(*) as recent_issue_count'))
            ->where('transactionType', 'issue')
            ->where('transactionDate', '>=', now()->subDays(30))
            ->groupBy('productId');

        $products = Product::query()
            ->leftJoinSub($availableStockByProduct, 'available_stock', function ($join) {
                $join->on('products.id', '=', 'available_stock.productId');
            })
            ->leftJoinSub($recentIssuesByProduct, 'recent_issues', function ($join) {
                $join->on('products.id', '=', 'recent_issues.productId');
            })
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->whereRaw('COALESCE("available_stock"."total_available", 0) = 0')
            ->whereRaw('COALESCE("recent_issues"."recent_issue_count", 0) > 0')
            ->select([
                'products.id as product_id',
                'products.companyId as company_id',
                'products.reorderLevel as reorder_level',
                'products.maxQuantity as max_quantity',
                'products.productName as product_name',
            ])
            ->get();

        foreach ($products as $product) {
            $alerts[] = [
                'productId' => $product->product_id,
                'sectorId' => null,
                'companyId' => $product->company_id,
                'alertType' => 'out_of_stock',
                'currentQty' => 0,
                'thresholdQty' => $product->reorder_level ?? 0,
                'reorderQty' => $product->max_quantity,
                    'message' => 'Product ' . $this->productLabelFromAttributes($product->product_name, null, (int) $product->product_id) . ' is out of stock with recent demand',
                'severity' => 'critical',
                'status' => 'active',
            ];
        }

        return $this->persistGeneratedAlerts($alerts);
    }

    /**
     * Generate expiring soon alerts
     */
    public function generateExpiringAlerts(?int $companyId = null, int $warningDays = 30): int
    {
        $alerts = [];

        $expiringStocks = Stock::query()
            ->with(['product:id,productName,productId,sku'])
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->whereNotNull('expiryDate')
            ->where('expiryDate', '>', now())
            ->where('expiryDate', '<=', now()->addDays($warningDays))
            ->where('availableQty', '>', 0)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->get();

        foreach ($expiringStocks as $stock) {
            $daysToExpiry = now()->diffInDays($stock->expiryDate);
            
            // Determine severity based on days to expiry
            $severity = $daysToExpiry <= 7 ? 'critical' : 
                       ($daysToExpiry <= 15 ? 'high' : 'medium');

            $alerts[] = [
                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,
                'companyId' => $stock->companyId,
                'alertType' => 'expiring_soon',
                'currentQty' => $stock->availableQty,
                'expiryDate' => $stock->expiryDate,
                'daysToExpiry' => $daysToExpiry,
                'message' => "Product {$this->productLabel($stock->product)} (Batch: {$stock->batchNo}) is expiring in {$daysToExpiry} days",
                'severity' => $severity,
                'status' => 'active',
            ];
        }

        return $this->persistGeneratedAlerts($alerts);
    }

    /**
     * Generate expired alerts
     */
    public function generateExpiredAlerts(?int $companyId = null): int
    {
        $alerts = [];
        $expiredStockIds = [];

        $expiredStocks = Stock::query()
            ->with(['product:id,productName,productId,sku'])
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->whereNotNull('expiryDate')
            ->where('expiryDate', '<', now())
            ->where('availableQty', '>', 0)
            ->where('status', '!=', 'expired')
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->get();

        foreach ($expiredStocks as $stock) {
            $alerts[] = [
                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,
                'companyId' => $stock->companyId,
                'alertType' => 'expired',
                'currentQty' => $stock->availableQty,
                'expiryDate' => $stock->expiryDate,
                'daysToExpiry' => 0,
                'message' => "Product {$this->productLabel($stock->product)} (Batch: {$stock->batchNo}) has expired. Qty: {$stock->availableQty}",
                'severity' => 'critical',
                'status' => 'active',
            ];

            $expiredStockIds[] = $stock->id;
        }

        $generatedCount = $this->persistGeneratedAlerts($alerts);

        if ($expiredStockIds !== []) {
            Stock::query()->whereIn('id', $expiredStockIds)->update(['status' => 'expired']);
        }

        return $generatedCount;
    }

    /**
     * Generate slow moving alerts (no movement in 90 days)
     */
    public function generateSlowMovingAlerts(?int $companyId = null, int $days = 90): int
    {
        $alerts = [];

        $stocks = $this->loadMovementStocks($companyId);

        foreach ($stocks as $stock) {
            $lastMovementAt = $stock->last_movement_at ? Carbon::parse($stock->last_movement_at) : null;

            if (!$lastMovementAt || $lastMovementAt->diffInDays(now()) >= $days) {
                $daysSinceMovement = $lastMovementAt?->diffInDays(now()) ?? 999;

                $alerts[] = [
                    'productId' => $stock->productId,
                    'sectorId' => $stock->sectorId,
                    'companyId' => $stock->companyId,
                    'alertType' => 'slow_moving',
                    'currentQty' => $stock->availableQty,
                    'message' => "Product {$this->productLabel($stock->product)} has no movement for {$daysSinceMovement} days",
                    'severity' => 'medium',
                    'status' => 'active',
                ];
            }
        }

        return $this->persistGeneratedAlerts($alerts);
    }

    /**
     * Generate dead stock alerts (no movement in 180 days)
     */
    public function generateDeadStockAlerts(?int $companyId = null, int $days = 180): int
    {
        $alerts = [];

        $stocks = $this->loadMovementStocks($companyId);

        foreach ($stocks as $stock) {
            $lastMovementAt = $stock->last_movement_at ? Carbon::parse($stock->last_movement_at) : null;

            if (!$lastMovementAt || $lastMovementAt->diffInDays(now()) >= $days) {
                $daysSinceMovement = $lastMovementAt?->diffInDays(now()) ?? 999;

                $alerts[] = [
                    'productId' => $stock->productId,
                    'sectorId' => $stock->sectorId,
                    'companyId' => $stock->companyId,
                    'alertType' => 'dead_stock',
                    'currentQty' => $stock->availableQty,
                    'message' => "Product {$this->productLabel($stock->product)} is dead stock. No movement for {$daysSinceMovement} days. Value: " . number_format($stock->totalValue, 2),
                    'severity' => 'high',
                    'status' => 'active',
                ];
            }
        }

        return $this->persistGeneratedAlerts($alerts);
    }

    /**
     * Generate overstock alerts
     */
    public function generateOverstockAlerts(?int $companyId = null): int
    {
        $alerts = [];

        // Overstock is measured against issuable inventory levels only.
        $stockQtyBySector = Stock::query()
            ->select('productId', 'sectorId', DB::raw('SUM("quantity") as total_quantity'))
            ->where('status', 'available')
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->groupBy('productId', 'sectorId');

        $products = Product::query()
            ->joinSub($stockQtyBySector, 'available_stock', function ($join) {
                $join->on('products.id', '=', 'available_stock.productId');
            })
            ->leftJoin('sector_stock_policies as ssp', function ($join) {
                $join->on('ssp.productId', '=', 'products.id')
                    ->on('ssp.sectorId', '=', 'available_stock.sectorId')
                    ->where('ssp.isActive', true);
            })
            ->when($companyId !== null, fn ($query) => $query->where('products.companyId', $companyId))
            ->select([
                'products.id as product_id',
                'products.companyId as company_id',
                'products.maxQuantity as product_max_quantity',
                'products.productName as product_name',
                'available_stock.sectorId as sector_id',
                'available_stock.total_quantity as total_quantity',
                'ssp.maxQty as policy_max_qty',
            ])
            ->get()
            ->filter(function ($row) {
                $maxQty = $this->effectiveMaxQty($row);

                return $maxQty > 0 && (float) $row->total_quantity > $maxQty;
            });

        foreach ($products as $product) {
            $maxQty = $this->effectiveMaxQty($product);
            $excess = (float) $product->total_quantity - $maxQty;
            $percentage = ($maxQty > 0) ? ($excess / $maxQty) * 100 : 0;
            $severity = $percentage >= 50 ? 'high' : 'medium';

            $alerts[] = [
                'productId' => $product->product_id,
                'sectorId' => $product->sector_id,
                'companyId' => $product->company_id,
                'alertType' => 'overstock',
                'currentQty' => $product->total_quantity,
                'thresholdQty' => $maxQty,
                'message' => 'Product ' . $this->productLabelFromAttributes($product->product_name, null, (int) $product->product_id) . ' is overstocked. Current: ' . $product->total_quantity . ', Max: ' . $maxQty . ', Excess: ' . $excess,
                'severity' => $severity,
                'status' => 'active',
            ];
        }

        return $this->persistGeneratedAlerts($alerts);
    }

    /**
     * Effective low-stock threshold: active sector policy reorder/min, else product reorderLevel.
     */
    private function effectiveLowStockThreshold(object $row): float
    {
        $policyReorder = isset($row->policy_reorder_level) && $row->policy_reorder_level !== null
            ? (float) $row->policy_reorder_level
            : null;
        $policyMin = isset($row->policy_min_qty) && $row->policy_min_qty !== null
            ? (float) $row->policy_min_qty
            : null;
        $productReorder = isset($row->product_reorder_level) && $row->product_reorder_level !== null
            ? (float) $row->product_reorder_level
            : (isset($row->reorder_level) && $row->reorder_level !== null ? (float) $row->reorder_level : 0.0);

        if ($policyReorder !== null && $policyReorder > 0) {
            return $policyReorder;
        }

        if ($policyMin !== null && $policyMin > 0) {
            return $policyMin;
        }

        return $productReorder > 0 ? $productReorder : 0.0;
    }

    /**
     * Effective max qty: active sector policy maxQty, else product maxQuantity.
     */
    private function effectiveMaxQty(object $row): ?float
    {
        $policyMax = isset($row->policy_max_qty) && $row->policy_max_qty !== null
            ? (float) $row->policy_max_qty
            : null;
        $productMax = isset($row->product_max_quantity) && $row->product_max_quantity !== null
            ? (float) $row->product_max_quantity
            : (isset($row->max_quantity) && $row->max_quantity !== null ? (float) $row->max_quantity : null);

        if ($policyMax !== null && $policyMax > 0) {
            return $policyMax;
        }

        if ($productMax !== null && $productMax > 0) {
            return $productMax;
        }

        return null;
    }

    /**
     * Get alert summary
     */
    public function getAlertSummary(?int $companyId = null, ?array $sectorIds = null): array
    {
        $this->restoreExpiredSnoozes();

        $baseQuery = StockAlert::query()
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->where('status', 'active');

        if ($sectorIds !== null) {
            if (count($sectorIds) === 0) {
                $baseQuery->whereRaw('1 = 0');
            } else {
                $baseQuery->whereIn('sectorId', $sectorIds);
            }
        }

        $visibleQuery = (clone $baseQuery)->where(function ($query) {
            $query->where('isSnoozed', false)->orWhereNull('isSnoozed');
        });

        $severityCounts = (clone $visibleQuery)
            ->select('severity', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('severity')
            ->pluck('aggregate', 'severity');

        $typeCounts = (clone $visibleQuery)
            ->select('alertType', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('alertType')
            ->pluck('aggregate', 'alertType');

        $totalVisible = (int) (clone $visibleQuery)->count();
        $snoozedCount = (int) (clone $baseQuery)->where('isSnoozed', true)->count();

        return [
            'total' => $totalVisible,
            'snoozed' => $snoozedCount,
            'critical' => (int) ($severityCounts['critical'] ?? 0),
            'high' => (int) ($severityCounts['high'] ?? 0),
            'medium' => (int) ($severityCounts['medium'] ?? 0),
            'low' => (int) ($severityCounts['low'] ?? 0),
            'byType' => [
                'low_stock' => (int) ($typeCounts['low_stock'] ?? 0),
                'out_of_stock' => (int) ($typeCounts['out_of_stock'] ?? 0),
                'expiring_soon' => (int) ($typeCounts['expiring_soon'] ?? 0),
                'expired' => (int) ($typeCounts['expired'] ?? 0),
                'slow_moving' => (int) ($typeCounts['slow_moving'] ?? 0),
                'dead_stock' => (int) ($typeCounts['dead_stock'] ?? 0),
                'overstock' => (int) ($typeCounts['overstock'] ?? 0),
            ],
        ];
    }

    /**
     * Send alert notifications
     */
    public function sendAlertNotifications(?int $companyId = null): int
    {
        $this->restoreExpiredSnoozes();

        $query = StockAlert::where('status', 'active');

        if ($companyId) {
            $query->where('companyId', $companyId);
        }

        $alerts = $query->where('isSnoozed', false)
            ->where(function ($builder) {
                $builder->where('severity', 'critical')
                    ->orWhere('severity', 'high');
            })
            ->get();

        $notificationCount = 0;

        foreach ($alerts as $alert) {
            // Get users to notify (admins, sector managers, etc.)
            // This is placeholder - implement based on your notification system
            // Notification::send($users, new StockAlertNotification($alert));
            
            $notificationCount++;
        }

        return $notificationCount;
    }

    /**
     * Get recommended reorder quantities
     */
public function getReorderRecommendations(?int $companyId = null): array
    {
        $this->restoreExpiredSnoozes();

        $query = StockAlert::where('alertType', 'low_stock')
            ->where('status', 'active')
            ->where('isSnoozed', false)
            ->with(['product', 'sector']);

        if ($companyId) {
            $query->where('companyId', $companyId);
        }

        $lowStockAlerts = $query->get();
        $productIds = $lowStockAlerts->pluck('productId')->filter()->unique()->values();

        $avgDemandByProduct = StockLedger::query()
            ->select('productId', DB::raw('SUM("outQty") as total_issued'))
            ->whereIn('productId', $productIds)
            ->where('transactionType', 'issue')
            ->where('transactionDate', '>=', now()->subDays(30))
            ->groupBy('productId')
            ->get()
            ->mapWithKeys(fn ($row) => [(int) $row->productId => round(((float) $row->total_issued) / 30, 2)]);

        $recommendations = [];

        foreach ($lowStockAlerts as $alert) {
            $avgDailyConsumption = (float) ($avgDemandByProduct[$alert->productId] ?? 0.0);
            $leadTimeDays = $alert->product->leadTimeDays ?? 7;
            $safetyStock = $alert->product->safetyStock ?? ($avgDailyConsumption * 7);
            $recommendedQty = ($avgDailyConsumption * $leadTimeDays) + $safetyStock - $alert->currentQty;

            if ($recommendedQty > 0) {
                $recommendations[] = [
                    'product' => $this->productLabel($alert->product),
                    'productCode' => $this->productCode($alert->product),
                    'productId' => $alert->productId,
                    'sector' => $alert->sector?->name,
                    'sectorId' => $alert->sectorId,
                    'currentQty' => $alert->currentQty,
                    'reorderPoint' => $alert->thresholdQty,
                    'avgDailyConsumption' => round($avgDailyConsumption, 2),
                    'recommendedOrderQty' => round($recommendedQty, 2),
                    'leadTimeDays' => $leadTimeDays,
                    'safetyStock' => $safetyStock,
                ];
            }
        }

        return $recommendations;
    }

    public function snoozeAlert(StockAlert $alert, array $data, int $userId): StockAlert
    {
        $endDate = $data['endDate'] ?? $data['reviewDate'] ?? now()->addDays(7)->toDateString();

        DB::transaction(function () use ($alert, $data, $userId, $endDate) {
            $alert->update([
                'isSnoozed' => true,
                'snoozedUntil' => $endDate,
                'snoozeReason' => $data['reason'],
                'lastSnoozedBy' => $userId,
            ]);

            $alert->snoozes()->create([
                'productId' => $alert->productId,
                'sectorId' => $alert->sectorId,
                'companyId' => $alert->companyId,
                'startDate' => $data['startDate'] ?? now()->toDateString(),
                'reviewDate' => $data['reviewDate'] ?? null,
                'endDate' => $endDate,
                'reason' => $data['reason'],
                'status' => 'active',
                'snoozedBy' => $userId,
            ]);
        });

        return $alert->fresh(['snoozes', 'lastSnoozedByUser']);
    }

    public function reEnableAlert(StockAlert $alert, int $userId): StockAlert
    {
        DB::transaction(function () use ($alert, $userId) {
            $alert->update([
                'isSnoozed' => false,
                'snoozedUntil' => null,
                'snoozeReason' => null,
            ]);

            $alert->snoozes()
                ->where('status', 'active')
                ->update([
                    'status' => 'ended',
                    'endedBy' => $userId,
                    'endedAt' => now(),
                ]);
        });

        return $alert->fresh(['snoozes', 'lastSnoozedByUser']);
    }

    public function restoreExpiredSnoozes(): int
    {
        $alerts = StockAlert::query()
            ->where('isSnoozed', true)
            ->whereNotNull('snoozedUntil')
            ->where('snoozedUntil', '<=', now())
            ->get();

        foreach ($alerts as $alert) {
            $alert->update([
                'isSnoozed' => false,
                'snoozedUntil' => null,
                'snoozeReason' => null,
            ]);

            $alert->snoozes()
                ->where('status', 'active')
                ->update([
                    'status' => 'ended',
                    'endedAt' => now(),
                ]);
        }

        return $alerts->count();
    }

    public function getSnoozedAlerts(?int $companyId = null): Collection
    {
        $this->restoreExpiredSnoozes();

        return StockAlert::query()
            ->with(['product', 'sector', 'lastSnoozedByUser', 'snoozes'])
            ->where('isSnoozed', true)
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->latest()
            ->get();
    }

    private function createOrRefreshAlert(array $attributes): StockAlert
    {
        $payload = $this->normalizeAlertPayload($attributes);

        $alert = StockAlert::query()->firstOrNew([
            'productId' => $payload['productId'],
            'sectorId' => $payload['sectorId'],
            'companyId' => $payload['companyId'],
            'alertType' => $payload['alertType'],
            'status' => 'active',
        ]);

        $wasSnoozed = (bool) $alert->isSnoozed;

        $alert->fill($payload);

        if ($wasSnoozed) {
            $alert->isSnoozed = true;
        }

        $alert->save();

        return $alert;
    }

    private function productLabelFromAttributes(?string $productName, ?string $fallbackName, int $productId): string
    {
        return $productName ?? $fallbackName ?? ('Product #' . $productId);
    }

    private function persistGeneratedAlerts(array $payloads): int
    {
        if ($payloads === []) {
            return 0;
        }

        $normalizedPayloads = [];

        foreach ($payloads as $payload) {
            $normalized = $this->normalizeAlertPayload($payload);
            $normalizedPayloads[$this->alertIdentity($normalized['productId'], $normalized['sectorId'], $normalized['companyId'], $normalized['alertType'])] = $normalized;
        }

        $rows = array_values($normalizedPayloads);
        $productIds = array_values(array_unique(array_map(fn (array $row) => (int) $row['productId'], $rows)));
        $companyIds = array_values(array_unique(array_map(fn (array $row) => (int) $row['companyId'], $rows)));
        $alertTypes = array_values(array_unique(array_map(fn (array $row) => $row['alertType'], $rows)));

        $existingAlerts = StockAlert::query()
            ->where('status', 'active')
            ->whereIn('productId', $productIds)
            ->whereIn('companyId', $companyIds)
            ->whereIn('alertType', $alertTypes)
            ->get()
            ->keyBy(fn (StockAlert $alert) => $this->alertIdentity((int) $alert->productId, $alert->sectorId !== null ? (int) $alert->sectorId : null, (int) $alert->companyId, $alert->alertType));

        $insertRows = [];
        $timestamp = now();

        DB::transaction(function () use ($rows, $existingAlerts, &$insertRows, $timestamp) {
            foreach ($rows as $row) {
                $key = $this->alertIdentity($row['productId'], $row['sectorId'], $row['companyId'], $row['alertType']);
                $existingAlert = $existingAlerts->get($key);

                if ($existingAlert) {
                    $wasSnoozed = (bool) $existingAlert->isSnoozed;
                    $existingAlert->fill($row);

                    if ($wasSnoozed) {
                        $existingAlert->isSnoozed = true;
                    }

                    $existingAlert->save();
                    continue;
                }

                $insertRows[] = $row + [
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ];
            }

            if ($insertRows !== []) {
                StockAlert::query()->insert($insertRows);
            }
        });

        return count($rows);
    }

    private function normalizeAlertPayload(array $attributes): array
    {
        return [
            'productId' => (int) $attributes['productId'],
            'sectorId' => $attributes['sectorId'] ?? null,
            'companyId' => (int) $attributes['companyId'],
            'alertType' => $attributes['alertType'],
            'currentQty' => (float) ($attributes['currentQty'] ?? 0),
            'thresholdQty' => array_key_exists('thresholdQty', $attributes) && $attributes['thresholdQty'] !== null
                ? (float) $attributes['thresholdQty']
                : null,
            'reorderQty' => array_key_exists('reorderQty', $attributes) && $attributes['reorderQty'] !== null
                ? (float) $attributes['reorderQty']
                : null,
            'expiryDate' => !empty($attributes['expiryDate'])
                ? Carbon::parse($attributes['expiryDate'])->toDateString()
                : null,
            'daysToExpiry' => array_key_exists('daysToExpiry', $attributes) && $attributes['daysToExpiry'] !== null
                ? (int) $attributes['daysToExpiry']
                : null,
            'message' => $attributes['message'] ?? null,
            'severity' => $attributes['severity'] ?? 'medium',
            'status' => $attributes['status'] ?? 'active',
        ];
    }

    private function alertIdentity(int $productId, ?int $sectorId, int $companyId, string $alertType): string
    {
        return implode(':', [$productId, $sectorId ?? 'global', $companyId, $alertType]);
    }

    private function loadMovementStocks(?int $companyId = null): Collection
    {
        $cacheKey = (string) ($companyId ?? 'all');

        if (!array_key_exists($cacheKey, $this->movementStockSnapshots)) {
            $lastMovementByStock = StockLedger::query()
                ->select('productId', 'sectorId', DB::raw('MAX("transactionDate") as last_movement_at'))
                ->groupBy('productId', 'sectorId');

            $this->movementStockSnapshots[$cacheKey] = Stock::query()
                ->with(['product:id,productName,productId,sku'])
                ->leftJoinSub($lastMovementByStock, 'last_movement', function ($join) {
                    $join->on('stocks.productId', '=', 'last_movement.productId')
                        ->on('stocks.sectorId', '=', 'last_movement.sectorId');
                })
                ->when($companyId !== null, fn ($query) => $query->where('stocks.companyId', $companyId))
                ->where('stocks.availableQty', '>', 0)
                ->where('stocks.stockPool', Stock::POOL_AVAILABLE)
                ->select('stocks.*', DB::raw('last_movement.last_movement_at as last_movement_at'))
                ->get();
        }

        return $this->movementStockSnapshots[$cacheKey];
    }
}