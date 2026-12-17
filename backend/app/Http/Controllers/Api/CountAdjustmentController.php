<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CountAdjustment;
use App\Models\CountAdjustmentItem;
use App\Models\CycleCount;
use App\Models\CycleCountPlan;
use App\Models\Sector;
use App\Services\CountAdjustmentService;
use Illuminate\Http\Request;

class CountAdjustmentController extends Controller
{
    protected $service;

    public function __construct(CountAdjustmentService $service)
    {
        $this->service = $service;
    }

    public function store(Request $request)
    {
        $payload = $this->guardAdjustmentPayload($request, $this->validateAdjustmentPayload($request));
        $adjustment = $this->service->create($payload, auth()->id() ?? 1);

        return response()->json([
            'message' => 'Adjustment created',
            'data' => $adjustment->load(['items.product', 'sector', 'creator', 'approvedBy', 'postedBy']),
        ], 201);
    }

    public function post(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        try {
            $adj = $this->service->post($countAdjustment, auth()->id() ?? 1);

            return response()->json(['message' => 'Adjustment posted to ledger and stock updated', 'data' => $adj]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function submit(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        try {
            $adj = $this->service->submit($countAdjustment);

            return response()->json(['message' => 'Submitted for approval', 'data' => $adj]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function approve(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        try {
            $adj = $this->service->approve($countAdjustment, auth()->id() ?? 1);

            return response()->json(['message' => 'Adjustment approved', 'data' => $adj]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function index(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);

        if ($request->filled('planId')) {
            $this->ensureCompanyMatch(CycleCountPlan::query()->findOrFail((int) $request->input('planId'))->companyId, $companyId);
        }

        $adjs = CountAdjustment::with(['sector', 'items.product', 'creator', 'approvedBy', 'postedBy'])
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->when($request->planId, fn ($query) => $query->where('planId', $request->planId))
            ->when($request->status, fn ($query) => $query->where('status', $request->status))
            ->latest()
            ->paginate($this->resolvePaginationLimit($request, 15, 250));

        return response()->json($adjs);
    }

    public function show(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        return response()->json(['data' => $countAdjustment->load(['items.product', 'sector', 'creator', 'approvedBy', 'postedBy'])]);
    }

    public function createFromPlan(Request $request, CycleCountPlan $cycleCountPlan)
    {
        $this->ensureCompanyMatch($cycleCountPlan->companyId, $this->resolveCompanyId($request));

        try {
            $adjustment = $this->service->createFromPlan($cycleCountPlan);

            return response()->json(['message' => 'Adjustment created from plan', 'data' => $adjustment->load(['items.product', 'sector', 'creator', 'approvedBy', 'postedBy'])], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function addItem(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        $item = $this->service->addItem($countAdjustment, $request->validate([
            'productId' => 'required|exists:products,id',
            'stockId' => 'nullable|exists:stocks,id',
            'cycleCountId' => 'nullable|exists:cycle_counts,id',
            'systemQty' => 'required|numeric',
            'actualQty' => 'required|numeric',
            'unitCost' => 'required|numeric',
            'uom' => 'nullable|string',
            'batchNo' => 'nullable|string',
            'lotNo' => 'nullable|string',
            'reason' => 'nullable|string',
        ]));

        $countAdjustment->calculateTotals();

        return response()->json(['message' => 'Item added', 'data' => $item]);
    }

    public function update(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        $countAdjustment->update($this->guardAdjustmentPayload($request, $this->validateAdjustmentPayload($request, true), $countAdjustment));

        return response()->json(['data' => $countAdjustment->fresh()]);
    }

    public function destroy(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        $countAdjustment->delete();

        return response()->json(['message' => 'Count adjustment deleted']);
    }

    public function removeItem(Request $request, CountAdjustment $countAdjustment, CountAdjustmentItem $item)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        if ($item->adjustmentId !== $countAdjustment->id) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Adjustment item mismatch', 400);
        }

        $item->delete();
        $countAdjustment->calculateTotals();

        return response()->json(['message' => 'Item removed']);
    }

    public function reject(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        $countAdjustment->update(['status' => 'draft']);

        return response()->json(['message' => 'Adjustment returned to draft', 'data' => $countAdjustment]);
    }

    public function cancel(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        $countAdjustment->update(['status' => 'cancelled']);

        return response()->json(['message' => 'Adjustment cancelled', 'data' => $countAdjustment]);
    }

    public function pending(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);

        $adjustments = CountAdjustment::with('sector')
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->where('status', 'pending_approval')
            ->latest()
            ->paginate($this->resolvePaginationLimit($request, 15, 250));

        return response()->json($adjustments);
    }

    public function summary(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);
        $summaryQuery = CountAdjustment::query();
        $summaryQuery->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId));

        return response()->json([
            'data' => [
                'draft' => (clone $summaryQuery)->where('status', 'draft')->count(),
                'pendingApproval' => (clone $summaryQuery)->where('status', 'pending_approval')->count(),
                'approved' => (clone $summaryQuery)->where('status', 'approved')->count(),
                'posted' => (clone $summaryQuery)->where('status', 'posted')->count(),
            ],
        ]);
    }

    public function print(Request $request, CountAdjustment $countAdjustment)
    {
        $this->ensureCompanyMatch($countAdjustment->companyId, $this->resolveCompanyId($request));

        return response()->json(['data' => $countAdjustment->load('items.product', 'sector', 'creator', 'approvedBy', 'postedBy')]);
    }

    private function validateAdjustmentPayload(Request $request, bool $partial = false): array
    {
        $required = $partial ? 'sometimes|required' : 'required';

        return $request->validate([
            'companyId' => $partial ? 'sometimes|required|exists:companies,id' : 'required|exists:companies,id',
            'sectorId' => $partial ? 'sometimes|required|exists:sectors,id' : 'required|exists:sectors,id',
            'cycleCountId' => 'sometimes|nullable|exists:cycle_counts,id',
            'planId' => 'sometimes|nullable|exists:cycle_count_plans,id',
            'adjustmentDate' => $required . '|date',
            'adjustmentType' => $required . '|in:cycle_count,physical_count,correction,write_off,found_stock,system_error',
            'reason' => 'nullable|string',
            'remarks' => 'nullable|string',
        ]);
    }

    private function guardAdjustmentPayload(Request $request, array $payload, ?CountAdjustment $countAdjustment = null): array
    {
        $currentCompanyId = $this->resolveCompanyId($request);
        $effectiveCompanyId = isset($payload['companyId'])
            ? (int) $payload['companyId']
            : ($countAdjustment && is_numeric($countAdjustment->companyId) ? (int) $countAdjustment->companyId : $currentCompanyId);

        $this->ensureCompanyMatch($effectiveCompanyId, $currentCompanyId);

        if ($countAdjustment !== null) {
            $this->ensureCompanyMatch($countAdjustment->companyId, $effectiveCompanyId);
        }

        if (array_key_exists('sectorId', $payload) && $payload['sectorId'] !== null) {
            $this->ensureCompanyMatch(Sector::query()->findOrFail((int) $payload['sectorId'])->companyId, $effectiveCompanyId);
        }

        if (array_key_exists('planId', $payload) && $payload['planId']) {
            $plan = CycleCountPlan::query()->findOrFail((int) $payload['planId']);
            $this->ensureCompanyMatch($plan->companyId, $effectiveCompanyId);

            $expectedSectorId = isset($payload['sectorId'])
                ? (int) $payload['sectorId']
                : (int) ($countAdjustment?->sectorId ?? $plan->sectorId);

            abort_if((int) $plan->sectorId !== $expectedSectorId, 422, 'The selected cycle-count plan does not belong to the adjustment sector.');
        }

        if (array_key_exists('cycleCountId', $payload) && $payload['cycleCountId']) {
            $cycleCount = CycleCount::query()->with('plan')->findOrFail((int) $payload['cycleCountId']);
            $this->ensureCompanyMatch($cycleCount->plan?->companyId, $effectiveCompanyId);

            $expectedPlanId = array_key_exists('planId', $payload)
                ? (int) $payload['planId']
                : (int) ($countAdjustment?->planId ?? $cycleCount->planId);
            $expectedSectorId = isset($payload['sectorId'])
                ? (int) $payload['sectorId']
                : (int) ($countAdjustment?->sectorId ?? $cycleCount->sectorId);

            abort_if($expectedPlanId !== 0 && (int) $cycleCount->planId !== $expectedPlanId, 422, 'The selected cycle count does not belong to the adjustment plan.');
            abort_if((int) $cycleCount->sectorId !== $expectedSectorId, 422, 'The selected cycle count does not belong to the adjustment sector.');
        }

        $payload['companyId'] = $effectiveCompanyId;

        return $payload;
    }

    private function resolveCompanyId(Request $request): ?int
    {
        $requestedCompanyId = $request->filled('companyId') ? (int) $request->input('companyId') : null;
        $userCompanyId = $request->user()?->companyId;

        if (is_numeric($userCompanyId)) {
            return (int) $userCompanyId;
        }

        return $requestedCompanyId;
    }

    private function ensureCompanyMatch(mixed $resourceCompanyId, ?int $companyId): void
    {
        if ($companyId === null) {
            return;
        }

        abort_if(!is_numeric($resourceCompanyId) || (int) $resourceCompanyId !== $companyId, 404);
    }
}