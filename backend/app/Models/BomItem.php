<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BomItem extends Model
{
    protected $fillable = [
        'bomId',
        'productId',
        'quantity',
        'uom',
        'unitCost',
        'totalCost',
        'scrapPercent',
        'quantityWithScrap',
        'isOptional',
        'isPhantom',
        'phantomBomId',
        'sequence',
        'operationStep',
        'hasSubstitute',
        'substituteProductId',
        'remarks'
    ];

    protected $casts = [
        'quantity' => 'decimal:4',
        'unitCost' => 'decimal:2',
        'totalCost' => 'decimal:2',
        'scrapPercent' => 'decimal:2',
        'quantityWithScrap' => 'decimal:4',
        'isOptional' => 'boolean',
        'isPhantom' => 'boolean',
        'hasSubstitute' => 'boolean'
    ];

        //  Relationships
    

    public function bom()
    {
        return $this->belongsTo(Bom::class, 'bomId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function phantomBom()
    {
        return $this->belongsTo(Bom::class, 'phantomBomId');
    }

    public function substituteProduct()
    {
        return $this->belongsTo(Product::class, 'substituteProductId');
    }

        //  Core Calculations
    

    //  Calculate quantity including scrap
     
    public function getQuantityWithScrap()
    {
        $scrapFactor = 1 + ($this->scrapPercent / 100);
        return round($this->quantity * $scrapFactor, 4);
    }

    //  Calculate effective cost including scrap
     
    public function getEffectiveCost()
    {
        $qty = $this->getQuantityWithScrap();
        return round($qty * $this->unitCost, 2);
    }

    //  Check if substitute exists and is usable
     
    public function hasSubstitute()
    {
        return $this->hasSubstitute && $this->substituteProductId !== null;
    }

        //  Model Events (Auto Calculation)
    

    protected static function boot()
    {
        parent::boot();

        static::saving(function ($item) {

            $item->quantityWithScrap = $item->getQuantityWithScrap();

            $item->totalCost = $item->getEffectiveCost();
        });
    }
}
