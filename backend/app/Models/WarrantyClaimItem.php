<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WarrantyClaimItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'qty' => 'float',
    ];

    public function warrantyClaim(): BelongsTo
    {
        return $this->belongsTo(WarrantyClaim::class, 'warrantyClaimId');
    }

    public function stock(): BelongsTo
    {
        return $this->belongsTo(Stock::class, 'stockId');
    }

    public function holdStock(): BelongsTo
    {
        return $this->belongsTo(Stock::class, 'holdStockId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }
}
