<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PurchaseOrderItem extends Model
{
    protected $fillable = [
       'poId','productId','prItemId','quotationItemId',
        'quantity','receivedQty','acceptedQty','rejectedQty','invoicedQty','pendingQty','focType',
        'uomId','unitPrice','discount','discountPercent','amount','taxRate','vatRate','vatAmount','taxAmount','totalAmount',
        'brandId','origin','specifications','remarks','expectedDeliveryDate','leadTimeDays','warrantyDays','warrantyTerms','packagingType','withPackaging','status'
    ];

    public const FOC_TYPES = 
        [
            'Gift',
            'Sample',
            'Bonus',
            'Trial',
        ];

  

    public function purchaseOrder() { return $this->belongsTo(PurchaseOrder::class, 'poId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function prItem() { return $this->belongsTo(PurchaseRequisitionItem::class); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }
    public function brand() { return $this->belongsTo(Brand::class, 'brandId'); }
    public function quotationItem() { return $this->belongsTo(VendorQuotationItem::class); }

    public function calculateAmount(): void
    {
        $subtotal = $this->quantity * $this->unitPrice;
        $discount = $this->discount ?? 0;

        if ($discount <= 0 && ($this->discountPercent ?? 0) > 0) {
            $discount = $subtotal * (($this->discountPercent ?? 0) / 100);
        }

        $this->amount = max($subtotal - $discount, 0);
        $this->taxAmount = ($this->amount * $this->taxRate) / 100;
        $vatAmount = ($this->amount * ($this->vatRate ?? 0)) / 100;
        $this->vatAmount = $vatAmount;

        $this->totalAmount =
            $this->amount +
            $this->taxAmount +
            $vatAmount;
                    $this->pendingQty = max($this->quantity - ($this->receivedQty ?? 0), 0);
        $this->save();
    }

 public function qcSectorId(): ?int
{
    return \App\Models\PoDeliverySchedule::query()
        ->where('poItemId', $this->id)
        ->orderBy('scheduledDate')
        ->value('sectorId')
        ?? \App\Models\PoDeliverySchedule::query()
        ->where('poId', $this->poId)
        ->orderBy('scheduledDate')
        ->value('sectorId')
        ?? $this->purchaseOrder->sectorId;
}

    public function getPendingQty(): float
    {
        return $this->quantity - $this->receivedQty;
    }
}
