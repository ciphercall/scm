<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

abstract class TabbedReportController extends Controller
{
    abstract protected function reportService(): object;

    abstract protected function reportLabel(): string;

    /** @return list<string> */
    abstract protected function tabsRequiringDates(): array;

    public function show(Request $request, string $tab): JsonResponse
    {
        $validated = $request->validate([
            'companyId' => 'nullable|integer',
            'vendorId' => 'nullable|integer',
            'productId' => 'nullable|integer',
            'sectorId' => 'nullable|integer',
            'categoryId' => 'nullable|integer',
            'unitId' => 'nullable|integer',
            'departmentId' => 'nullable|integer',
            'fromSectorId' => 'nullable|integer',
            'toSectorId' => 'nullable|integer',
            'cycleCountId' => 'nullable|integer',
            'asOfDate' => 'nullable|date',
            'fromDate' => 'nullable|date',
            'toDate' => 'nullable|date|after_or_equal:fromDate',
            'startDate' => 'nullable|date',
            'endDate' => 'nullable|date|after_or_equal:startDate',
            'status' => 'nullable|string|max:64',
            'varianceStatus' => 'nullable|string|max:64',
            'transferStatus' => 'nullable|string|max:64',
            'quarantineStatus' => 'nullable|string|max:64',
            'abcClass' => 'nullable|string|max:16',
            'referenceNo' => 'nullable|string|max:100',
            'issueType' => 'nullable|string|max:64',
            'reason' => 'nullable|string|max:128',
            'ageBucket' => 'nullable|string|max:32',
            'stockStatus' => 'nullable|string|max:64',
            'valuationMethod' => 'nullable|string|max:64',
            'documentType' => 'nullable|string|max:64',
            'noteType' => 'nullable|string|max:32',
            'productionGroup' => 'nullable|string|in:feed,other,all',
            'destinationSectorId' => 'nullable|integer',
            'groupBy' => 'nullable|string|max:64',
            'labourId' => 'nullable|integer',
            'labourSearch' => 'nullable|string|max:128',
            'materialId' => 'nullable|integer',
            'materialSearch' => 'nullable|string|max:128',
            'exceptionType' => 'nullable|string|max:64',
            'revealSecretNames' => 'nullable|boolean',
        ]);

        if (empty($validated['fromDate']) && ! empty($validated['startDate'])) {
            $validated['fromDate'] = $validated['startDate'];
        }
        if (empty($validated['toDate']) && ! empty($validated['endDate'])) {
            $validated['toDate'] = $validated['endDate'];
        }

        if (in_array($tab, $this->tabsRequiringDates(), true)) {
            if (empty($validated['fromDate']) || empty($validated['toDate'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'fromDate and toDate are required for this report.',
                    'data' => null,
                ], 422);
            }
        }

        try {
            $data = $this->reportService()->generate($tab, $validated);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
                'data' => null,
            ], 404);
        }

        return response()->json([
            'success' => true,
            'message' => $this->reportLabel().' generated',
            'data' => $data,
        ]);
    }
}