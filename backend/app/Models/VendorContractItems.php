<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorContractItems extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'contract_price' => 'decimal:2',
        'rebate' => 'array',
    ];

    // Relationships

    public function contract()
    {
        return $this->belongsTo(VendorContracts::class, 'contract_id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    // Methods

    public function calculateRebate($quantity)
    {
        if (!$this->rebate || !isset($this->rebate['type']) || !isset($this->rebate['tiers'])) {
            return 0;
        }

        $tiers = collect($this->rebate['tiers'])->sortByDesc('min_qty');

        $applicableTier = null;
        foreach ($tiers as $tier) {
            if ($quantity >= $tier['min_qty']) {
                $applicableTier = $tier;
                break;
            }
        }

        if (!$applicableTier) {
            return 0;
        }

        $baseAmount = $quantity * $this->contract_price;

        if ($this->rebate['type'] === 'volume') {
            return $baseAmount * ($applicableTier['rebate_percent'] / 100);
        }

        return 0;
    }

    public function getPriceWithRebate($quantity)
    {
        $basePrice = $this->contract_price * $quantity;
        $rebate = $this->calculateRebate($quantity);

        return $basePrice - $rebate;
    }

    public function getEffectivePriceAttribute()
    {
        return $this->contract_price;
    }

    public function hasRebate()
    {
        return !empty($this->rebate);
    }
}