<?php

namespace App\Services;

use App\Models\CycleCountPlan;
use App\Models\CycleCount;
use App\Models\Company;
use App\Models\Stock;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Exception;

class CycleCountService
{
    private const HANDLED_STATUSES = [
        'counted',
        'recounted',
        'variance_approved',
        'adjusted',
        'skipped',
    ];

    /**
     * Create a new cycle count plan.
     */
    public function createPlan(array $data): CycleCountPlan
    {
        return DB::transaction(function () use ($data) {
            $company = Company::findOrFail($data['companyId']);
            $data['planNo'] = $this->generatePlanNo($company);
            $data['status'] = 'draft';
            $data['createdBy'] = auth()->id() ?? 1;

            return CycleCountPlan::create($data);
        });
    }

    public function updatePlan(CycleCountPlan $plan, array $data): CycleCountPlan
    {
        if ($plan->status !== 'draft') {
            throw new Exception('Only draft plans can be updated.');
        }
        $data['updatedBy'] = $data['updatedBy'] ?? auth()->id();
        $plan->update($data);
        return $plan->fresh();
    }

    public function deletePlan(CycleCountPlan $plan): bool
    {
        if ($plan->status === 'in_progress' || $plan->status === 'completed') {
            throw new Exception('Cannot delete a plan that has started or finished.');
        }
        return (bool) $plan->delete();
    }

    /**
     * Generate count items based on plan scope (Zone, Category, etc.).
     */
    public function generateCountItems(CycleCountPlan $plan): Collection
    {
        if ($plan->status !== 'draft') {
            throw new Exception('Only draft plans can generate count items.');
        }

        if ($plan->counts()->exists()) {
            throw new Exception('Count items have already been generated for this plan.');
        }

        return DB::transaction(function () use ($plan) {
            $query = Stock::where('sectorId', $plan->sectorId);

            // Filter logic based on countScope
            switch ($plan->countScope) {
                case 'zone':
                    $query->where('zoneId', $plan->zoneId);
                    break;
                case 'category':
                    $query->whereHas('product', fn($q) => $q->where('categoryId', $plan->categoryId));
                    break;
                case 'negative_stock':
                    $query->where('quantity', '<', 0);
                    break;
                case 'expiring':
                    $query->whereNotNull('expiryDate')
                          ->where('expiryDate', '<=', now()->addDays($plan->expiryDays ?? 30));
                    break;
            }

            // No stockPool filter on purpose: cycle counts measure physical
            // on-hand stock, and in_custody rows are still physically present.
            $stocks = $query->get();

            // Phase H1 perf: bulk insert cycle-count rows in one query.
            $rows = [];
            foreach ($stocks as $stock) {
                $rows[] = [
                    'planId'      => $plan->id,
                    'productId'   => $stock->productId,
                    'stockId'     => $stock->id,
                    'sectorId'    => $plan->sectorId,
                    'systemQty'   => $stock->quantity,
                    'systemValue' => $stock->quantity * ($stock->unitCost ?? 0),
                    'batchNo'     => $stock->batchNo,
                    'status'      => 'pending',
                ];
            }
            if (!empty($rows)) {
                CycleCount::insert($rows);
            }

            $plan->update(['totalItems' => $stocks->count(), 'status' => 'scheduled']);
            return $plan->counts;
        });
    }

    public function startPlan(CycleCountPlan $plan): CycleCountPlan
    {
        if ($plan->status !== 'scheduled') {
            throw new Exception('Plan must be scheduled before starting.');
        }

        if (!$plan->counts()->exists()) {
            throw new Exception('Generate count items before starting the plan.');
        }

        $plan->update(['status' => 'in_progress', 'startDate' => now()]);
        return $this->refreshPlanMetrics($plan);
    }

    public function recordCount(CycleCount $count, float $qty, int $userId, ?int $uomId = null): CycleCount
    {
        $count->loadMissing('plan', 'stock');

        if ($count->plan?->status !== 'in_progress') {
            throw new Exception('Counts can only be recorded while the plan is in progress.');
        }

        if ($count->status !== 'pending') {
            throw new Exception('Only pending count lines can receive a first count.');
        }

        return DB::transaction(function () use ($count, $qty, $userId, $uomId) {
            $resolvedUomId = $uomId ?? $count->uomId ?? $count->stock?->uomId;
            $conversionFactor = $this->resolveCountConversionFactor($count, $qty, $resolvedUomId);
            $needsRecount = $this->needsRecount($count, $qty, $resolvedUomId);

            $count->update([
                'firstCountQty' => $qty,
                'firstCountBy'  => $userId,
                'firstCountAt'  => now(),
                'countedQty'    => $qty,
                'uomId'         => $resolvedUomId,
                'conversionFactor' => $conversionFactor,
                'recountRequired'=> $needsRecount,
                'status'        => $needsRecount ? 'recount_required' : 'counted',
            ]);

            $this->calculateVariance($count->fresh('stock'));
            $this->refreshPlanMetrics($count->plan->fresh());

            return $count->fresh();
        });
    }

    public function recordRecount(CycleCount $count, float $qty, int $userId, ?int $uomId = null): CycleCount
    {
        $count->loadMissing('plan', 'stock');

        if ($count->plan?->status !== 'in_progress') {
            throw new Exception('Recounts can only be recorded while the plan is in progress.');
        }

        if ($count->status !== 'recount_required') {
            throw new Exception('Only count lines flagged for recount can receive a recount.');
        }

        return DB::transaction(function () use ($count, $qty, $userId, $uomId) {
            $resolvedUomId = $uomId ?? $count->uomId ?? $count->stock?->uomId;
            $conversionFactor = $this->resolveCountConversionFactor($count, $qty, $resolvedUomId);

            $count->update([
                'recountQty' => $qty,
                'recountBy'  => $userId,
                'recountAt'  => now(),
                'countedQty' => $qty,
                'uomId'      => $resolvedUomId,
                'conversionFactor' => $conversionFactor,
                'recountRequired' => false,
                'status'     => 'recounted',
            ]);

            $this->calculateVariance($count->fresh('stock'));
            $this->refreshPlanMetrics($count->plan->fresh());

            return $count->fresh();
        });
    }

    public function calculateVariance(CycleCount $count): array
    {
        $count->loadMissing('stock');

        $baseCountedQty = $this->countedQtyInBase($count);
        $varianceQty = $baseCountedQty - (float) $count->systemQty;
        $unitCost = (float) ($count->stock?->unitCost ?? 0);

        $count->update([
            'varianceQty'     => $varianceQty,
            'varianceValue'   => $varianceQty * $unitCost,
            'variancePercent' => (float) $count->systemQty !== 0.0 ? ($varianceQty / (float) $count->systemQty) * 100 : 100,
        ]);

        return ['qty' => $varianceQty, 'percent' => $count->variancePercent];
    }

    public function needsRecount(CycleCount $count, ?float $qty = null, ?int $uomId = null): bool
    {
        $threshold = $this->getVarianceThreshold();
        $baseCountedQty = $this->countedQtyInBase($count, $qty, $uomId ?? $count->uomId);
        $systemQty = (float) $count->systemQty;
        $diff = abs($baseCountedQty - $systemQty);
        $percent = $systemQty !== 0.0 ? ($diff / $systemQty) * 100 : 100;

        return $percent > $threshold;
    }

    public function getVarianceThreshold(): float
    {
        return 5.0; 
    }

    private function countedQtyInBase(CycleCount $count, ?float $qty = null, ?int $uomId = null): float
    {
        $operationalQty = $qty ?? (float) $count->countedQty;

        if ($operationalQty === 0.0) {
            return 0.0;
        }

        $resolvedUomId = $uomId ?? $count->uomId ?? $count->stock?->uomId;

        if (!$resolvedUomId) {
            return $operationalQty;
        }

        return (float) app(UnitConversionService::class)->operationalToBase(
            (int) $count->productId,
            (int) $resolvedUomId,
            $operationalQty,
            'issue'
        )['baseQuantity'];
    }

    private function resolveCountConversionFactor(CycleCount $count, float $qty, ?int $uomId): float
    {
        if ($qty <= 0 || !$uomId) {
            return (float) ($count->conversionFactor ?? 1);
        }

        return (float) app(UnitConversionService::class)->operationalToBase(
            (int) $count->productId,
            (int) $uomId,
            $qty,
            'issue'
        )['conversionFactor'];
    }

    public function completePlan(CycleCountPlan $plan): CycleCountPlan
    {
        if ($plan->status !== 'in_progress') {
            throw new Exception('Only plans in progress can be completed.');
        }

        if (!$plan->counts()->exists()) {
            throw new Exception('Plans without count lines cannot be completed.');
        }

        if ($plan->counts()->whereIn('status', ['pending', 'recount_required'])->exists()) {
            throw new Exception('All count lines must be resolved before completing the plan.');
        }

        $this->refreshPlanMetrics($plan);

        $plan->update([
            'status'  => 'completed',
            'endDate' => now(),
            'varianceItems' => $plan->counts()->where('varianceQty', '!=', 0)->count(),
            'varianceValue' => $plan->counts()->sum('varianceValue'),
        ]);

        return $plan->fresh();
    }
            public function generatePlanNo(Company $company): string
            {
                $year = now()->format('y');
                $month = now()->format('m');

                $lastRecord = CycleCountPlan::withTrashed()
                    ->lockForUpdate() 
                    ->orderByDesc('id')
                    ->first();

                $nextId = $lastRecord ? ($lastRecord->id + 1) : 1;

                return "CPC-{$year}{$month}{$nextId}";
            }

    public function approvePlan(CycleCountPlan $plan, int $userId): CycleCountPlan
    {
        if ($plan->status !== 'completed') {
            throw new Exception('Only completed plans can be approved.');
        }

        if ($plan->counts()->whereIn('status', ['pending', 'recount_required'])->exists()) {
            throw new Exception('All count lines must be resolved before approving the plan.');
        }

        $hasVariances = $plan->counts()->where('varianceQty', '!=', 0)->exists();

        if ($hasVariances) {
            if (!$plan->adjustments()->where('status', '!=', 'cancelled')->exists()) {
                throw new Exception('A stock adjustment must be created for plans with variances before approval.');
            }

            if ($plan->adjustments()->where('status', '!=', 'cancelled')->where(function ($query) {
                $query->where('status', '!=', 'posted')->orWhere('isPosted', false);
            })->exists()) {
                throw new Exception('All stock adjustments must be posted before approving the plan.');
            }

            if ($plan->counts()->where('varianceQty', '!=', 0)->where('status', '!=', 'adjusted')->exists()) {
                throw new Exception('All variance lines must be posted to stock before approving the plan.');
            }
        }

        $plan->update([
            'status' => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);

        return $this->refreshPlanMetrics($plan);
    }

    public function cancelPlan(CycleCountPlan $plan): CycleCountPlan
    {
        if (in_array($plan->status, ['approved', 'cancelled'], true)) {
            throw new Exception('Approved or cancelled plans cannot be changed.');
        }

        $plan->update(['status' => 'cancelled']);

        return $plan->fresh();
    }

    public function skipCount(CycleCount $count, string $reason): CycleCount
    {
        $count->loadMissing('plan');

        if ($count->plan?->status !== 'in_progress') {
            throw new Exception('Count lines can only be skipped while the plan is in progress.');
        }

        if (!in_array($count->status, ['pending', 'recount_required'], true)) {
            throw new Exception('Only pending count lines can be skipped.');
        }

        $count->update(['status' => 'skipped', 'remarks' => $reason]);
        $this->refreshPlanMetrics($count->plan->fresh());

        return $count->fresh();
    }

    public function approveVariance(CycleCount $count): CycleCount
    {
        $count->loadMissing('plan');

        if ($count->plan?->status !== 'completed') {
            throw new Exception('Variances can only be approved after the plan is completed.');
        }

        if ((float) $count->varianceQty === 0.0) {
            throw new Exception('Only count lines with a variance can be approved.');
        }

        if (!in_array($count->status, ['counted', 'recounted', 'variance_approved'], true)) {
            throw new Exception('Only resolved variance lines can be approved.');
        }

        $count->update(['status' => 'variance_approved']);
        $this->refreshPlanMetrics($count->plan->fresh());

        return $count->fresh();
    }

    public function refreshPlanMetrics(CycleCountPlan $plan): CycleCountPlan
    {
        $countedItems = $plan->counts()->whereIn('status', self::HANDLED_STATUSES)->count();
        $varianceItems = $plan->counts()->where('varianceQty', '!=', 0)->count();
        $varianceValue = $plan->counts()->sum('varianceValue');

        $plan->update([
            'countedItems' => $countedItems,
            'varianceItems' => $varianceItems,
            'varianceValue' => $varianceValue,
        ]);

        return $plan->fresh();
    }
}