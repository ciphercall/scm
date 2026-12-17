<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CycleCount extends Model
{
    protected $guarded = ['id'];

    public function plan() { return $this->belongsTo(CycleCountPlan::class, 'planId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function stock() { return $this->belongsTo(Stock::class, 'stockId'); }
    public function firstCounter() { return $this->belongsTo(User::class, 'firstCountBy'); }

    public function recordCount($qty, $userId)
    {
        $this->firstCountQty = $qty;
        $this->firstCountBy = $userId;
        $this->firstCountAt = now();
        $this->countedQty = $qty;
        
        $this->calculateVariance();

        // Business Logic: Auto-trigger recount if variance exceeds 10% (example threshold)
        if (abs($this->variancePercent) > 10) {
            $this->status = 'recount_required';
            $this->recountRequired = true;
        } else {
            $this->status = 'counted';
        }
        
        $this->save();
        $this->plan->calculateProgress();
    }

    public function calculateVariance()
    {
        $this->varianceQty = $this->countedQty - $this->systemQty;
        $this->varianceValue = $this->varianceQty * ($this->stock->unitCost ?? 0);
        $this->variancePercent = $this->systemQty != 0 ? ($this->varianceQty / $this->systemQty) * 100 : 100;
    }

    public function approveVariance($userId)
    {
        $this->update(['status' => 'variance_approved']);
    }
}