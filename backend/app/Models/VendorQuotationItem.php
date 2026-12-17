<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorQuotationItem extends Model
{
    protected $fillable = [
        'quotationId','rfqItemId','prItemId','productId','quantity',
        'uomId','baseQuantity','conversionFactor','unitPrice','discount','discountPercent','warrantyDays','warrantyTerms',
        'taxRate','taxAmount','amount','leadTimeDays',
        'brand','origin','specifications','remarks',
        'isAwarded','awardedQty',
    ];

    protected $casts = [
        'isAwarded' => 'boolean',
        'awardedQty' => 'float',
    ];

    public function scopeAwarded($query)
    {
        return $query->where('isAwarded', true);
    }

    public function quotation() { return $this->belongsTo(VendorQuotation::class, 'quotationId'); }
    public function rfqItem() { return $this->belongsTo(RfqItem::class, 'rfqItemId'); }
    public function prItem() { return $this->belongsTo(PurchaseRequisitionItem::class, 'prItemId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }
}
