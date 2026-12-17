<?php

namespace App\Http\Controllers\Api;

use App\Services\Reports\ProductionReportService;

class ProductionReportController extends TabbedReportController
{
    public function __construct(private ProductionReportService $service)
    {
    }

    protected function reportService(): object
    {
        return $this->service;
    }

    protected function reportLabel(): string
    {
        return 'Production report';
    }

    /**
     * Every production report is bounded by a date range so a client never
     * pulls the whole history by accident.
     */
    protected function tabsRequiringDates(): array
    {
        return [
            'register',
            'work_orders',
            'material_consumption',
            'material_batches',
            'extra_material',
            'labour_cost',
            'cost_analysis',
            'yield_loss',
            'exceptions',
        ];
    }
}
