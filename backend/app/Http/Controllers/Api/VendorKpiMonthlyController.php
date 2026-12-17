<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\VendorKpiMonthlyResource;
use App\Models\VendorKpiMonthly;
use App\Services\VendorKpiService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class VendorKpiMonthlyController extends Controller
{
    protected $vendorKpiService;

    public function __construct(VendorKpiService $vendorKpiService)
    {
        $this->vendorKpiService = $vendorKpiService;
    }

    public function index(Request $request)
    {
        $companyId = $request->company_id ?? null;
        $vendorId = $request->vendor_id ?? null;
        $year = $request->year ?? null;
        $month = $request->month ?? null;

        $query = VendorKpiMonthly::query();

        // Filter by company_id
        if ($companyId) {
            $query->where('company_id', $companyId);
        }

        // Filter by vendor_id
        if ($vendorId) {
            $query->where('vendor_id', $vendorId);
        }

        // Filter by year
        if ($year) {
            $query->where('year', $year);
        }

        // Filter by month
        if ($month) {
            $query->where('month', $month);
        }

        $query->with(['vendor', 'company']);

        $kpis = $query->latest()->get();

        if ($kpis->isEmpty()) {
            return response()->json(['message' => 'No KPI data found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorKpiMonthlyResource::collection($kpis)
        ], 200);
    }

   public function show($id): JsonResponse
    {
        $kpi = $this->vendorKpiService->getKpiById($id);

        if (!$kpi) {
            return response()->json(['message' => 'KPI record not found'], 404);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => new VendorKpiMonthlyResource($kpi)
        ], 200);
    }

    public function getByVendor($vendorId)
    {
        $kpis = VendorKpiMonthly::where('vendor_id', $vendorId)
            ->orderBy('year', 'desc')
            ->orderBy('month', 'desc')
            ->get();

        if ($kpis->isEmpty()) {
            return response()->json(['message' => 'No KPI data found for this vendor', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorKpiMonthlyResource::collection($kpis)
        ], 200);
    }

    public function getByPeriod($year, $month)
    {
        $kpis = VendorKpiMonthly::where('year', $year)
            ->where('month', $month)
            ->with(['vendor', 'company'])
            ->get();

        if ($kpis->isEmpty()) {
            return response()->json(['message' => 'No KPI data found for this period', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorKpiMonthlyResource::collection($kpis)
        ], 200);
    }

    public function calculateKpi($vendorId, $year, $month): JsonResponse
    {
        try {
            // Service handles database calculation (updateOrCreate logic)
            $kpi = $this->vendorKpiService->calculateMonthlyKpi($vendorId, $year, $month);

            if (!$kpi) {
                return response()->json([
                    'message' => 'Unable to calculate KPI. Check if vendor and data exist.'
                ], 404);
            }

            return response()->json([
                'message' => 'KPI calculated successfully',
                'data' => new VendorKpiMonthlyResource($kpi)
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }
     public function getTopPerformers(Request $request, $metric): JsonResponse
    {
        $params = [
            'limit' => $request->limit ?? 10,
            'company_id' => $request->company_id,
            'year' => $request->year ?? date('Y'),
            'month' => $request->month ?? date('m')
        ];

        try {
            $topPerformers = $this->vendorKpiService->getTopPerformersByMetric($metric, $params);

            return response()->json([
                'message' => 'Success!',
                'metric' => $metric,
                'data' => VendorKpiMonthlyResource::collection($topPerformers)
            ], 200);
        } catch (\InvalidArgumentException $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
        }
    }
   public function getVendorTrend($vendorId): JsonResponse
    {
        $months = request()->months ?? 12;
        $trend = $this->vendorKpiService->getPerformanceTrend($vendorId, $months);

        if ($trend->isEmpty()) {
            return response()->json(['message' => 'No trend data found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'vendor_id' => $vendorId,
            'months' => $months,
            'data' => VendorKpiMonthlyResource::collection($trend)
        ], 200);
    }
}

