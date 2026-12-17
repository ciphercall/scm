<?php

namespace App\Http\Controllers\Api;

use App\Services\Reports\InventoryReportService;

class InventoryReportController extends TabbedReportController
{
    public function __construct(private InventoryReportService $service)
    {
    }

    protected function reportService(): object
    {
        return $this->service;
    }

    protected function reportLabel(): string
    {
        return 'Inventory report';
    }

    protected function tabsRequiringDates(): array
    {
        return [];
    }
}
