<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;


class VendorReturnItem extends Model
{
    protected $guarded = ['id'];
    
    public function vendorReturn() { return $this->belongsTo(VendorReturn::class, 'returnId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function grnItem() { return $this->belongsTo(GrnItem::class, 'grnItemId'); }
    public function poItem() { return $this->belongsTo(PoItem::class, 'poItemId'); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }
}