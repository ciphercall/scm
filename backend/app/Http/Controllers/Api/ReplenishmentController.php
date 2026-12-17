<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\RunReplenishmentJob;
use App\Models\ReorderPolicy;
use App\Models\ReplenishmentRecommendation;
use App\Services\ReplenishmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReplenishmentController extends Controller
{
    public function __construct(private ReplenishmentService $replenishmentService)
    {
    }

    public function policies(Request $request): JsonResponse
    {
        $policies = ReorderPolicy::query()
            ->with(['product', 'sector', 'vendor'])
            ->when($request->filled('companyId'), fn ($query) => $query->where('companyId', $request->companyId))
            ->latest()
            ->get();

        return response()->json(['success' => true, 'data' => $policies]);
    }

    public function storePolicy(Request $request): JsonResponse
    {
        $data = $request->validate([
            'companyId' => 'required|exists:companies,id',
            'productId' => 'required|exists:products,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'vendorId' => 'nullable|exists:vendors,id',
            'dailyDemandRate' => 'nullable|numeric|min:0',
            'leadTimeDays' => 'nullable|integer|min:0',
            'safetyStockQty' => 'nullable|numeric|min:0',
            'reorderPointQty' => 'nullable|numeric|min:0',
            'preferredOrderQty' => 'nullable|numeric|min:0',
            'isActive' => 'nullable|boolean',
            'remarks' => 'nullable|string',
        ]);

        $policy = ReorderPolicy::query()->updateOrCreate(
            [
                'companyId' => $data['companyId'],
                'productId' => $data['productId'],
                'sectorId' => $data['sectorId'] ?? null,
            ],
            [
                ...$data,
                'createdBy' => auth()->id(),
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Reorder policy saved successfully.',
            'data' => $policy->load(['product', 'sector', 'vendor']),
        ], 201);
    }

    public function recommendations(Request $request): JsonResponse
    {
        $recommendations = ReplenishmentRecommendation::query()
            ->with(['product', 'sector', 'vendor', 'policy', 'convertedRequest'])
            ->when($request->filled('companyId'), fn ($query) => $query->where('companyId', $request->companyId))
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->status))
            ->latest()
            ->get();

        return response()->json(['success' => true, 'data' => $recommendations]);
    }

    public function run(Request $request): JsonResponse
    {
        $data = $request->validate([
            'companyId' => 'nullable|exists:companies,id',
        ]);

        $companyId = array_key_exists('companyId', $data) && $data['companyId'] !== null
            ? (int) $data['companyId']
            : null;

        RunReplenishmentJob::dispatch($companyId);

        $recommendations = ReplenishmentRecommendation::query()
            ->with(['product', 'sector', 'vendor', 'policy', 'convertedRequest'])
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->where('status', 'open')
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'queued' => true,
            'message' => 'Replenishment run queued successfully. Existing recommendations returned until the worker completes.',
            'data' => $recommendations->values(),
        ], 202);
    }

    public function convertToRequest(Request $request, ReplenishmentRecommendation $replenishmentRecommendation): JsonResponse
    {
        $data = $request->validate([
            'sectorId' => 'nullable|exists:sectors,id',
            'departmentId' => 'nullable|exists:departments,id',
            'projectId' => 'nullable|exists:projects,id',
            'requestType' => 'nullable|in:consumption,production,repair,capex,maintenance,other',
            'priority' => 'nullable|in:low,medium,high,urgent',
            'requiredDate' => 'nullable|date',
            'reason' => 'nullable|string',
            'justification' => 'nullable|string',
        ]);

        $requestModel = $this->replenishmentService->convertRecommendationToRequest($replenishmentRecommendation, auth()->id(), $data);

        return response()->json([
            'success' => true,
            'message' => 'Recommendation converted to product request successfully.',
            'data' => $requestModel,
        ]);
    }
}