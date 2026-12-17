<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VendorKpiMonthly extends Model
{
    use HasFactory;

    protected $table = 'vendor_kpi_monthly';
    protected $guarded = ['id'];

    protected $casts = [
        'year' => 'integer',
        'month' => 'integer',
        'po_count' => 'integer',
        'grn_count' => 'integer',
        'total_spend' => 'decimal:2',
        'ontime_delivery_rate' => 'decimal:2',
        'avg_lead_days' => 'decimal:2',
        'qc_pass_rate' => 'decimal:2',
        'defect_rate' => 'decimal:2',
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

    // Scopes

    public function scopeByVendor($query, $vendorId)
    {
        return $query->where('vendor_id', $vendorId);
    }

    public function scopeByCompany($query, $companyId)
    {
        return $query->where('company_id', $companyId);
    }

    public function scopeByPeriod($query, $year, $month)
    {
        return $query->where('year', $year)->where('month', $month);
    }

    public function scopeTopPerformers($query, $metric = 'ontime_delivery_rate')
    {
        return $query->orderByDesc($metric);
    }

    public function scopeCurrentMonth($query)
    {
        return $query->where('year', date('Y'))->where('month', date('m'));
    }

    // Methods

    public function getPeriodAttribute()
    {
        return $this->year . '-' . str_pad($this->month, 2, '0', STR_PAD_LEFT);
    }

    public function getOverallScoreAttribute()
    {
        $ontimeScore = ($this->ontime_delivery_rate / 100) * 0.40;
        $qcScore = ($this->qc_pass_rate / 100) * 0.30;
        $defectScore = (1 - ($this->defect_rate / 100)) * 0.30;

        return round(($ontimeScore + $qcScore + $defectScore) * 100, 2);
    }

    public function getDeliveryGradeAttribute()
    {
        return $this->getGrade($this->ontime_delivery_rate);
    }

    public function getQualityGradeAttribute()
    {
        return $this->getGrade($this->qc_pass_rate);
    }

    private function getGrade($score)
    {
        if ($score >= 95) return 'A+';
        if ($score >= 90) return 'A';
        if ($score >= 85) return 'A-';
        if ($score >= 80) return 'B+';
        if ($score >= 75) return 'B';
        if ($score >= 70) return 'B-';
        if ($score >= 65) return 'C+';
        if ($score >= 60) return 'C';
        return 'D';
    }
}