<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CountAdjustmentItem extends Model
{
    protected $guarded = ['id'];

    public function adjustment() { return $this->belongsTo(CountAdjustment::class, 'adjustmentId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function stock() { return $this->belongsTo(Stock::class, 'stockId'); }
    public function cycleCount() { return $this->belongsTo(CycleCount::class, 'cycleCountId'); }

    protected static function booted()
    {
        static::creating(function ($item) {
            if ($item->baseAdjustmentQty !== null && $item->baseAdjustmentQty !== '') {
                $item->adjustmentQty = (float) $item->baseAdjustmentQty;
            } else {
                $item->adjustmentQty = $item->actualQty - $item->systemQty;
            }
            $item->adjustmentValue = $item->adjustmentQty * $item->unitCost;
            $item->adjustmentDirection = $item->adjustmentQty >= 0 ? 'positive' : 'negative';
        });
    }
}