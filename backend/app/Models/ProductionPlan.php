<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class ProductionPlan extends Model
{
    use SoftDeletes;

    public function company(){ return $this->belongsTo(Company::class,'companyId'); }
    public function items(){ return $this->hasMany(ProductionPlanItem::class,'planId'); }
    public function approvedBy(){ return $this->belongsTo(User::class,'approvedBy'); }
    public function creator(){ return $this->belongsTo(User::class,'createdBy'); }

   

    public function submit(){ $this->update(['status'=>'pending_approval']); }
    public function approve(){ $this->update(['status'=>'approved','approvedBy'=>auth()->id(),'approvedAt'=>now()]); }
    public function activate(){ $this->update(['status'=>'in_progress']); }

   public function generatePlanNo(Company $company): string
    {
        $year = now()->format('Y');
        $prefix = "PLAN-{$year}-";

        $last = ProductionPlan::where('companyId', $company->id)
            ->where('planNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->first();

        $number = $last
            ? intval(substr($last->planNo, -5)) + 1
            : 1;

        return $prefix . str_pad($number, 5, '0', STR_PAD_LEFT);
    }
    public function getTotalQuantity()
    {
        return $this->items->sum('plannedQty');
    }

    public function getProgressPercentage()
    {
        return ($this->items->sum('producedQty')/$this->getTotalQuantity())*100;
    }
}