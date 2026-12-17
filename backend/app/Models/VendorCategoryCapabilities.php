<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorCategoryCapabilities extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'default_lead_days' => 'integer',
        'moq' => 'decimal:2',
    ];

    // Relationships

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function category()
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    // Scopes

    public function scopeByVendor($query, $vendorId)
    {
        return $query->where('vendor_id', $vendorId);
    }

    public function scopeByCategory($query, $categoryId)
    {
        return $query->where('category_id', $categoryId);
    }

    public function scopeByProduct($query, $productId)
    {
        return $query->where('product_id', $productId);
    }

    public function scopeByCapabilityLevel($query, $level)
    {
        return $query->where('capability_level', $level);
    }

    public function scopeStrategic($query)
    {
        return $query->where('capability_level', 'strategic');
    }

    public function scopePremium($query)
    {
        return $query->where('capability_level', 'premium');
    }

    // Methods

    public function isStrategic()
    {
        return $this->capability_level === 'strategic';
    }

    public function isPremium()
    {
        return $this->capability_level === 'premium';
    }

    public function isStandard()
    {
        return $this->capability_level === 'standard';
    }

    public function getCapabilityBadgeAttribute()
    {
        $badges = [
            'strategic' => 'danger',
            'premium' => 'warning',
            'standard' => 'success',
        ];

        return $badges[$this->capability_level] ?? 'secondary';
    }
}