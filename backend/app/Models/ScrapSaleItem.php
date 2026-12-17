<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScrapSaleItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'quantity'         => 'float',
        'unitPrice'        => 'float',
        'totalAmount'      => 'float',
        'baseQuantity'     => 'float',
        'conversionFactor' => 'float',
    ];

    public function scrapSale(): BelongsTo    { return $this->belongsTo(ScrapSale::class, 'scrapSaleId'); }
    public function disposalItem(): BelongsTo { return $this->belongsTo(DisposalItem::class, 'disposalItemId'); }
    public function product(): BelongsTo      { return $this->belongsTo(Product::class, 'productId'); }
    public function unit(): BelongsTo         { return $this->belongsTo(Unit::class, 'uomId'); }
}