<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class TaxRule extends Model
{
    /** @use HasFactory<\Database\Factories\TaxRuleFactory> */
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 'active');
    }

    public function scopeByCategory(Builder $query, int $categoryId): Builder
    {
        return $query->where('categoryId', $categoryId);
    }

    public function scopeEffective(Builder $query, ?string $date = null): Builder
    {
        $date = $date ?? now()->toDateString();

        return $query->whereDate('effectiveFrom', '<=', $date)
            ->where(function (Builder $innerQuery) use ($date) {
                $innerQuery->whereNull('effectiveTo')->orWhereDate('effectiveTo', '>=', $date);
            });
    }

    public function calculateTax(float $amount): float
    {
        $rate = (float) $this->rate;

        if ($rate <= 0) {
            return 0.0;
        }

        if ($this->isInclusive) {
            $divisor = 1 + ($rate / 100);

            return $amount - ($amount / $divisor);
        }

        return ($amount * $rate) / 100;
    }
}
