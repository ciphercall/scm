<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class FreightRule extends Model
{
    /** @use HasFactory<\Database\Factories\FreightRuleFactory> */
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    protected $fillable = [
        'ruleCode',
        'ruleName',
        'chargeType',
        'chargeValue',
        'minOrderValue',
        'maxWeight',
        'vendorId',
        'zoneId',
        'companyId',
        'description',
        'status',
        'createdBy',
        'updatedBy',
        'submittedBy',
        'approvedBy',
    ];

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zoneId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function calculateFreight(float $amount, float $weight = 0.0): float
    {
        $chargeValue = (float) $this->chargeValue;

        if ($chargeValue <= 0) {
            return 0.0;
        }

        return match ($this->chargeType) {
            'percentage' => ($amount * $chargeValue) / 100,
            'weight_based', 'volume_based', 'per_unit' => $chargeValue * $weight,
            default => $chargeValue,
        };
    }
}
