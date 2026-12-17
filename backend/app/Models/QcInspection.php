<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class QcInspection extends Model
{
    use  HasFactory, SoftDeletes;

    protected $guarded = ['id'];
    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    protected $fillable = [
    'inspectionNo', 'poId', 'poItemId', 'grnId', 'grnItemId', 'productId',
    'companyId', 'sectorId', 'qcDepartmentId', 'receivedQty', 'sampleQty', 'passedQty',
    'failedQty', 'pendingQty', 'inspectedQty', 'uomId', 'baseQuantity', 'conversionFactor', 'batchNo', 'lotNo',
    'manufactureDate', 'expiryDate', 'warrantyDays', 'parameterResults', 'checklistResults',
    'overallScore', 'result', 'resultSummary', 'failureReason',
    'defectsFound', 'failedItemsDisposition', 'photos', 'documents',
    'remarks', 'challanNo', 'status', 'assignedTo', 'inspectedBy', 'inspectedAt',
    'approvedBy', 'approvedAt', 'createdBy', 'updatedBy'
    ];

    protected $appends = ['progressPercent'];

    protected function casts(): array
    {
        return [
            'parameterResults' => 'array',
            'checklistResults' => 'array',
            'defectsFound'     => 'array',
            'photos'           => 'array',
            'documents'        => 'array',
            'manufactureDate'  => \App\Casts\DateOnlyCast::class,
            'expiryDate'       => \App\Casts\DateOnlyCast::class,
            'inspectedAt'      => 'datetime',
            'approvedAt'       => 'datetime',
            'overallScore'     => 'float',
            'receivedQty'      => 'float',
            'sampleQty'        => 'float',
            'passedQty'        => 'float',
            'failedQty'        => 'float',
            'pendingQty'       => 'float',
            'inspectedQty'     => 'float',
            'warrantyDays'     => 'integer',
        ];
    }

    /* ========= RELATIONSHIPS ========= */

    public function grn(): BelongsTo
    { 
        return $this->belongsTo(GoodsReceiveNote::class, 'grnId'); 
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'poId');
    }

    public function purchaseOrderItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrderItem::class, 'poItemId');
    }

    public function grnItem(): BelongsTo
    { 
        return $this->belongsTo(GrnItem::class, 'grnItemId'); 
    }

    public function product(): BelongsTo
    { 
        return $this->belongsTo(Product::class, 'productId'); 
    }

    public function company(): BelongsTo
    { 
        return $this->belongsTo(Company::class, 'companyId'); 
    }

    public function sector(): BelongsTo
    { 
        return $this->belongsTo(Sector::class, 'sectorId'); 
    }

    public function qcDepartment(): BelongsTo
    {
        return $this->belongsTo(QcDepartment::class, 'qcDepartmentId');
    }
    
   

    public function details(): HasMany
    { 
        return $this->hasMany(QcInspectionDetail::class, 'inspectionId'); 
    }

    public function warningLogs(): HasMany
    {
        return $this->hasMany(QcWarningLog::class, 'inspectionId');
    }

    public function chunkLogs(): HasMany
    {
        return $this->hasMany(QcChunkLog::class, 'inspectionId')->orderByDesc('recordedAt');
    }

    public function putawayItem(): HasOne
    { 
        return $this->hasOne(PutawayItem::class, 'qcInspectionId'); 
    }

    public function assignedToUser(): BelongsTo
    { 
        return $this->belongsTo(User::class, 'assignedTo'); 
    }

    public function inspector(): BelongsTo
    { 
        return $this->belongsTo(User::class, 'inspectedBy'); 
    }

    public function approver(): BelongsTo
    { 
        return $this->belongsTo(User::class, 'approvedBy'); 
    }

    public function creator(): BelongsTo
    { 
        return $this->belongsTo(User::class, 'createdBy'); 
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    /* ========= METHODS ========= */

    public function start(): bool
    {
        return $this->update([
            'status' => 'in_progress',
            'inspectedAt' => now()
        ]);
    }

    public function complete(): bool
    {
        return $this->update(['status' => 'completed']);
    }

    public function cancel(): bool
    {
        return $this->update(['status' => 'cancelled']);
    }

    public function markPassed(): void
    {
        $this->update(['result' => 'passed']);
        $this->updateGrnItemStatus();
    }

    public function markFailed(): void
    {
        $this->update(['result' => 'failed']);
        $this->updateGrnItemStatus();
    }

    public function markPartial(): void
    {
        $this->update(['result' => 'partial']);
        $this->updateGrnItemStatus();
    }

    public function waive(): void
    {
        $this->update(['result' => 'waived']);
        $this->updateGrnItemStatus();
    }

    public function calculateScore(): float
    {
        $total = $this->details()->count();
        $passed = $this->details()->where('isPassed', true)->count();

        $score = $total ? round(($passed / $total) * 100, 2) : 0;
        $this->update(['overallScore' => $score]);
        
        return $score;
    }

    /**
     * Cumulative progress as a percentage of receivedQty.
     * Returns 0 when receivedQty is non-positive to avoid divide-by-zero.
     */
    public function getProgressPercentAttribute(): float
    {
        $received = (float) ($this->receivedQty ?? 0);
        if ($received <= 0) {
            return 0.0;
        }

        $inspected = (float) ($this->passedQty ?? 0) + (float) ($this->failedQty ?? 0);
        return min(100.0, round(($inspected / $received) * 100, 2));
    }

    /**
     * Clamp and derive pendingQty + inspectedQty from current counters.
     * Idempotent — safe to call multiple times.
     */
    public function recomputeCounters(): void
    {
        $received = (float) ($this->receivedQty ?? 0);
        $passed = max(0.0, (float) ($this->passedQty ?? 0));
        $failed = max(0.0, (float) ($this->failedQty ?? 0));

        $this->passedQty = $passed;
        $this->failedQty = $failed;
        $this->inspectedQty = min($received, $passed + $failed);
        $this->pendingQty = max(0.0, $received - ($passed + $failed));
    }

    public function isProgressComplete(): bool
    {
        $received = (float) ($this->receivedQty ?? 0);
        $inspected = (float) ($this->passedQty ?? 0) + (float) ($this->failedQty ?? 0);

        return $inspected >= $received - 0.0001;
    }

    public function getFailureDetails(): array
    {
        return [
            'reason' => $this->failureReason,
            'defects' => $this->defectsFound
        ];
    }

    public function requiresQc(): bool
    {
        return $this->grnItem?->requiresQc()
            ?? $this->purchaseOrderItem?->product?->requiresQc()
            ?? false;
    }

    public function updateGrnItemStatus(): void
    {
        if (!$this->grnItem && !$this->purchaseOrderItem) {
            return;
        }

        $receivedQty = (float) ($this->receivedQty ?? $this->grnItem->receivedQty ?? 0);
        $passedQty = max(0, (float) ($this->passedQty ?? 0));
        $failedQty = max(0, (float) ($this->failedQty ?? 0));
        $pendingQty = max(0, $receivedQty - ($passedQty + $failedQty));

        $status = 'partial_pass';
        if ($passedQty >= $receivedQty && $failedQty <= 0.0001) {
            $status = 'qc_passed';
        } elseif ($failedQty >= $receivedQty && $passedQty <= 0.0001) {
            $status = 'qc_failed';
        }

        $chunkItem = $this->grnItem;
        $isChunkTopology = $chunkItem
            && $chunkItem->grn
            && $chunkItem->grn->parentGrnId !== null;

        // Chunk child items store per-delivery deltas (from qc_chunk_logs), not
        // cumulative inspection totals — overwriting them double-counts on the parent.
        if ($chunkItem && !$isChunkTopology) {
            $chunkItem->update([
                'acceptedQty' => $passedQty,
                'rejectedQty' => $failedQty,
                'pendingQcQty' => $pendingQty,
                'status' => $status,
                'rejectionReason' => $status === 'qc_failed' ? ($this->failureReason ?: $this->failedItemsDisposition) : $chunkItem->rejectionReason,
            ]);
        }

        if ($this->purchaseOrderItem) {
            $this->purchaseOrderItem->update([
                'acceptedQty' => $passedQty,
                'rejectedQty' => $failedQty,
                'pendingQty' => max(0, (float) $this->purchaseOrderItem->quantity - ($passedQty + $failedQty)),
            ]);
        }

        $parentGrn = $this->grn;
        if ($parentGrn && $parentGrn->parentGrnId === null) {
            if ($isChunkTopology || $parentGrn->chunks()->exists()) {
                $parentGrn->recomputeFromChunks();
            } else {
                $parentGrn->calculateTotals();
            }

            $allCompleted = $parentGrn->qcInspections()->where('status', '!=', 'completed')->doesntExist();
            if ($allCompleted && $parentGrn->status === 'pending_qc') {
                $parentGrn->update(['status' => 'qc_completed']);
            }
        }
    }

    /* ========= BOOT METHOD ========= */

    public static function boot()
    {
        parent::boot();

        static::creating(function ($model) {
            if (empty($model->inspectionNo)) {
                $model->inspectionNo = DB::transaction(function () {
                    $year = now()->format('y');
                    $month = now()->format('m');
                    $prefix = "QC-{$year}{$month}";
                    $prefixLen = strlen($prefix);

                    DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

                    $last = QcInspection::withTrashed()
                        ->where('inspectionNo', 'like', "{$prefix}%")
                        ->orderByDesc('id')
                        ->lockForUpdate()
                        ->first();

                    $nextSequence = $last
                        ? ((int) substr($last->inspectionNo, $prefixLen)) + 1
                        : 1;

                    return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
                });
            }
        });
    }
}
