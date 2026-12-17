<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Vendor extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = ['id'];
    protected $fillable = [
    'company_id',
    'vendor_code',
    'legal_name',
    'display_name',
    'phone',
    'email',
    'vendor_category',
    'vendor_type',
    'status',
    'tin_no',
    'vat_no',
    'bin_no',
    'trade_license_no',
    'payment_term_days',
    'credit_limit',
    'default_currency',
    'approval_status',
    'risk_level',
    'search_text',
    'opening_balance',
    'sales_ledger_id',
    'sales_synced_at',
];

    protected $casts = [
        'payment_term_days' => 'integer',
        'credit_limit' => 'decimal:2',
        'opening_balance' => 'decimal:2',
        'sales_ledger_id' => 'integer',
        'sales_synced_at' => 'datetime',
    ];

    // Relationships

    public function company()
    {
        return $this->belongsTo(Company::class, 'company_id');
    }

     public function payableSchedules()
    {
        return $this->hasMany(PayableSchedule::class, 'vendorId');
    }

    public function vendorInfo()
    {
        return $this->hasMany(VendorInfo::class, 'vendor_id');
    }

    public function defaultVendorInfo()
    {
        return $this->hasOne(VendorInfo::class, 'vendor_id')->where('is_default', true);
    }

    public function categoryCapabilities()
    {
        return $this->hasMany(VendorCategoryCapabilities::class, 'vendor_id');
    }

    public function kpiMonthly()
    {
        return $this->hasMany(VendorKpiMonthly::class, 'vendor_id');
    }

    public function latestKpi()
    {
        return $this->hasOne(VendorKpiMonthly::class, 'vendor_id')
            ->orderByDesc('year')
            ->orderByDesc('month');
    }

    public function contracts()
    {
        return $this->hasMany(VendorContracts::class, 'vendor_id');
    }

     public function contractItems()
    {
        return $this->hasManyThrough(
        VendorContractItems::class, 
        VendorContracts::class,     
        'vendor_id',                
        'contract_id',              
        'id',                       
        'id'                        
    );
    }

    public function activeContracts()
    {
        return $this->hasMany(VendorContracts::class, 'vendor_id')
            ->where('status', 'active');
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

    public function scopeApproved($query)
    {
        return $query->where('approval_status', 'approved');
    }

    public function scopeByCompany($query, $companyId)
    {
        return $query->where('company_id', $companyId);
    }

    public function scopeByRisk($query, $riskLevel)
    {
        return $query->where('risk_level', $riskLevel);
    }

    public function scopeByCategory($query, $categoryValue)
    {
        return $query->where('vendor_category', $categoryValue);
    }

    public function scopeByType($query, $type)
    {
        return $query->where('vendor_type', $type);
    }

    // Methods

    public function getLatestKpi()
    {
        return $this->kpiMonthly()
            ->orderByDesc('year')
            ->orderByDesc('month')
            ->first();
    }

    public function getPerformanceScore()
    {
        $latestKpi = $this->getLatestKpi();

        if (!$latestKpi) {
            return 0;
        }

        // Weighted scoring
        $ontimeScore = ($latestKpi->ontime_delivery_rate / 100) * 0.40;
        $qcScore = ($latestKpi->qc_pass_rate / 100) * 0.30;
        $defectScore = (1 - ($latestKpi->defect_rate / 100)) * 0.20;

        $leadTimeScore = 0.10;
        if ($latestKpi->avg_lead_days > 0) {
            $leadTimeScore = max(0, min(0.10, (7 / $latestKpi->avg_lead_days) * 0.10));
        }

        $totalScore = ($ontimeScore + $qcScore + $defectScore + $leadTimeScore) * 100;

        return round($totalScore, 2);
    }

    public function hasCapabilityForCategory($categoryId)
    {
        return $this->categoryCapabilities()
            ->where('category_id', $categoryId)
            ->exists();
    }

    public function hasCapabilityForProduct($productId)
    {
        return $this->categoryCapabilities()
            ->where('product_id', $productId)
            ->exists();
    }

    public function getActiveContract()
    {
        return $this->contracts()
            ->where('status', 'active')
            ->where('start_date', '<=', now())
            ->where(function ($query) {
                $query->where('end_date', '>=', now())
                    ->orWhereNull('end_date');
            })
            ->first();
    }

    public function isApproved()
    {
        return $this->approval_status === 'approved';
    }

    public function isLocal(): bool
    {
        return $this->vendor_category === 'local';
    }

    public function isFixed(): bool
    {
        return $this->vendor_category === 'fixed';
    }

    public function isManufacturer(): bool
    {
        return $this->vendor_type === 'manufacturer';
    }

    public function isReseller(): bool
    {
        return $this->vendor_type === 'reseller';
    }

    public function hasDetailedProfile(): bool
    {
        $defaultInfo = $this->relationLoaded('defaultVendorInfo')
            ? $this->defaultVendorInfo
            : $this->defaultVendorInfo()->first();

        return filled($this->phone)
            && filled($this->email)
            && filled($this->tin_no)
            && filled($this->trade_license_no)
            && filled($this->default_currency)
            && $defaultInfo !== null
            && filled($defaultInfo->contact_name)
            && filled($defaultInfo->bank_name)
            && filled($defaultInfo->account_name)
            && filled($defaultInfo->account_no)
            && filled($defaultInfo->address_line1)
            && filled($defaultInfo->city)
            && filled($defaultInfo->country_code);
    }

    public function isActive()
    {
        return $this->status === 'active';
    }

    public function isSuspended()
    {
        return $this->status === 'suspended';
    }

    public function isBlacklisted()
    {
        return $this->status === 'blacklisted';
    }

    public function getFullNameAttribute()
    {
        return "{$this->vendor_code} - {$this->display_name}";
    }

    // Accessors

    public function getStatusBadgeAttribute()
    {
        $badges = [
            'active' => 'success',
            'inactive' => 'secondary',
            'suspended' => 'warning',
            'blacklisted' => 'danger',
        ];

        return $badges[$this->status] ?? 'secondary';
    }

    public function getRiskBadgeAttribute()
    {
        $badges = [
            'low' => 'success',
            'medium' => 'warning',
            'high' => 'danger',
        ];

        return $badges[$this->risk_level] ?? 'secondary';
    }
}