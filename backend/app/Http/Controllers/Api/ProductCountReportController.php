<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ProductCountReportService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class ProductCountReportController extends Controller
{
    public function __construct(
        private ProductCountReportService $reportService
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'groupBy' => 'nullable|in:category,brand,uomGroup,sector',
            'companyId' => 'nullable|integer',
            'sectorId' => 'nullable|integer',
            'categoryId' => 'nullable|integer',
            'brandId' => 'nullable|integer',
            'uomGroupId' => 'nullable|integer',
            'status' => 'nullable|in:available,quarantine,in_repair,warranty_hold,expiring,expired',
            'from' => 'nullable|date',
            'to' => 'nullable|date|after_or_equal:from',
            'search' => 'nullable|string|max:150',
        ]);

        $data = $this->reportService->generate($validated);

        return response()->json([
            'success' => true,
            'message' => 'Product count report generated',
            'data' => $data,
        ]);
    }
}