<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockReceiveDetails extends Model
{
    protected $fillable = [
        'receiveId', 'productId', 'transferItemId', 'transferQty', 'deviationQty',
        'receiveQty', 'uomId', 'baseQuantity', 'conversionFactor', 'expiredDate', 'batchNo',
        'lotNo', 'note', 'unitCost', 'totalCost', 'status'
    ];

    protected $casts = [
        'expiredDate' => \App\Casts\DateOnlyCast::class,
        'transferQty' => 'decimal:4',
        'deviationQty' => 'decimal:4',
        'receiveQty' => 'decimal:4',
        'unitCost' => 'decimal:2',
        'totalCost' => 'decimal:2',
    ];

    // Relationships
    public function stockReceive(): BelongsTo
    {
        return $this->belongsTo(StockReceive::class, 'receiveId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }
}