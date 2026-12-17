<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Audit row for every quantity returned to stock from a scrap sale
 * (mirrors RepairReturnItem). Snapshot columns are kept because the sale
 * line is removed once it is fully returned.
 */
class ScrapSaleReturnItem extends Model
{
    protected $table = 'scrap_sale_return_items';

    protected $guarded = ['id'];

    protected $casts = [
        'returnQty'     => 'float',
        'baseReturnQty' => 'float',
        'returnedAt'    => 'datetime',
    ];

    public function scrapSale(): BelongsTo
    {
        return $this->belongsTo(ScrapSale::class, 'scrapSaleId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function returnSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'returnSectorId');
    }

    public function returnedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'returnedBy');
    }
}
