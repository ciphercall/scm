<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RfqItem extends Model
{
    
    protected $fillable = [
        'rfqId','productId','prItemId',
        'quantity','uomId','baseQuantity','conversionFactor','estimatedPrice',
        'estimatedAmount','specifications','remarks'
    ];

    public function rfq() { return $this->belongsTo(Rfq::class, 'rfqId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function prItem() { return $this->belongsTo(PurchaseRequisitionItem::class, 'prItemId'); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }
    public function quotationItems() { return $this->hasMany(VendorQuotationItem::class, 'rfqItemId'); }
}
