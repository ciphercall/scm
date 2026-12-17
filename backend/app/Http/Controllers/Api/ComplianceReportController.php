<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ComplianceReport;
use App\Services\ComplianceReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class ComplianceReportController extends Controller
{
    protected $service;

    public function __construct(ComplianceReportService $service)
    {
        $this->service = $service;
    }

    public function index(Request $request): JsonResponse
    {
        $limit = min((int) $request->input('limit', 50), 500);
        $reports = ComplianceReport::latest()->paginate($limit);
        return response()->json([
            'data' => $reports->items(),
            'meta' => [
                'current_page' => $reports->currentPage(),
                'last_page'    => $reports->lastPage(),
                'per_page'     => $reports->perPage(),
                'total'        => $reports->total(),
            ],
        ]);
    }

    public function show(ComplianceReport $complianceReport): JsonResponse
    {
        return response()->json(['data' => $complianceReport->load(['company', 'sector', 'generator'])]);
    }


    public function generate(Request $request): JsonResponse
    {
        $report = $this->service->generateReport($request->type, $request->all());
        return response()->json(['message' => 'Report generated', 'data' => $report]);
    }

    public function inventoryAccuracy(Request $request): JsonResponse
    {
        $accuracy = $this->service->getInventoryAccuracy(
            (int) $request->sectorId,
            [$request->startDate, $request->endDate]
        );
        return response()->json(['accuracy_rate' => $accuracy]);
    }

    public function cycleCountSummary(Request $request): JsonResponse
    {
        return response()->json($this->service->getCycleCountSummary($request->all()));
    }

    public function varianceAnalysis(Request $request): JsonResponse
    {
        return response()->json($this->service->generateVarianceAnalysis($request->all()));
    }

    public function adjustmentSummary(Request $request): JsonResponse
    {
        return response()->json($this->service->getAdjustmentSummary($request->all()));
    }

    public function auditTrail(Request $request): JsonResponse
    {
        return response()->json($this->service->getAuditTrail($request->all()));
    }

    public function stockAging(Request $request): JsonResponse
    {
        return response()->json($this->service->generateStockAgingReport($request->all()));
    }

    public function slowMoving(Request $request): JsonResponse
    {
        return response()->json($this->service->getSlowMovingReport($request->all()));
    }

    public function deadStock(Request $request): JsonResponse
    {
        return response()->json($this->service->getDeadStockReport($request->all()));
    }

    public function finalize(ComplianceReport $complianceReport): JsonResponse
    {
        $report = $this->service->finalizeReport($complianceReport, auth()->id() ?? 1);
        return response()->json(['message' => 'Report finalized', 'data' => $report]);
    }

    public function destroy(ComplianceReport $complianceReport): JsonResponse
    {
        $complianceReport->delete();

        return response()->json(['message' => 'Report deleted']);
    }

    public function metrics(Request $request): JsonResponse
    {
        // Phase B3 perf cache — metrics are aggregate snapshots safe to cache for 5 minutes.
        $cacheKey = 'scm.compliance.metrics.v1:' . md5(json_encode($request->all() ?: []));
        $payload = Cache::remember($cacheKey, 300, function () use ($request) {
            return $this->service->getDashboardMetrics($request->all());
        });

        return response()->json($payload);
    }

    public function export(ComplianceReport $complianceReport): JsonResponse
    {
        return response()->json([
            'message' => 'Export payload prepared',
            'data' => [
                'reportId' => $complianceReport->id,
                'reportNo' => $complianceReport->reportNo,
                'status' => $complianceReport->status,
                'format' => request('format', 'json'),
                'reportData' => $complianceReport->reportData,
                'summary' => $complianceReport->summary,
            ],
        ]);
    }

    public function print(ComplianceReport $complianceReport): JsonResponse
    {
        return response()->json([
            'message' => 'Printable report payload prepared',
            'data' => [
                'reportId' => $complianceReport->id,
                'reportNo' => $complianceReport->reportNo,
                'title' => $complianceReport->title,
                'reportDate' => $complianceReport->reportDate,
                'summary' => $complianceReport->summary,
                'reportData' => $complianceReport->reportData,
            ],
        ]);
    }
}