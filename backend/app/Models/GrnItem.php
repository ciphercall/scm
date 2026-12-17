<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GrnItem extends Model
{
    protected $fillable = [
        'grnId', 'poItemId', 'productId',
        'orderedQty', 'previouslyReceivedQty',
        'receivedQty', 'acceptedQty', 'rejectedQty', 'pendingQcQty', 'adjustedQty', 'stockPostedQty',
        'uomId', 'baseQuantity', 'conversionFactor', 'unitPrice', 'totalAmount','focType',
        'batchNo', 'lotNo', 'serialNo',
        'manufactureDate', 'expiryDate',
         'status',
        'rejectionReason', 'remarks'
    ];

    protected $casts = [
        'manufactureDate' => \App\Casts\DateOnlyCast::class,
        'expiryDate' => \App\Casts\DateOnlyCast::class
    ];

    /* ================= RELATIONSHIPS ================= */

    public function grn()
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'grnId');
    }

    public function poItem()
    {
        return $this->belongsTo(PurchaseOrderItem::class, 'poItemId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function unit()
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    /* ================= METHODS ================= */

    public function markQcPassed(): void
    {
        $this->update([
            'status' => 'qc_passed',
            'acceptedQty' => $this->receivedQty,
            'pendingQcQty' => 0
        ]);
    }

    public function markQcFailed(string $reason): void
    {
        $this->update([
            'status' => 'qc_failed',
            'rejectedQty' => $this->receivedQty,
            'rejectionReason' => $reason,
            'pendingQcQty' => 0
        ]);
    }

    public function partialQcPass(float $accepted, float $rejected): void
    {
        $this->update([
            'status' => 'partial_pass',
            'acceptedQty' => $accepted,
            'rejectedQty' => $rejected,
            'pendingQcQty' => 0
        ]);
    }

    public function calculatePendingQcQty(): float
    {
        return max(0, $this->receivedQty - ($this->acceptedQty + $this->rejectedQty));
    }
}
