<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReplenishmentRecommendation extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'currentAvailableQty' => 'float',
        'onOrderQty' => 'float',
        'inTransitQty' => 'float',
        'dailyDemandRate' => 'float',
        'stockCoverDays' => 'float',
        'leadTimeDays' => 'integer',
        'recommendedQty' => 'float',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function policy(): BelongsTo
    {
        return $this->belongsTo(ReorderPolicy::class, 'policyId');
    }

    public function convertedRequest(): BelongsTo
    {
        return $this->belongsTo(ProductRequest::class, 'convertedRequestId');
    }
}