<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VendorScorecard extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'totalScore' => 'float',
        'maxScore' => 'float',
        'scoreDate' => \App\Casts\DateOnlyCast::class,
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }

    public function reviewCycle(): BelongsTo
    {
        return $this->belongsTo(VendorReviewCycle::class, 'reviewCycleId');
    }

    public function createdByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function factorScores(): HasMany
    {
        return $this->hasMany(VendorProductScore::class, 'scorecardId');
    }
}