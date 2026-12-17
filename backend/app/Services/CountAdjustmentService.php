<?php

namespace App\Services;

use App\Models\Company;
use App\Models\CountAdjustment;
use App\Models\CountAdjustmentItem;
use App\Models\CycleCount;
use App\Models\CycleCountPlan;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use Exception;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class CountAdjustmentService
{
    public function __construct(
        private CycleCountService $cycleCountService,
        private StockService $stockService,
        private CustodyService $custodyService,
    ) {}

    public function create(array $data, int $userId): CountAdjustment
    {
        return DB::transaction(function () use ($data, $userId) {
            $company = Company::query()->findOrFail($data['companyId']);
            $this->ensureSectorBelongsToCompany((int) $data['sectorId'], $company->id);

            if (!empty($data['planId'])) {
                $this->ensurePlanBelongsToCompany((int) $data['planId'], $company->id, (int) $data['sectorId']);
            }

            if (!empty($data['cycleCountId'])) {
                $this->ensureCycleCountBelongsToCompany((int) $data['cycleCountId'], $company->id, $data['planId'] ?? null, (int) $data['sectorId']);
            }

            return CountAdjustment::query()->create([
                'adjustmentNo' => $this->generateAdjustmentNo($company),
                'companyId' => $company->id,
                'sectorId' => $data['sectorId'],
                'cycleCountId' => $data['cycleCountId'] ?? null,
                'planId' => $data['planId'] ?? null,
                'adjustmentDate' => $data['adjustmentDate'],
                'adjustmentType' => $data['adjustmentType'],
                'reason' => $data['reason'] ?? null,
                'remarks' => $data['remarks'] ?? null,
                'createdBy' => $userId,
                'status' => 'draft',
            ]);
        });
    }

    /**
     * Create an adjustment document based on the approved variances of a plan.
     */
    public function createFromPlan(CycleCountPlan $plan): CountAdjustment
    {
        if ($plan->status !== 'completed') {
            throw new Exception('Only completed plans can create stock adjustments.');
        }

        if (!$plan->counts()->where('varianceQty', '!=', 0)->exists()) {
            throw new Exception('Only plans with approved variances can create stock adjustments.');
        }

        if ($plan->counts()->where('varianceQty', '!=', 0)->where('status', '!=', 'variance_approved')->exists()) {
            throw new Exception('Approve all variances before creating the stock adjustment.');
        }

        if ($plan->adjustments()->where('status', '!=', 'cancelled')->exists()) {
            throw new Exception('A stock adjustment already exists for this plan.');
        }

        $this->ensurePlanBelongsToCompany($plan->id, (int) $plan->companyId, (int) $plan->sectorId);

        return DB::transaction(function () use ($plan) {
            $adjustment = CountAdjustment::create([
                'adjustmentNo' => $this->generateAdjustmentNo($plan->company),
                'companyId' => $plan->companyId,
                'sectorId' => $plan->sectorId,
                'planId' => $plan->id,
                'adjustmentDate' => now(),
                'adjustmentType' => 'cycle_count',
                'status' => 'draft',
                'createdBy' => auth()->id() ?? 1,
            ]);

            $variedItems = $plan->counts()
                ->where('varianceQty', '!=', 0)
                ->where('status', 'variance_approved')
                ->get();

            foreach ($variedItems as $count) {
                $this->addItem($adjustment, [
                    'productId' => $count->productId,
                    'stockId' => $count->stockId,
                    'cycleCountId' => $count->id,
                    'systemQty' => $count->systemQty,
                    'actualQty' => $count->countedQty,
                    'uomId' => $count->uomId ?? $count->stock?->uomId,
                    'unitCost' => $count->stock->unitCost ?? 0,
                    'batchNo' => $count->batchNo,
                ]);
            }

            $adjustment->calculateTotals();

            return $adjustment;
        });
    }

    public function addItem(CountAdjustment $adjustment, array $data): CountAdjustmentItem
    {
        $product = Product::query()->findOrFail((int) $data['productId']);
        $this->ensureResourceCompany($product->companyId, (int) $adjustment->companyId, 'productId', 'The selected product does not belong to the adjustment company.');

        $stock = null;
        if (!empty($data['stockId'])) {
            $stock = Stock::query()->findOrFail((int) $data['stockId']);
            $this->ensureStockBelongsToAdjustment($stock, $adjustment, (int) $product->id);
        }

        if (!empty($data['cycleCountId'])) {
            $cycleCount = $this->ensureCycleCountBelongsToCompany((int) $data['cycleCountId'], (int) $adjustment->companyId, $adjustment->planId, (int) $adjustment->sectorId);

            if ((int) $cycleCount->productId !== (int) $product->id) {
                throw ValidationException::withMessages([
                    'cycleCountId' => ['The selected cycle count does not match the adjustment product.'],
                ]);
            }

            if ($stock !== null && (int) $cycleCount->stockId !== (int) $stock->id) {
                throw ValidationException::withMessages([
                    'cycleCountId' => ['The selected cycle count does not match the adjustment stock row.'],
                ]);
            }
        }

        $item = CountAdjustmentItem::create($this->prepareItemPayload($adjustment, $product, $data, $stock));

        $adjustment->calculateTotals();

        return $item;
    }

    /**
     * Post the adjustment: Update actual stock levels and record ledger.
     */
    public function post(CountAdjustment $adjustment, int $userId): CountAdjustment
    {
        if (!$adjustment->items()->exists()) {
            throw new Exception('Adjustments without items cannot be posted.');
        }

        if ($adjustment->status !== 'approved') {
            throw new Exception('Only approved adjustments can be posted.');
        }

        if ($adjustment->isPosted) {
            throw new Exception('This adjustment has already been posted.');
        }

        return DB::transaction(function () use ($adjustment, $userId) {
            $this->applyToStock($adjustment, $userId);   // <-- pass the user

            $adjustment->update([
                'status' => 'posted',
                'isPosted' => true,
                'postedAt' => now(),
                'postedBy' => $userId,
            ]);

            if ($adjustment->plan) {
                $this->cycleCountService->refreshPlanMetrics($adjustment->plan->fresh());
            }

            return $adjustment->fresh();
        });
    }

    public function applyToStock(CountAdjustment $adjustment, ?int $userId = null): void
    {
        foreach ($adjustment->items as $item) {
            $stock = $this->resolveStockForAdjustmentItem($adjustment, $item);

            if ((int) $stock->productId !== (int) $item->productId) {
                throw ValidationException::withMessages([
                    'stockId' => ['The selected stock row does not match the adjustment product.'],
                ]);
            }

            if ($item->stockId === null) {
                $item->update(['stockId' => $stock->id]);
            }

            $baseQty = abs((float) ($item->baseAdjustmentQty ?? $item->adjustmentQty));
            $referenceNo = $adjustment->adjustmentNo ?? ('ADJ-' . $adjustment->id);
            $sourceKey = sprintf('count_adjustment:%d:item:%d:post', $adjustment->id, $item->id);

            if ((float) $item->adjustmentQty > 0) {
                // ... addStock([...]) unchanged ...
            } elseif ((float) $item->adjustmentQty < 0) {
                $this->stockService->removeStock([
                    'stockId' => $stock->id,
                    'quantity' => $baseQty,
                    'referenceNo' => $referenceNo,
                    'sourceKey' => $sourceKey,
                    'transactionType' => 'adjustment_out',
                    'documentType' => CountAdjustment::class,
                    'documentId' => $adjustment->id,
                    'lastMovementType' => 'count_adjustment',
                    'remarks' => $item->reason ?? 'Cycle count adjustment',
                    'syncCustody' => true,
                ]);

                // In-custody row: keep the holder's custody line in step with stock
                // (Vehicle Stock / User Stock read the custody table, not stocks).
                $this->custodyService->reduceForStockAdjustment($stock, $baseQty, $userId, $referenceNo);
            }

            if ($item->cycleCountId) {
                $item->cycleCount()->update(['status' => 'adjusted']);
            }

            Log::info("Adjusted stock ID {$stock->id} by {$item->adjustmentQty} (base)");
        }
    }

    public function generateAdjustmentNo(Company $company): string
    {
       $year = now()->format('y');   
    $month = now()->format('m');  

    $prefix = "ADJ-{$year}{$month}";

    $last = CountAdjustment::query()
        ->where('adjustmentNo', 'like', "{$prefix}%")
        ->lockForUpdate()
        ->orderByDesc('id')
        ->first();

    $number = $last
        ? intval(substr($last->adjustmentNo, strlen($prefix))) + 1
        : 1;

    return $prefix . $number;
    }

    public function submit(CountAdjustment $adj)
    {
        if ($adj->status !== 'draft') {
            throw new Exception('Only draft adjustments can be submitted.');
        }

        if (!$adj->items()->exists()) {
            throw new Exception('Adjustments without items cannot be submitted.');
        }

        $adj->update(['status' => 'pending_approval']);

        return $adj->fresh();
    }

    public function approve(CountAdjustment $adj, int $uId)
    {
        if ($adj->status !== 'pending_approval') {
            throw new Exception('Only pending approval adjustments can be approved.');
        }

        $adj->update(['status' => 'approved', 'approvedBy' => $uId, 'approvedAt' => now()]);

        return $adj->fresh();
    }

    private function prepareItemPayload(CountAdjustment $adjustment, Product $product, array $data, ?Stock $stock): array
    {
        $systemQty = (float) ($data['systemQty'] ?? $stock?->quantity ?? 0);
        $actualQty = (float) ($data['actualQty'] ?? 0);
        $uomId = $data['uomId'] ?? $stock?->uomId ?? $product->unitId;
        $baseActualQty = $actualQty;
        $conversionFactor = 1.0;

        if ($uomId && $actualQty !== 0.0) {
            $converted = app(UnitConversionService::class)->operationalToBase(
                (int) $product->id,
                (int) $uomId,
                $actualQty,
                'issue'
            );
            $baseActualQty = (float) $converted['baseQuantity'];
            $conversionFactor = (float) ($converted['conversionFactor'] ?? 1);
        }

        $baseAdjustmentQty = $baseActualQty - $systemQty;

        return [
            'adjustmentId' => $adjustment->id,
            'productId' => $product->id,
            'stockId' => $stock?->id,
            'cycleCountId' => $data['cycleCountId'] ?? null,
            'systemQty' => $systemQty,
            'actualQty' => $actualQty,
            'uomId' => $uomId,
            'conversionFactor' => $conversionFactor,
            'baseActualQty' => $baseActualQty,
            'baseAdjustmentQty' => $baseAdjustmentQty,
            'adjustmentQty' => $baseAdjustmentQty,
            'unitCost' => $data['unitCost'] ?? $stock?->unitCost ?? 0,
            'uom' => $data['uom'] ?? $stock?->uom,
            'batchNo' => $data['batchNo'] ?? $stock?->batchNo,
            'lotNo' => $data['lotNo'] ?? $stock?->lotNo,
            'reason' => $data['reason'] ?? null,
        ];
    }

    private function ensureSectorBelongsToCompany(int $sectorId, int $companyId): Sector
    {
        $sector = Sector::query()->findOrFail($sectorId);
        $this->ensureResourceCompany($sector->companyId, $companyId, 'sectorId', 'The selected sector does not belong to the adjustment company.');

        return $sector;
    }

    private function ensurePlanBelongsToCompany(int $planId, int $companyId, ?int $sectorId = null): CycleCountPlan
    {
        $plan = CycleCountPlan::query()->findOrFail($planId);
        $this->ensureResourceCompany($plan->companyId, $companyId, 'planId', 'The selected cycle-count plan does not belong to the adjustment company.');

        if ($sectorId !== null && (int) $plan->sectorId !== $sectorId) {
            throw ValidationException::withMessages([
                'planId' => ['The selected cycle-count plan does not belong to the adjustment sector.'],
            ]);
        }

        return $plan;
    }

    private function ensureCycleCountBelongsToCompany(int $cycleCountId, int $companyId, mixed $planId = null, ?int $sectorId = null): CycleCount
    {
        $cycleCount = CycleCount::query()->with('plan')->findOrFail($cycleCountId);
        $this->ensureResourceCompany($cycleCount->plan?->companyId, $companyId, 'cycleCountId', 'The selected cycle count does not belong to the adjustment company.');

        if ($planId !== null && (int) $cycleCount->planId !== (int) $planId) {
            throw ValidationException::withMessages([
                'cycleCountId' => ['The selected cycle count does not belong to the adjustment plan.'],
            ]);
        }

        if ($sectorId !== null && (int) $cycleCount->sectorId !== $sectorId) {
            throw ValidationException::withMessages([
                'cycleCountId' => ['The selected cycle count does not belong to the adjustment sector.'],
            ]);
        }

        return $cycleCount;
    }

    private function ensureStockBelongsToAdjustment(Stock $stock, CountAdjustment $adjustment, int $productId): void
    {
        $this->ensureResourceCompany($stock->companyId, (int) $adjustment->companyId, 'stockId', 'The selected stock row does not belong to the adjustment company.');

        if ((int) $stock->sectorId !== (int) $adjustment->sectorId) {
            throw ValidationException::withMessages([
                'stockId' => ['The selected stock row does not belong to the adjustment sector.'],
            ]);
        }

        if ((int) $stock->productId !== $productId) {
            throw ValidationException::withMessages([
                'stockId' => ['The selected stock row does not match the adjustment product.'],
            ]);
        }
    }

    private function resolveStockForAdjustmentItem(CountAdjustment $adjustment, CountAdjustmentItem $item): Stock
    {
        if ($item->stockId) {
            $stock = Stock::query()->findOrFail($item->stockId);
            $this->ensureStockBelongsToAdjustment($stock, $adjustment, (int) $item->productId);

            return $stock;
        }

        if ((float) $item->adjustmentQty < 0) {
            throw ValidationException::withMessages([
                'stockId' => ['Negative adjustments require an existing stock row.'],
            ]);
        }

        // Positive adjustments always land on the issuable (available-pool)
        // row — never on an in_custody row that merely shares batch/lot.
        $query = Stock::query()
            ->where('companyId', $adjustment->companyId)
            ->where('sectorId', $adjustment->sectorId)
            ->where('productId', $item->productId)
            ->where('stockPool', Stock::POOL_AVAILABLE);

        if ($item->batchNo === null) {
            $query->whereNull('batchNo');
        } else {
            $query->where('batchNo', $item->batchNo);
        }

        if ($item->lotNo === null) {
            $query->whereNull('lotNo');
        } else {
            $query->where('lotNo', $item->lotNo);
        }

        $stock = $query->first();

        if ($stock) {
            return $stock;
        }

        return Stock::query()->create([
            'productId' => $item->productId,
            'sectorId' => $adjustment->sectorId,
            'companyId' => $adjustment->companyId,
            'quantity' => 0,
            'reservedQty' => 0,
            'availableQty' => 0,
            'inTransitQty' => 0,
            'onOrderQty' => 0,
            'uom' => $item->uom,
            'batchNo' => $item->batchNo,
            'lotNo' => $item->lotNo,
            'unitCost' => 0,
            'totalValue' => 0,
            'status' => 'available',
            'stockPool' => Stock::POOL_AVAILABLE,
        ]);
    }

    private function ensureResourceCompany(mixed $resourceCompanyId, int $companyId, string $field, string $message): void
    {
        if (!is_numeric($resourceCompanyId) || (int) $resourceCompanyId !== $companyId) {
            throw ValidationException::withMessages([
                $field => [$message],
            ]);
        }
    }
}