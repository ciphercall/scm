<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Reports\QcFailureAnalysisView;
use App\Models\Reports\QcQualityAssuranceView;
use App\Models\Reports\QcQualityPerformanceView;
use App\Models\Reports\QcReceiptAccuracyView;
use Illuminate\Http\Request;

class QcReceivingReportController extends Controller
{
    // GET /api/v2/qc-receiving-reports/quality-assurance
    public function qualityAssurance(Request $request)
    {
        $query = QcQualityAssuranceView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
            ->when($request->filled('sector'), fn ($q) => $q->where('sectorId', $request->sector))
            ->when($request->filled('product'), fn ($q) => $q->where('productId', $request->product))
            ->when($request->filled('inspector'), fn ($q) => $q->where('inspectorId', $request->inspector))
            ->when($request->filled('inspection_status'), function ($q) use ($request) {
                $status = $request->inspection_status;
                $q->where(function ($inner) use ($status) {
                    $inner->where('result', $status)
                        ->orWhere('inspectionStatus', $status)
                        ->orWhere('finalDecision', 'ilike', $status);
                });
            })
            ->when($request->filled('from_date'), fn ($q) => $q->whereDate('created_at', '>=', $request->from_date))
            ->when($request->filled('to_date'), fn ($q) => $q->whereDate('created_at', '<=', $request->to_date));

        $rows = $query->orderByDesc('created_at')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // GET /api/v2/qc-receiving-reports/failure-analysis
    public function failureAnalysis(Request $request)
    {
        $query = QcFailureAnalysisView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
            ->when($request->filled('product'), fn ($q) => $q->where('productId', $request->product))
            ->when($request->filled('failure_reason'), fn ($q) => $q->where('defectCategory', 'ilike', "%{$request->failure_reason}%"))
            ->when($request->filled('production_line'), fn ($q) => $q->where('sectorId', $request->production_line))
            ->when($request->filled('from_date'), fn ($q) => $q->whereDate('created_at', '>=', $request->from_date))
            ->when($request->filled('to_date'), fn ($q) => $q->whereDate('created_at', '<=', $request->to_date));

        $rows = $query->orderByDesc('created_at')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // GET /api/v2/qc-receiving-reports/quality-performance
    public function qualityPerformance(Request $request)
    {
        $query = QcQualityPerformanceView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
            ->when($request->filled('vendor'), fn ($q) => $q->where('vendorId', $request->vendor))
            ->when($request->filled('sector'), fn ($q) => $q->where('sectorId', $request->sector));

        $rows = $query->orderByDesc('lotsAudited')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // GET /api/v2/qc-receiving-reports/receipt-accuracy
    public function receiptAccuracy(Request $request)
    {
        $query = QcReceiptAccuracyView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
            ->when($request->filled('po_number'), fn ($q) => $q->where('poRef', 'ilike', "%{$request->po_number}%"))
            ->when($request->filled('vendor'), fn ($q) => $q->where('vendorId', $request->vendor))
            ->when($request->filled('discrepancy_type'), function ($q) use ($request) {
                $type = strtolower((string) $request->discrepancy_type);
                if (in_array($type, ['shortage', 'overage', 'matched'], true)) {
                    $q->where('status', ucfirst($type));
                }
            })
            ->when($request->filled('from_date'), fn ($q) => $q->whereDate('grnDate', '>=', $request->from_date))
            ->when($request->filled('to_date'), fn ($q) => $q->whereDate('grnDate', '<=', $request->to_date));

        $rows = $query->orderByDesc('grnDate')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }
}
