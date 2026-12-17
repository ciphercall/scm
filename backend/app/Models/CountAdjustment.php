<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class CountAdjustment extends Model
{
    protected $guarded = ['id'];

    public function items() { return $this->hasMany(CountAdjustmentItem::class, 'adjustmentId'); }
    public function plan() { return $this->belongsTo(CycleCountPlan::class, 'planId'); }
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function cycleCount() { return $this->belongsTo(CycleCount::class, 'cycleCountId'); }
    public function approvedBy() { return $this->belongsTo(User::class, 'approvedBy'); }
    public function postedBy() { return $this->belongsTo(User::class, 'postedBy'); }
    public function creator(){ return $this->belongsTo(User::class, 'createdBy');}
   
   
    public function generateAdjustmentNo(Company $company): string
    {
        return "ADJ-" . $company->id . "-" . time();
    }


    public function addItem(Request $request)
    {
        $data = $request->validate([
            'cycleCountId' => 'required|exists:cycle_counts,id',
            'stockId' => 'required|exists:stocks,id',
            'productId' => 'required|exists:products,id',
            'systemQty' => 'required|numeric',
            'actualQty' => 'required|numeric',
            'unitCost' => 'required|numeric'
        ]);
        {
            $item = new CountAdjustmentItem($data);
            $this->items()->save($item);
            $this->calculateTotals();
            return $item;
        }

    }

    public function submit()
    {
        if ($this->status !== 'draft') {
            throw new \Exception('Only draft adjustments can be submitted.');
        }
        $this->status = 'pending_approval';
        $this->save();
        return $this->status === 'pending_approval';
    }

    public function approve()
    {
        if ($this->status !== 'pending_approval') {
            throw new \Exception('Only pending approval adjustments can be approved.');
        }
        $this->status = 'approved';
        $this->save();
     return $this->status === 'approved';
    }

    public function cancel()
    {
        if ($this->status !== 'draft') {
            throw new \Exception('Only draft adjustments can be cancelled.');
        }
        $this->status = 'cancelled';
        $this->save();
        return $this->status === 'cancelled';
    }

    public function calculateTotals()
    {
        $this->totalPositiveAdj = $this->items()->where('adjustmentDirection', 'positive')->sum('adjustmentValue');
        $this->totalNegativeAdj = $this->items()->where('adjustmentDirection', 'negative')->sum('adjustmentValue');
        $this->netAdjustment = $this->totalPositiveAdj - abs($this->totalNegativeAdj);
        $this->totalItems = $this->items()->count();
        $this->save();
    }

    public function post($userId)
    {
        return DB::transaction(function () use ($userId) {
            foreach ($this->items as $item) {
                $stock = Stock::find($item->stockId);
                if ($stock) {
                    $stock->quantity = $item->actualQty; 
                    $stock->save();
                    
                    if ($item->cycleCountId) {
                        CycleCount::where('id', $item->cycleCountId)->update(['status' => 'adjusted']);
                    }
                }
            }

            $this->update([
                'status' => 'posted',
                'isPosted' => true,
                'postedAt' => now(),
                'postedBy' => $userId
            ]);
        });
    }

     public function applyToStock(CountAdjustment $adjustment): void
    {
        foreach ($adjustment->items as $item) {
            $stock = Stock::findOrFail($item->stockId);
            
            $stock->increment('quantity', $item->adjustmentQty);
            
            Log::info("Adjusted stock ID {$item->stockId} by {$item->adjustmentQty}");
        }
    }


    //  public function CalculateTotals(): void
    // {
    //     $this->totalItems = $this->items()->count();
        
    //     $this->totalPositiveAdj = $this->items()
    //         ->where('adjustmentValue', '>', 0)
    //         ->sum('adjustmentValue');
        
    //     $this->totalNegativeAdj = abs($this->items()
    //         ->where('adjustmentValue', '<', 0)
    //         ->sum('adjustmentValue'));
        
    //     $this->netAdjustment = $this->items()->sum('adjustmentValue');
        
    //     $this->save();
    // }
}