<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class WorkOrder extends Model
{
    use HasFactory, SoftDeletes;

    protected static function booted(): void
    {
        static::saving(function (WorkOrder $workOrder) {
            if ($workOrder->sectorId) {
                $workOrder->destinationSectorId = $workOrder->sectorId;
            }
        });
    }

    protected $fillable = [
        'workOrderNo', 'companyId', 'sectorId', 'destinationSectorId', 'bomId', 'productId',
        'plannedQty', 'completedQty', 'rejectedQty', 'reworkedQty', 'scrapQty', 'uom',
        'plannedStartDate', 'plannedEndDate', 'actualStartDate', 'actualEndDate',
        'startedAt', 'completedAt', 'priority', 'productionType', 'referenceType', 'referenceId',
        'estimatedMaterialCost', 'actualMaterialCost', 'estimatedLaborCost',
        'actualLaborCost', 'estimatedOverheadCost', 'actualOverheadCost',
        'totalEstimatedCost', 'totalActualCost', 'status', 'assignedTo',
        'supervisorId', 'instructions', 'remarks', 'approvedBy', 'approvedAt',
        'createdBy', 'updatedBy', 'submittedBy',
    ];

    protected $casts = [
        'plannedQty' => 'decimal:4',
        'completedQty' => 'decimal:4',
        'rejectedQty' => 'decimal:4',
        'reworkedQty' => 'decimal:4',
        'scrapQty' => 'decimal:4',
        'plannedStartDate' => \App\Casts\DateOnlyCast::class,
        'plannedEndDate' => \App\Casts\DateOnlyCast::class,
        'actualStartDate' => \App\Casts\DateOnlyCast::class,
        'actualEndDate' => \App\Casts\DateOnlyCast::class,
        'startedAt' => 'datetime',
        'completedAt' => 'datetime',
        'approvedAt' => 'datetime',
        'attachments' => 'array',
    ];

    /* Relationships */
    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function bom()
    {
        return $this->belongsTo(Bom::class, 'bomId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function items()
    {
        return $this->hasMany(WorkOrderItem::class, 'workOrderId');
    }

    public function outputs()
    {
        return $this->hasMany(ProductionOutput::class, 'workOrderId');
    }

    public function materialIssues()
    {
        return $this->hasMany(MaterialIssue::class, 'workOrderId');
    }

    public function localStocks()
    {
        return $this->hasMany(WorkOrderStock::class, 'workOrderId');
    }

    public function localStockMovements()
    {
        return $this->hasMany(WorkOrderStockMovement::class, 'workOrderId');
    }

    public function productRequests()
    {
        return $this->hasMany(ProductRequest::class, 'workOrderId');
    }

    public function assignedTo()
    {
        return $this->belongsTo(User::class, 'assignedTo');
    }

    public function supervisor()
    {
        return $this->belongsTo(User::class, 'supervisorId');
    }

    public function approvedBy()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function approver()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function releasedBy()
    {
        return $this->belongsTo(User::class, 'releasedBy');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter()
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    /* Methods */

    public function generateWorkOrderNo(Company $company): string
    {
        $year = now()->format('Y');
        $prefix = "WO-{$year}-";

        $last = WorkOrder::where('companyId', $company->id)
            ->where('workOrderNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->first();

        $number = $last
            ? intval(substr($last->workOrderNo, -5)) + 1
            : 1;

        return $prefix.str_pad($number, 5, '0', STR_PAD_LEFT);
    }

    public function calculateCosts()
    {
        $this->update([
            'totalActualCost' => $this->actualMaterialCost +
                               $this->actualLaborCost +
                               $this->actualOverheadCost,
        ]);
    }

    public function getCompletionPercentage()
    {
        return ($this->completedQty / $this->plannedQty) * 100;
    }

    /* Workflow */
    public function submit(WorkOrder $wo): WorkOrder
    {
        if ($wo->status !== 'draft') {
            throw new Exception('Invalid state transition.');
        }

        $wo->update(['status' => 'pending_approval']);

        return $wo;
    }

    public function approve(WorkOrder $wo, int $userId): WorkOrder
    {
        if ($wo->status !== 'pending_approval') {
            throw new Exception('WO not pending approval.');
        }

        $wo->update([
            'status' => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);

        return $wo;
    }

    public function release(WorkOrder $wo, int $userId): WorkOrder
    {
        if ($wo->status !== 'approved') {
            throw new Exception('WO must be approved.');
        }

        $wo->update([
            'status' => 'released',
            'releasedBy' => $userId,
            'releasedAt' => now(),
        ]);

        return $wo;
    }

    public function start(WorkOrder $wo): WorkOrder
    {
        if (! in_array($wo->status, ['released', 'materials_allocated'])) {
            throw new Exception('Cannot start.');
        }

        $wo->update([
            'status' => 'in_progress',
            'actualStartDate' => now(),
            'startedAt' => now(),
        ]);

        return $wo;
    }

    public function hold(WorkOrder $wo, string $reason): WorkOrder
    {
        $wo->update([
            'status' => 'on_hold',
            'remarks' => $reason,
        ]);

        return $wo;
    }

    public function resume(WorkOrder $wo): WorkOrder
    {
        $wo->update(['status' => 'in_progress']);

        return $wo;
    }

    public function complete(WorkOrder $wo): WorkOrder
    {
        if ($wo->completedQty < $wo->plannedQty) {
            throw new Exception('Production not fully completed.');
        }

        $wo->update([
            'status' => 'completed',
            'actualEndDate' => now(),
            'completedAt' => now(),
        ]);

        return $wo;
    }

    public function close(WorkOrder $wo): WorkOrder
    {
        if ($wo->status !== 'completed') {
            throw new Exception('WO must be completed first.');
        }

        $wo->update(['status' => 'closed']);

        return $wo;
    }

    public function cancel(WorkOrder $wo, string $reason): WorkOrder
    {
        $wo->update([
            'status' => 'cancelled',
            'remarks' => $reason,
        ]);

        return $wo;
    }

    public function allocateMaterials(WorkOrder $wo): void
    {
        foreach ($wo->items as $item) {

            $item->allocatedQty = $item->requiredQty;
            $item->status = 'allocated';
            $item->save();
        }

        $wo->update(['status' => 'materials_allocated']);
    }

    public function releaseMaterials(WorkOrder $wo): void
    {
        foreach ($wo->items as $item) {
            $item->status = 'issued';
            $item->issuedQty = $item->allocatedQty;
            $item->save();
        }
    }

    public function issueMaterials(WorkOrder $wo): MaterialIssue
    {
        return MaterialIssue::create([
            'workOrderId' => $wo->id,
            'issueDate' => now(),
            'issuedBy' => auth()->id() ?? 1,
        ]);
    }

    public function recordOutput($data)
    {
        return $this->outputs()->create($data);
    }

    public function recordScrap($qty)
    {
        $this->increment('scrapQty', $qty);
    }

    public function updatePriority($priority)
    {

        $this->priority = $priority;

        return $this->save();
    }
}
