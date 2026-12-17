<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class VendorInfo extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'vendor_info';
    protected $guarded = ['id'];

    protected $casts = [
        'is_default' => 'boolean',
    ];

    // Relationships

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    // Scopes

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function scopeDefault($query)
    {
        return $query->where('is_default', true);
    }

    public function scopeByRole($query, $role)
    {
        return $query->where('role', $role);
    }

    public function scopeByVendor($query, $vendorId)
    {
        return $query->where('vendor_id', $vendorId);
    }

    // Methods

    public function getFullAddressAttribute()
    {
        $parts = array_filter([
            $this->address_line1,
            $this->address_line2,
            $this->city,
            $this->district,
            $this->postal_code,
        ]);

        return implode(', ', $parts);
    }

    public function getBankDetailsAttribute()
    {
        return [
            'bank_name' => $this->bank_name,
            'branch_name' => $this->branch_name,
            'account_name' => $this->account_name,
            'account_no' => $this->account_no,
            'routing_no' => $this->routing_no,
            'swift_code' => $this->swift_code,
        ];
    }

    public function getContactDetailsAttribute()
    {
        return [
            'name' => $this->contact_name,
            'role' => $this->role,
            'phone' => $this->vendor->phone ?? null,
            'alt_phone' => $this->alt_phone,
            'email' => $this->vendor->email ?? null,
        ];
    }

    public function isDefault()
    {
        return $this->is_default === true;
    }

    public function getRoleBadgeAttribute()
    {
        $badges = [
            'sales' => 'primary',
            'accounts' => 'success',
            'manager' => 'warning',
            'support' => 'info',
        ];

        return $badges[$this->role] ?? 'secondary';
    }
}