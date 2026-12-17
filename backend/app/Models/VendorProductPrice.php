<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class VendorProductPrice extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'priceBreaks' => 'array',
            'isContractPrice' => 'boolean',
            'isActive' => 'boolean',
            'effectiveFrom' => \App\Casts\DateOnlyCast::class,
            'effectiveTo' => \App\Casts\DateOnlyCast::class,
        ];
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function getPriceForQuantity(float $qty): float
    {
        $price = (float) $this->unitPrice;
        $breaks = $this->priceBreaks ?? [];

        if (!is_array($breaks)) {
            return $price;
        }

        foreach ($breaks as $break) {
            $min = $break['min'] ?? null;
            $max = $break['max'] ?? null;
            $breakPrice = $break['price'] ?? null;

            if ($breakPrice === null || $min === null) {
                continue;
            }

            if ($qty >= (float) $min && ($max === null || $qty <= (float) $max)) {
                $price = (float) $breakPrice;
            }
        }

        return $price;
    }

    public function isEffective(?Carbon $date = null): bool
    {
        $date = $date ?? Carbon::today();

        if (!$this->isActive) {
            return false;
        }

        if ($this->effectiveFrom && $this->effectiveFrom->gt($date)) {
            return false;
        }

        if ($this->effectiveTo && $this->effectiveTo->lt($date)) {
            return false;
        }

        return true;
    }
}
