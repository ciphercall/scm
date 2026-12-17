<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductionWastage extends Model
{
    protected $fillable = [
        'workOrderId', 'productId', 'wastageType', 'wastageDate', 'quantity',
        'uom', 'uomId', 'estimatedValue', 'reason', 'isExpected', 'isAbnormal',
        'reportedBy', 'remarks',
    ];

    protected $casts = [
        'quantity' => 'decimal:4',
        'estimatedValue' => 'decimal:2',
        'wastageDate' => \App\Casts\DateOnlyCast::class,
        'isExpected' => 'boolean',
        'isAbnormal' => 'boolean',
    ];

    public function workOrder(){ return $this->belongsTo(WorkOrder::class,'workOrderId'); }
    public function product(){ return $this->belongsTo(Product::class,'productId'); }
    public function reportedBy(){ return $this->belongsTo(User::class,'reportedBy'); }

    public function isWithinBomTolerance()
    {
        return $this->isExpected;
    }

    public function markAsAbnormal()
    {
        $this->update(['isAbnormal'=>true]);
    }

    public function calculateVariance($planned)
    {
        return $this->quantity - $planned;
    }

}