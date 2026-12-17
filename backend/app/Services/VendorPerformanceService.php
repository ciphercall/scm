<?php

namespace App\Services;

use App\Models\VendorKpiMonthly;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class VendorPerformanceService
{
   public function generatePerformanceReport($vendorId, $period)
    {
       
        $kpis = VendorKpiMonthly::where('vendor_id', $vendorId)
            ->where('year', Carbon::parse($period)->year)
            ->where('month', Carbon::parse($period)->month)
            ->first();

        if (!$kpis) {
            return null;
        }

        // Calculate performance score based on weighted KPIs
        $performanceScore = ($kpis->po_count * 0.4) + ($kpis->grn_count * 0.3) + ($kpis->total_spend * 0.3);

        return [
            'vendor_id' => $vendorId,
            'period' => $period,
            'performance_score' => round($performanceScore, 2),
            'details' => $kpis
        ];
    }

    public function compareVendors($vendorIds, $metrics){

    $data = VendorKpiMonthly::whereIn('vendor_id', $vendorIds)
            ->whereIn('year', [Carbon::now()->year, Carbon::now()->subYear()->year])
            ->whereIn('month', [Carbon::now()->month, Carbon::now()->subMonth()->month])
            ->get();

        // Process data to compare based on selected metrics
        $comparison = [];
        foreach ($vendorIds as $vendorId) {
            $vendorData = $data->where('vendor_id', $vendorId)->first();
            if ($vendorData) {
                $comparison[] = [
                    'vendor_id' => $vendorId,
                    'performance_score' => ($vendorData->po_count * 0.4) + ($vendorData->grn_count * 0.3) + ($vendorData->total_spend * 0.3),
                    'details' => $vendorData
                ];
            }
        }

        return collect($comparison)->sortByDesc('performance_score')->values();

    }

    public function getRiskAssessment($vendorId)
    {
        $kpis = VendorKpiMonthly::where('vendor_id', $vendorId)
            ->orderByDesc('year')
            ->orderByDesc('month')
            ->first();

        if (!$kpis) {
            return null;
        }

        $riskLevel = 'Low';
        if ($kpis->defect_rate > 5 || $kpis->ontime_delivery_rate < 90) {
            $riskLevel = 'High';
        } elseif ($kpis->defect_rate > 2 || $kpis->ontime_delivery_rate < 95) {
            $riskLevel = 'Medium';
        }

        return [
            'vendor_id' => $vendorId,
            'risk_level' => $riskLevel,
            'details' => $kpis
        ];
    }

    public function getRecommendations($vendorId){

    $kpis = VendorKpiMonthly::where('vendor_id', $vendorId)
            ->orderByDesc('year')
            ->orderByDesc('month')
            ->first();

        if (!$kpis) {
            return null;
        }

        $recommendations = [];
        if ($kpis->defect_rate > 5) {
            $recommendations[] = 'Implement stricter quality control measures.';
        }
        if ($kpis->ontime_delivery_rate < 90) {
            $recommendations[] = 'Review and optimize delivery processes.';
        }
        if ($kpis->avg_lead_days > 7) {
            $recommendations[] = 'Negotiate better lead times with the vendor.';
        }

        return [
            'vendor_id' => $vendorId,
            'recommendations' => $recommendations,
            'details' => $kpis
        ];
    }
}