<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PurchaseRequisitionItem extends Model
{
    protected $fillable = [
        'prId',
        'productId',
        'preferredVendorId',
        'quarantineItemId',
        'quantity',
        'orderedQty',
        'pendingQty',
        'uomId',
        'baseQuantity',
        'conversionFactor',
        'estimatedPrice',
        'amount',
        'taxRate',
        'taxAmount',
        'totalAmount',
        'specifications',
        'remarks',
        'status',
        'requestItemId',
    ];

   
    //  Relationships
   

    public function purchaseRequisition()
    {
        return $this->belongsTo(PurchaseRequisition::class, 'prId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

     public function department()
    {
        return $this->belongsTo(Department::class, 'departmentId');
    }

    public function preferredVendor()
    {
        return $this->belongsTo(Vendor::class, 'preferredVendorId');
    }

    public function requestItem()
    {
        return $this->belongsTo(ProductRequestItem::class, 'requestItemId');
    }

    public function unit()
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    public function rfqItems()
    {
        return $this->hasMany(RfqItem::class, 'prItemId');
    }

    public function poItems()
    {
        return $this->hasMany(PurchaseOrderItem::class, 'prItemId');
    }

   
    //  Business Methods
   

    public function calculateAmount(): void
    {
        $amount = $this->quantity * ($this->estimatedPrice ?? 0);
        $tax    = $amount * (($this->taxRate ?? 0) / 100);

        $this->update([
            'amount'      => $amount,
            'taxAmount'   => $tax,
            'totalAmount' => $amount + $tax,
            'pendingQty'  => $this->quantity - $this->orderedQty,
        ]);
    }

    public function getPendingQty(): float
    {
        return max(0, $this->quantity - $this->orderedQty);
    }

    public function updateOrderedQty(): void
    {
        // Only POs that still hold quantity count. Cancelled/rejected POs release it,
        // matching the filter PurchaseOrderService::syncItems() already uses.
        $ordered = (float) $this->poItems()
            ->whereHas('purchaseOrder', fn ($q) => $q->whereNotIn('status', ['cancelled', 'rejected']))
            ->sum('quantity');

        $this->update([
            'orderedQty' => $ordered,
            'pendingQty' => max($this->quantity - $ordered, 0),
            'status'     => match (true) {
                $ordered <= 0 => 'pending',
                $ordered >= $this->quantity => 'fully_ordered',
                default => 'partially_ordered',
            },
        ]);
    }

    protected ?float $liveOrdered = null;

// Quantity actually held by active POs (cancelled/rejected release it)
    protected function liveOrderedQty(): float
    {
        return $this->liveOrdered ??= (float) $this->poItems()
            ->whereHas('purchaseOrder', fn ($q) => $q->whereNotIn('status', ['cancelled', 'rejected']))
            ->sum('quantity');
    }

    public function getOrderedQtyAttribute($value)
    {
        return $this->liveOrderedQty();
    }

    public function getPendingQtyAttribute($value)
    {
        return max(0, (float) $this->quantity - $this->liveOrderedQty());
    }

    public function getStatusAttribute($value)
    {
        // Only override the order-progress states; leave any other status untouched
        if (! in_array($value, ['pending', 'partially_ordered', 'fully_ordered'], true)) {
            return $value;
        }

        $ordered = $this->liveOrderedQty();

        return match (true) {
            $ordered <= 0 => 'pending',
            $ordered >= (float) $this->quantity => 'fully_ordered',
            default => 'partially_ordered',
        };
    }
}
