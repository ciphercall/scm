<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\QuarantineDashboardReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuarantineDashboardReportController extends Controller
{
    protected QuarantineDashboardReportService $reportService;

    public function __construct(QuarantineDashboardReportService $reportService)
    {
        $this->reportService = $reportService;
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'startDate' => ['nullable', 'date'],
            'endDate'   => ['nullable', 'date', 'after_or_equal:startDate'],

            'pointId'   => ['nullable', 'array'],
            'pointIds' => ['integer'],

            'productIds'   => ['nullable', 'array'],
            'productIds' => ['integer'],

            'categoryIds'   => ['nullable', 'array'],
            'categoryIds' => ['integer'],

            'quarantineStatus'   => ['nullable', 'array'],
            'quarantineStatus.*' => ['string'],
        ]);

        $data = $this->reportService->getReport($validated);

        return response()->json([
            'status'  => true,
            'message' => 'Inventory Quarantine Disposition Report fetched successfully.',
            'data'    => $data,
        ]);
    }
}
