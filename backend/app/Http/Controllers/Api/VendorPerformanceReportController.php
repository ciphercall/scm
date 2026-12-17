<?php

namespace App\Http\Controllers\Api;

use App\Services\Reports\VendorPerformanceReportService;

class VendorPerformanceReportController extends TabbedReportController
{
    public function __construct(private VendorPerformanceReportService $service)
    {
    }

    protected function reportService(): object
    {
        return $this->service;
    }

    protected function reportLabel(): string
    {
        return 'Vendor performance report';
    }

    protected function tabsRequiringDates(): array
    {
        return ['monthly_kpi', 'delivery_performance', 'response_analysis', 'rfq_summary'];
    }
}
