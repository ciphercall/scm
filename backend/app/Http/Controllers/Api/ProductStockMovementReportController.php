<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ProductStockMovementReportService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class ProductStockMovementReportController extends Controller
{
    public function __construct(
        private ProductStockMovementReportService $reportService
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date|after_or_equal:from',
            'companyId' => 'nullable|integer',
            'sectorId' => 'nullable|integer',
            'search' => 'nullable|string|max:150',
        ]);

        $data = $this->reportService->generate($validated);

        return response()->json([
            'success' => true,
            'message' => 'Product stock movement report generated',
            'data' => $data,
        ]);
    }
}
