<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductionPlanItem extends Model
{
    protected $fillable = [
        'planId',
        'productId',
        'bomId',
        'plannedQty',
        'uomId',
        'baseQuantity',
        'conversionFactor',
    ];

    public function plan(){ return $this->belongsTo(ProductionPlan::class,'planId'); }
    public function product(){ return $this->belongsTo(Product::class,'productId'); }
    public function bom(){ return $this->belongsTo(Bom::class,'bomId'); }
    public function unit(){ return $this->belongsTo(Unit::class, 'uomId'); }
    public function workOrders(){ return $this->hasMany(WorkOrder::class,'referenceId'); }

    public function createWorkOrder()
    {
        return WorkOrder::create([
            'productId'=>$this->productId,
            'bomId'=>$this->bomId,
            'plannedQty'=>$this->plannedQty,
            'referenceType'=>'production_plan',
            'referenceId'=>$this->id
        ]);
    }

    public function getCompletedQuantity()
    {
        return $this->workOrders->sum('completedQty');
    }
}