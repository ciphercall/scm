<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\PurchaseOrder;
use App\Models\Vendor;
use App\Models\VendorKpiMonthly;
use Carbon\Carbon;

class VendorKpiService
{
    /**
     * Calculate all KPIs for a specific vendor and time period.
     */
    public function calculateMonthlyKpi($vendorId, $year, $month)
    {
        $vendor = Vendor::query()->find($vendorId);

        if (!$vendor) {
            return null;
        }

        $year = (int) $year;
        $month = (int) $month;

        $poData = PurchaseOrder::query()
            ->where('vendorId', $vendorId)
            ->whereYear('poDate', $year)
            ->whereMonth('poDate', $month)
            ->selectRaw('count(id) as po_count, coalesce(sum("grandTotal"), 0) as total_spend')
            ->first();

        $grnCount = GoodsReceiveNote::query()
            ->where('vendorId', $vendorId)
            ->whereYear('grnDate', $year)
            ->whereMonth('grnDate', $month)
            ->count();

        return VendorKpiMonthly::updateOrCreate(
            [
                'company_id' => $vendor->company_id,
                'vendor_id'  => $vendorId,
                'year'       => $year,
                'month'      => $month
            ],
            [
                'po_count'    => $poData->po_count ?? 0,
                'grn_count'   => $grnCount,
                'total_spend' => $poData->total_spend ?? 0,
            ]
        );
    }

    public function getKpiById(int $id): ?VendorKpiMonthly
    {
        return VendorKpiMonthly::query()
            ->with(['vendor', 'company'])
            ->find($id);
    }

    
    public function updateOntimeDeliveryRate($companyId, $vendorId, $year, $month)
    {
        // Logic: (On-time GRNs / Total GRNs) * 100
        // Calculate avg_lead_days: (Actual Delivery Date - PO Date)
        
        // This is a placeholder for your specific delivery logic
        $onTimeRate = 95.50; // Calculated value
        $avgLead = 4.2;      // Calculated value

        return VendorKpiMonthly::where([
            
            'vendor_id'  => $vendorId,
            'year'       => $year,
            'month'      => $month
        ])->update([
            'ontime_delivery_rate' => $onTimeRate,
            'avg_lead_days'        => $avgLead
        ]);
    }

    /**
     * Update QC and Defect metrics.
     */
    public function updateQualityMetrics($companyId, $vendorId, $year, $month)
    {
        // Logic: (Passed QC / Total Inspected) * 100 for QC Pass Rate
        // Logic: (Defective Units / Total Units) * 100 for Defect Rate
        $qcPassRate = 98.00;
        $defectRate = 2.00;

        return VendorKpiMonthly::where([
            
            'vendor_id'  => $vendorId,
            'year'       => $year,
            'month'      => $month
        ])->update([
            'qc_pass_rate' => $qcPassRate,
            'defect_rate'  => $defectRate
        ]);
    }

    
    public function getPerformanceTrend($vendorId, $months = 6)
    {
        return VendorKpiMonthly::where('vendor_id', $vendorId)
            ->orderBy('year', 'desc')
            ->orderBy('month', 'desc')
            ->limit($months)
            ->get()
            ->reverse(); 
    }

   
    public function getTopPerformers($metric, $limit = 10)
    {
        $allowedMetrics = ['total_spend', 'ontime_delivery_rate', 'qc_pass_rate'];
        
        if (!in_array($metric, $allowedMetrics)) {
            $metric = 'total_spend';
        }

        return VendorKpiMonthly::with('vendor')
            ->orderBy($metric, 'desc')
            ->limit($limit)
            ->get();
    }

    public function getTopPerformersByMetric(string $metric, array $params)
    {
        $allowedMetrics = ['total_spend', 'ontime_delivery_rate', 'qc_pass_rate', 'defect_rate', 'avg_lead_days'];

        if (!in_array($metric, $allowedMetrics, true)) {
            throw new \InvalidArgumentException('Unsupported KPI metric.');
        }

        $query = VendorKpiMonthly::query()
            ->with(['vendor', 'company'])
            ->when(isset($params['company_id']) && $params['company_id'] !== null, fn ($builder) => $builder->where('company_id', $params['company_id']))
            ->when(isset($params['year']) && $params['year'] !== null, fn ($builder) => $builder->where('year', $params['year']))
            ->when(isset($params['month']) && $params['month'] !== null, fn ($builder) => $builder->where('month', $params['month']));

        if ($metric === 'defect_rate' || $metric === 'avg_lead_days') {
            $query->orderBy($metric);
        } else {
            $query->orderByDesc($metric);
        }

        return $query->limit((int) ($params['limit'] ?? 10))->get();
    }

    
    public function getVendorScorecard($vendorId)
    {
        $latest = VendorKpiMonthly::where('vendor_id', $vendorId)
            ->orderBy('year', 'desc')
            ->orderBy('month', 'desc')
            ->first();

        $averages = VendorKpiMonthly::where('vendor_id', $vendorId)
            ->selectRaw('AVG(ontime_delivery_rate) as avg_delivery, AVG(qc_pass_rate) as avg_qc')
            ->first();

        return [
            'current_month' => $latest,
            'lifetime_averages' => $averages,
            'status' => ($latest?->ontime_delivery_rate > 90) ? 'Preferred' : 'Standard'
        ];
    }
}