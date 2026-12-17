<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkOrderItem extends Model
{
    protected static function booted(): void
    {
        static::saving(function (WorkOrderItem $item) {
            if ($item->relationLoaded('workOrder') && $item->workOrder) {
                $item->destinationSectorId = $item->workOrder->sectorId;
            }
        });
    }

    protected $fillable = [
        'workOrderId', 'bomItemId', 'productId', 'requiredQty', 'allocatedQty',
        'issuedQty', 'consumedQty', 'returnedQty', 'scrapQty', 'uomId', 'baseQuantity', 'conversionFactor',
        'unitCost', 'totalCost', 'status', 'reservationId', 'issueId',
        'sectorId', 'destinationSectorId', 'remarks',
        'isExtraItem', 'extraItemReason',
    ];

    protected $casts = [
        'requiredQty' => 'decimal:4',
        'allocatedQty' => 'decimal:4',
        'issuedQty' => 'decimal:4',
        'consumedQty' => 'decimal:4',
        'returnedQty' => 'decimal:4',
        'scrapQty' => 'decimal:4',
        'unitCost' => 'decimal:2',
        'totalCost' => 'decimal:2',
        'isExtraItem' => 'boolean',
    ];

    // Relationships
    public function workOrder()
    {
        return $this->belongsTo(WorkOrder::class, 'workOrderId');
    }

    public function bomItem()
    {
        return $this->belongsTo(BomItem::class, 'bomItemId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function unit()
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    public function reservation()
    {
        return $this->belongsTo(StockReservation::class, 'reservationId');
    }

    public function materialIssue()
    {
        return $this->belongsTo(MaterialIssue::class, 'issueId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    // Methods
    public function allocate()
    {
        $this->update(['status' => 'allocated']);
    }

    public function issue()
    {
        $this->update(['status' => 'issued']);
    }

    public function consume()
    {
        $this->update(['status' => 'consumed']);
    }

    public function returnUnused()
    {
        $this->update(['status' => 'returned']);
    }
}
