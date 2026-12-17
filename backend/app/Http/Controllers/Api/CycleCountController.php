<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CycleCount;
use App\Models\CycleCountPlan;
use App\Services\CycleCountService;
use App\Traits\SectorFilter;
use Exception;
use Illuminate\Http\Request;

class CycleCountController extends Controller
{
    use SectorFilter;

    protected $service;

    public function __construct(CycleCountService $service)
    {
        $this->service = $service;
    }

    public function index(Request $request)
    {
        $limit = min((int) $request->input('limit', 50), 500);
        $query = CycleCount::with(['product', 'plan'])
            ->when($request->planId, fn($q) => $q->where('planId', $request->planId))
            ->when($request->status, fn($q) => $q->where('status', $request->status));

        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);
        if ($effective !== null) {
            if (count($effective) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->where(function ($inner) use ($effective) {
                    $inner->whereIn('sectorId', $effective)
                        ->orWhereHas('plan', fn ($planQuery) => $planQuery->whereIn('sectorId', $effective));
                });
            }
        }

        $counts = $query
            ->latest()
            ->paginate($limit);

        return response()->json([
            'data' => $counts->items(),
            'meta' => [
                'current_page' => $counts->currentPage(),
                'last_page'    => $counts->lastPage(),
                'per_page'     => $counts->perPage(),
                'total'        => $counts->total(),
            ],
        ]);
    }

    public function show(CycleCount $cycleCount)
    {
        $this->assertCycleCountSectorAccess($cycleCount);

        return response()->json(['data' => $cycleCount->load(['product', 'plan', 'stock'])]);
    }

    public function recordCount(Request $request, CycleCount $cycleCount)
    {
        $this->assertCycleCountSectorAccess($cycleCount);

        $request->validate([
            'qty' => 'required|numeric',
            'uomId' => 'nullable|integer|exists:units,id',
        ]);
        try {
            $count = $this->service->recordCount(
                $cycleCount,
                (float) $request->qty,
                auth()->id() ?? 1,
                $request->filled('uomId') ? (int) $request->uomId : null
            );
            return response()->json(['message' => 'Count recorded', 'data' => $count]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function recordRecount(Request $request, CycleCount $cycleCount)
    {
        $this->assertCycleCountSectorAccess($cycleCount);

        $request->validate([
            'qty' => 'required|numeric',
            'uomId' => 'nullable|integer|exists:units,id',
        ]);
        try {
            $count = $this->service->recordRecount(
                $cycleCount,
                (float) $request->qty,
                auth()->id() ?? 1,
                $request->filled('uomId') ? (int) $request->uomId : null
            );
            return response()->json(['message' => 'Recount recorded', 'data' => $count]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function approveVariance(CycleCount $cycleCount)
    {
        try {
            $this->assertCycleCountSectorAccess($cycleCount);

            $count = $this->service->approveVariance($cycleCount);
            return response()->json(['message' => 'Variance approved', 'data' => $count]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function skip(Request $request, CycleCount $cycleCount)
    {
        try {
            $this->assertCycleCountSectorAccess($cycleCount);

            $count = $this->service->skipCount($cycleCount, $request->reason ?? 'Skipped by user');
            return response()->json(['message' => 'Item skipped', 'data' => $count]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function byPlan(CycleCountPlan $plan)
    {
        $this->assertManagedSector($plan->sectorId);

        return response()->json(['data' => $plan->counts()->with('product')->get()]);
    }

    public function pending(Request $request)
    {
        $query = CycleCount::query()->where('status', 'pending');
        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effective, 'sectorId');

        return response()->json(['data' => $query->get()]);
    }

    public function myAssigned()
    {
        $userId = auth()->id();

        $query = CycleCount::whereHas('plan', fn($q) => $q->where('assignedTo', $userId))
            ->with(['product', 'plan']);
        $this->applyManagedSectorScope($query, 'sectorId');

        $counts = $query->latest()->get();

        return response()->json(['data' => $counts]);
    }

    private function assertCycleCountSectorAccess(CycleCount $cycleCount): void
    {
        $cycleCount->loadMissing('plan');
        $this->assertDocumentTouchesManagedSectors([
            $cycleCount->sectorId,
            $cycleCount->plan?->sectorId,
        ]);
    }
}