<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Eloquent\Relations\BelongsTo;


class WastageItem extends Model
{
    protected $fillable = [
        'wastageId','productId','stockId',
        'quantity','uom','unitCost','totalCost','quarantineCondition',
    'quarantineEntryId',
        'batchNo','lotNo','expiryDate','condition','remarks'
    ];

    protected $casts = [
        'expiryDate' => \App\Casts\DateOnlyCast::class
    ];

    public function wastage() { return $this->belongsTo(Wastage::class, 'wastageId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function stock() { return $this->belongsTo(Stock::class, 'stockId'); }

    public function calculateValue()
    {
        $this->totalCost = $this->quantity * $this->unitCost;
        $this->save();
    }

     public function deductStock() {
        DB::table('stocks')
            ->where('id', $this->stockId)
            ->decrement('quantity', $this->quantity);
    }
}

   