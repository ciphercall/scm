<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class RepairOrderMaterial extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'quantity'         => 'float',
        'baseQuantity'     => 'float',
        'conversionFactor' => 'float',
        'unitCost'         => 'float',
        'totalCost'        => 'float',
    ];

    protected static function booted(): void
    {
        static::saving(function (self $m) {
            $m->conversionFactor = $m->conversionFactor ?: 1;
            $m->baseQuantity     = round($m->quantity * $m->conversionFactor, 4);
            $m->totalCost        = round($m->quantity * $m->unitCost, 4);
        });
    }

    public function repairOrder(): BelongsTo     { return $this->belongsTo(RepairOrder::class, 'repairOrderId'); }
    public function repairOrderItem(): BelongsTo { return $this->belongsTo(RepairOrderItem::class, 'repairOrderItemId'); }
    public function product(): BelongsTo         { return $this->belongsTo(Product::class, 'productId'); }
    public function unit(): BelongsTo            { return $this->belongsTo(Unit::class, 'uomId'); }
    public function sector(): BelongsTo          { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function stock(): BelongsTo           { return $this->belongsTo(Stock::class, 'stockId'); }
}
