<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FinancialAudit\FinancialAuditReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class FinancialAuditReportController extends Controller
{
    public function __construct(
        private FinancialAuditReportService $reportService
    ) {
    }

    public function show(Request $request, string $tab): JsonResponse
    {
        $validated = $request->validate([
            'companyId' => 'required|integer',
            'vendorId' => 'nullable|integer',
            'productId' => 'nullable|integer',
            'sectorId' => 'nullable|integer',
            'asOfDate' => 'nullable|date',
            'fromDate' => 'nullable|date',
            'toDate' => 'nullable|date|after_or_equal:fromDate',
            'startDate' => 'nullable|date',
            'endDate' => 'nullable|date|after_or_equal:startDate',
            'status' => 'nullable|string|max:64',
            'documentType' => 'nullable|string|max:64',
            'noteType' => ['nullable', Rule::in(['credit', 'debit', 'all'])],
        ]);

        // Normalize alternate date keys used elsewhere in SCM
        if (empty($validated['fromDate']) && ! empty($validated['startDate'])) {
            $validated['fromDate'] = $validated['startDate'];
        }
        if (empty($validated['toDate']) && ! empty($validated['endDate'])) {
            $validated['toDate'] = $validated['endDate'];
        }

        $requiredDates = [
            'workflow_approvals',
            'invoice_payments',
            'purchase_cost',
            'three_way_match',
            'spending_analysis',
        ];

        if (in_array($tab, $requiredDates, true)) {
            $request->validate([
                'fromDate' => 'required_without:startDate|nullable|date',
                'toDate' => 'required_without:endDate|nullable|date',
                'startDate' => 'required_without:fromDate|nullable|date',
                'endDate' => 'required_without:toDate|nullable|date',
            ]);

            if (empty($validated['fromDate']) || empty($validated['toDate'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'fromDate and toDate are required for this report.',
                    'data' => null,
                ], 422);
            }
        }

        try {
            $data = $this->reportService->generate($tab, $validated);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
                'data' => null,
            ], 404);
        }

        return response()->json([
            'success' => true,
            'message' => 'Financial audit report generated',
            'data' => $data,
        ]);
    }
}
