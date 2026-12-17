<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorContracts extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'start_date' => \App\Casts\DateOnlyCast::class,
        'end_date' => \App\Casts\DateOnlyCast::class,
        'terms' => 'array',
        'sla' => 'array',
    ];

    // Relationships

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'company_id');
    }

    public function contractItems()
    {
        return $this->hasMany(VendorContractItems::class, 'contract_id');
    }

    // Scopes

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function scopeByVendor($query, $vendorId)
    {
        return $query->where('vendor_id', $vendorId);
    }

    public function scopeByCompany($query, $companyId)
    {
        return $query->where('company_id', $companyId);
    }

    public function scopeExpiringSoon($query, $days = 30)
    {
        $targetDate = now()->addDays($days)->format('Y-m-d');
        $today = now()->format('Y-m-d');

        return $query->where('status', 'active')
            ->whereNotNull('end_date')
            ->whereBetween('end_date', [$today, $targetDate]);
    }

    public function scopeCurrent($query)
    {
        $today = now()->format('Y-m-d');

        return $query->where('status', 'active')
            ->where('start_date', '<=', $today)
            ->where(function ($q) use ($today) {
                $q->where('end_date', '>=', $today)
                    ->orWhereNull('end_date');
            });
    }

    // Methods

    public function isActive()
    {
        if ($this->status !== 'active') {
            return false;
        }

        $today = now();

        if ($today->lt($this->start_date)) {
            return false;
        }

        if ($this->end_date && $today->gt($this->end_date)) {
            return false;
        }

        return true;
    }

    public function getDaysRemainingAttribute()
    {
        if (!$this->end_date) {
            return null;
        }

        return now()->diffInDays($this->end_date, false);
    }

    public function isExpiring($days = 30)
    {
        if (!$this->end_date) {
            return false;
        }

        $daysRemaining = $this->days_remaining;

        return $daysRemaining !== null && $daysRemaining > 0 && $daysRemaining <= $days;
    }

    public function isExpired()
    {
        if (!$this->end_date) {
            return false;
        }

        return now()->gt($this->end_date);
    }

    public function getDurationAttribute()
    {
        if (!$this->end_date) {
            return null;
        }

        return $this->start_date->diffInDays($this->end_date);
    }

    public function getItemsCountAttribute()
    {
        return $this->contractItems()->count();
    }

    public function hasProduct($productId)
    {
        return $this->contractItems()->where('product_id', $productId)->exists();
    }

    public function getProductPrice($productId)
    {
        $item = $this->contractItems()->where('product_id', $productId)->first();

        return $item ? $item->contract_price : null;
    }

    public function getStatusBadgeAttribute()
    {
        $badges = [
            'active' => 'success',
            'closed' => 'secondary',
            'cancelled' => 'danger',
        ];

        return $badges[$this->status] ?? 'secondary';
    }
}