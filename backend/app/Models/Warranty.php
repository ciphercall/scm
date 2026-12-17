<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Builder;
use Carbon\Carbon;

class Warranty extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'companyId',
        'productId',
        'vendorId',
        'poId',
        'grnId',
        'serialNo',
        'batchNo',
        'assetTag',
        'purchaseDate',
        'warrantyStartDate',
        'warrantyEndDate',
        'warrantyMonths',
        'warrantyType',
        'coverageDetails',
        'exclusions',
        'terms',
        'vendorContact',
        'serviceCenter',
        'serviceCenterPhone',
        'status',
        'warrantyDocuments',
        'remarks',
        'totalClaims',
        'totalClaimValue',
        'createdBy',
    ];

    protected $casts = [
        'purchaseDate' => \App\Casts\DateOnlyCast::class,
        'warrantyStartDate' => \App\Casts\DateOnlyCast::class,
        'warrantyEndDate' => \App\Casts\DateOnlyCast::class,
        'coverageDetails' => 'array',
        'exclusions' => 'array',
        'warrantyDocuments' => 'array',
        'totalClaimValue' => 'decimal:2',
    ];

    //  Relationships
    

    public function company()
    {
        return $this->belongsTo(\App\Models\Company::class, 'companyId');
    }

    public function product()
    {
        return $this->belongsTo(\App\Models\Product::class, 'productId');
    }

    public function vendor()
    {
        return $this->belongsTo(\App\Models\Vendor::class, 'vendorId');
    }

    public function purchaseOrder()
    {
        return $this->belongsTo(\App\Models\PurchaseOrder::class, 'poId');
    }

    public function grn()
    {
        return $this->belongsTo(\App\Models\GoodsReceiveNote::class, 'grnId');
    }

    public function claims()
    {
        return $this->hasMany(\App\Models\WarrantyClaim::class, 'warrantyId');
    }

    public function creator()
    {
        return $this->belongsTo(\App\Models\User::class, 'createdBy');
    }

    // Business Logic

    public function isActive(): bool
    {
        return $this->status === 'active'
            && Carbon::today()->between($this->warrantyStartDate, $this->warrantyEndDate);
    }

    public function isExpired(): bool
    {
        return Carbon::today()->greaterThan($this->warrantyEndDate);
    }

    public function getDaysRemaining(): int
    {
        if ($this->isExpired()) {
            return 0;
        }

        return Carbon::today()->diffInDays($this->warrantyEndDate);
    }

    public function canClaim(): bool
    {
        return $this->isActive();
    }

    public function recordClaim(float $amount = 0): void
    {
        $this->increment('totalClaims');
        $this->increment('totalClaimValue', $amount);
    }

    public function scopeGetExpiringWarranties(Builder $query, int $days = 30): Builder
    {
        return $query->where('status', 'active')
            ->whereDate('warrantyEndDate', '<=', Carbon::today()->addDays($days))
            ->whereDate('warrantyEndDate', '>=', Carbon::today());
    }
}
