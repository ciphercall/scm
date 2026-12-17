<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QcFailedItem extends Model
{
    public const STATUS_PENDING = 'pending';

    public const STATUS_RETURN_DRAFT = 'return_draft';

    public const STATUS_RETURN_IN_PROGRESS = 'return_in_progress';

    public const STATUS_RETURNED = 'returned';

    public const STATUS_REPLACEMENT_PENDING = 'replacement_pending';

    public const STATUS_RESOLVED = 'resolved';

    protected $fillable = [
        'qcInspectionId',
        'qcChunkLogId',
        'grnItemId',
        'companyId',
        'sectorId',
        'vendorId',
        'poId',
        'poItemId',
        'productId',
        'failedQty',
        'returnedQty',
        'status',
        'vendorReturnId',
        'stockId',
        'batchNo',
        'lotNo',
        'serialNo',
        'expiryDate',
        'uomId',
        'baseQuantity',
        'conversionFactor',
        'unitCost',
        'recordedAt',
        'createdBy',
        'updatedBy',
        'submittedBy',
        'approvedBy',
    ];

    protected function casts(): array
    {
        return [
            'failedQty' => 'float',
            'returnedQty' => 'float',
            'unitCost' => 'float',
            'expiryDate' => \App\Casts\DateOnlyCast::class,
            'recordedAt' => 'datetime',
        ];
    }

    public function getRemainingQtyAttribute(): float
    {
        return max(0.0, (float) $this->failedQty - (float) $this->returnedQty);
    }

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(QcInspection::class, 'qcInspectionId');
    }

    public function chunkLog(): BelongsTo
    {
        return $this->belongsTo(QcChunkLog::class, 'qcChunkLogId');
    }

    public function grnItem(): BelongsTo
    {
        return $this->belongsTo(GrnItem::class, 'grnItemId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class, 'poId');
    }

    public function purchaseOrderItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrderItem::class, 'poItemId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    public function vendorReturn(): BelongsTo
    {
        return $this->belongsTo(VendorReturn::class, 'vendorReturnId');
    }

    public function stock(): BelongsTo
    {
        return $this->belongsTo(Stock::class, 'stockId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }
}
