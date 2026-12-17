<?php

namespace App\Services;

use App\Models\Vendor;
use App\Models\VendorKpiMonthly;
use App\Models\VendorLeadTimeHistory;
use Illuminate\Support\Collection;

class VendorRatingService
{
    public function calculateOverallRating(int $vendorId): ?float
    {
        $vendor = Vendor::query()->find($vendorId);

        if (!$vendor) {
            return null;
        }

        return $vendor->getPerformanceScore();
    }

    public function updateDeliveryMetrics(int $vendorId, float $onTimeDeliveryRate): ?VendorKpiMonthly
    {
        $vendor = Vendor::query()->find($vendorId);

        if (!$vendor) {
            return null;
        }

        return VendorKpiMonthly::updateOrCreate(
            [
                'vendor_id' => $vendorId,
                'year' => (int) now()->format('Y'),
                'month' => (int) now()->format('m'),
            ],
            [
                'company_id' => $vendor->company_id,
                'ontime_delivery_rate' => $onTimeDeliveryRate,
            ]
        );
    }

    public function updateQualityMetrics(int $vendorId, float $qualityRating, float $defectRate): ?VendorKpiMonthly
    {
        $vendor = Vendor::query()->find($vendorId);

        if (!$vendor) {
            return null;
        }

        return VendorKpiMonthly::updateOrCreate(
            [
                'vendor_id' => $vendorId,
                'year' => (int) now()->format('Y'),
                'month' => (int) now()->format('m'),
            ],
            [
                'company_id' => $vendor->company_id,
                'qc_pass_rate' => $qualityRating,
                'defect_rate' => $defectRate,
            ]
        );
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function getPerformanceTrend(int $vendorId, int $months): Collection
    {
        $vendor = Vendor::query()->find($vendorId);

        if (!$vendor) {
            return collect();
        }

        return VendorLeadTimeHistory::query()
            ->where('vendorId', $vendorId)
            ->where('orderDate', '>=', now()->subMonths($months))
            ->orderBy('orderDate')
            ->get()
            ->map(function ($history) {
                return [
                    'orderDate' => $history->orderDate,
                    'expectedLeadDays' => $history->expectedLeadDays,
                    'actualLeadDays' => $history->actualLeadDays,
                    'varianceDays' => $history->varianceDays,
                ];
            });
    }
}
