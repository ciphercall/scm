<?php

namespace App\Services;

use App\Models\ProductionPlan;
use App\Models\ProductionPlanItem;
use App\Models\WorkOrder;
use App\Models\Bom;
use App\Models\Company;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Exception;

class ProductionPlanService
{
    // curd
  

    public function create(array $data): ProductionPlan
    {
        return DB::transaction(function () use ($data) {

            $company = Company::findOrFail($data['companyId']);

            $data['planNo'] = $this->generatePlanNo($company);

            return ProductionPlan::create($data);
        });
    }

    public function update(ProductionPlan $plan, array $data): ProductionPlan
    {
        if ($plan->status !== 'draft') {
            throw new Exception('Only draft plans can be updated.');
        }

        $plan->update($data);

        return $plan->fresh();
    }

    public function delete(ProductionPlan $plan): bool
    {
        if ($plan->status !== 'draft') {
            throw new Exception('Only draft plans can be deleted.');
        }

        return (bool) $plan->delete();
    }

    // items functions
  

    public function addItem(ProductionPlan $plan, array $data): ProductionPlanItem
    {
        return DB::transaction(function () use ($plan, $data) {

            $item = $plan->items()->create($data);

            $this->recalculateSummary($plan);

            return $item;
        });
    }

    public function updateItem(ProductionPlanItem $item, array $data): ProductionPlanItem
    {
        return DB::transaction(function () use ($item, $data) {

            if ($item->plan->status !== 'draft') {
                throw new Exception('Cannot update item once plan is submitted.');
            }

            $item->update($data);

            $this->recalculateSummary($item->plan);

            return $item->fresh();
        });
    }

    public function removeItem(ProductionPlanItem $item): bool
    {
        return DB::transaction(function () use ($item) {

            $plan = $item->plan;

            $deleted = $item->delete();

            $this->recalculateSummary($plan);

            return $deleted;
        });
    }

    // workflow
  

    public function submit(ProductionPlan $plan): ProductionPlan
    {
        if ($plan->status !== 'draft') {
            throw new Exception('Invalid state transition.');
        }

        $plan->update(['status' => 'pending_approval']);

        return $plan;
    }

    public function approve(ProductionPlan $plan, int $userId): ProductionPlan
    {
        if ($plan->status !== 'pending_approval') {
            throw new Exception('Plan not pending approval.');
        }

        $plan->update([
            'status' => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);

        return $plan;
    }

    public function activate(ProductionPlan $plan): ProductionPlan
    {
        if ($plan->status !== 'approved') {
            throw new Exception('Only approved plan can be activated.');
        }

        $plan->update(['status' => 'in_progress']);

        return $plan;
    }

    public function complete(ProductionPlan $plan): ProductionPlan
    {
        if ($plan->totalProducedQty < $plan->totalPlannedQty) {
            throw new Exception('Production not fully completed.');
        }

        $plan->update(['status' => 'completed']);

        return $plan;
    }

    public function cancel(ProductionPlan $plan, string $reason): ProductionPlan
    {
        $plan->update([
            'status' => 'cancelled',
            'remarks' => $reason,
        ]);

        return $plan;
    }

    // create work orders
  

    public function createWorkOrdersFromPlan(ProductionPlan $plan): Collection
    {
        if ($plan->status !== 'approved') {
            throw new Exception('Plan must be approved.');
        }

        return DB::transaction(function () use ($plan) {

            $workOrders = collect();

            foreach ($plan->items as $item) {

                $bom = $item->bomId
                    ? Bom::findOrFail($item->bomId)
                    : Bom::where('productId', $item->productId)
                        ->where('isCurrentVersion', true)
                        ->firstOrFail();

                $wo = WorkOrder::create([
                    'workOrderNo' => app(WorkOrderService::class)
                        ->generateWorkOrderNo($plan->company),
                    'companyId' => $plan->companyId,
                    'sectorId' => $plan->sectorId, 
                    'bomId' => $bom->id,
                    'productId' => $item->productId,
                    'plannedQty' => $item->plannedQty,
                    'plannedStartDate' => $item->scheduledDate ?? $plan->startDate,
                    'plannedEndDate' => $plan->endDate,
                    'createdBy' => auth()->id() ?? 1,
                ]);

                $item->workOrderCount += 1;
                $item->save();

                $workOrders->push($wo);
            }

            $plan->update(['status' => 'in_progress']);

            return $workOrders;
        });
    }

    // reports
  

    public function getPlanProgress(ProductionPlan $plan): array
    {
        $produced = 0;

        foreach ($plan->items as $item) {
            $produced += $item->producedQty;
        }

        $plan->totalProducedQty = $produced;
        $plan->save();

        $completion = $plan->totalPlannedQty > 0
            ? ($produced / $plan->totalPlannedQty) * 100
            : 0;

        return [
            'planned' => $plan->totalPlannedQty,
            'produced' => $produced,
            'completionPercent' => round($completion, 2),
        ];
    }

    public function getCapacityUtilization(array $dateRange): array
    {
        $workOrders = WorkOrder::whereBetween('plannedStartDate', $dateRange)->get();

        $totalPlannedHours = $workOrders->sum(function ($wo) {
            return $wo->bom->standardHours ?? 0;
        });

        $capacityHours = 8 * count($workOrders); 

        return [
            'plannedHours' => $totalPlannedHours,
            'capacityHours' => $capacityHours,
            'utilizationPercent' =>
                $capacityHours > 0
                    ? round(($totalPlannedHours / $capacityHours) * 100, 2)
                    : 0,
        ];
    }

  
  

    protected function recalculateSummary(ProductionPlan $plan): void
    {
        $plan->totalProducts = $plan->items()->count();
        $plan->totalPlannedQty = $plan->items()->sum('plannedQty');

        $estimatedCost = 0;

        foreach ($plan->items as $item) {

            $bom = $item->bomId
                ? Bom::find($item->bomId)
                : Bom::where('productId', $item->productId)
                    ->where('isCurrentVersion', true)
                    ->first();

            if ($bom) {
                $estimatedCost += $bom->totalCost * $item->plannedQty;
            }
        }

        $plan->totalEstimatedCost = $estimatedCost;

        $plan->save();
    }

    // generate no.
  

    public function generatePlanNo(Company $company): string
    {
        
        $year = now()->format('y');   
        $month = now()->format('m');  

        $prefix = "PP-{$year}{$month}";

        $lastPlan = ProductionPlan::where('companyId', $company->id)
            ->where('planNo', 'like', "{$prefix}%")
            ->orderBy('planNo', 'desc')
            ->first();

        if ($lastPlan) {
            $lastNumber = (int) substr($lastPlan->planNo, strlen($prefix));
            $newNumber = str_pad($lastNumber + 1, 4, '0', STR_PAD_LEFT);
        } else {
            $newNumber = '0001';
        }

        return "{$prefix}{$newNumber}";
}
}