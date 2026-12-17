<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VendorReviewCycle extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'periodStart' => \App\Casts\DateOnlyCast::class,
        'periodEnd' => \App\Casts\DateOnlyCast::class,
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function scorecards(): HasMany
    {
        return $this->hasMany(VendorScorecard::class, 'reviewCycleId');
    }
}