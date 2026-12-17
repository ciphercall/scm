<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CycleCountPlan;
use App\Services\CycleCountService;
use App\Services\CountAdjustmentService;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Exception;

class CycleCountPlanController extends Controller
{
    use SectorFilter;

    protected $service;
    protected $adjustmentService;

    public function __construct(CycleCountService $service, CountAdjustmentService $adjustmentService)
    {
        $this->service = $service;
        $this->adjustmentService = $adjustmentService;
    }

    public function index(Request $request)
    {
        $query = CycleCountPlan::with([
            'sector',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ])
            ->when($request->companyId, fn ($q) => $q->where('companyId', $request->companyId))
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($request->search, function ($q) use ($request) {
                $search = $request->input('search');

                $q->where(function ($innerQuery) use ($search) {
                    $innerQuery->where('planNo', 'ilike', "%{$search}%")
                        ->orWhere('name', 'ilike', "%{$search}%");
                });
            });

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $this->applyDateRangeFilter($request, $query, 'scheduledDate');

        $plans = $query
            ->latest()
            ->paginate($this->resolvePaginationLimit($request, 100, 500));

        return response()->json([
            'data' => $plans->items(),
            'meta' => $this->paginationMeta($plans),
        ], 200);
    }

    public function store(Request $request)
    {
        try {
            $this->assertManagedSector($request->input('sectorId'));

            $plan = $this->service->createPlan($request->all());
            return response()->json(['message' => 'Plan created', 'data' => $plan], 201);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function generateItems(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $items = $this->service->generateCountItems($cycleCountPlan);
            return response()->json(['message' => 'Count items generated', 'count' => $items->count()], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function start(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $plan = $this->service->startPlan($cycleCountPlan);
            return response()->json(['message' => 'Counting started', 'data' => $plan]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function progress(CycleCountPlan $cycleCountPlan)
    {
        $this->assertManagedSector($cycleCountPlan->sectorId);

        return response()->json([
            'progress' => $cycleCountPlan->calculateProgress(),
            'total' => $cycleCountPlan->totalItems,
            'counted' => $cycleCountPlan->countedItems
        ]);
    }

    public function createAdjustment(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $adj = $this->adjustmentService->createFromPlan($cycleCountPlan);
            return response()->json(['message' => 'Adjustment document created', 'data' => $adj]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function show(CycleCountPlan $cycleCountPlan)
    {
        $this->assertManagedSector($cycleCountPlan->sectorId);

        return response()->json(['data' => $cycleCountPlan->load('counts.product')]);
    }

    public function update(Request $request, CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);
            if ($request->filled('sectorId')) {
                $this->assertManagedSector($request->input('sectorId'));
            }

            $plan = $this->service->updatePlan($cycleCountPlan, $request->all());
            return response()->json(['message' => 'Plan updated', 'data' => $plan]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 403);
        }
    }

    public function destroy(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $this->service->deletePlan($cycleCountPlan);
            return response()->json(['message' => 'Plan deleted']);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 403);
        }
    }

    public function varianceSummary(CycleCountPlan $cycleCountPlan)
    {
        $this->assertManagedSector($cycleCountPlan->sectorId);

        $counts = $cycleCountPlan->counts()->with('product')->where('varianceQty', '!=', 0)->get();

        return response()->json([
            'data' => [
                'items' => $counts,
                'totalItems' => $counts->count(),
                'varianceValue' => $counts->sum('varianceValue'),
            ],
        ]);
    }

    public function print(CycleCountPlan $cycleCountPlan)
    {
        $this->assertManagedSector($cycleCountPlan->sectorId);

        return response()->json(['data' => $cycleCountPlan->load('sector', 'creator', 'counts.product')]);
    }

    public function complete(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $plan = $this->service->completePlan($cycleCountPlan);
            return response()->json(['message' => 'Plan completed', 'data' => $plan]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function approve(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $plan = $this->service->approvePlan($cycleCountPlan, auth()->id() ?? 1);
            return response()->json(['message' => 'Plan approved', 'data' => $plan]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function cancel(CycleCountPlan $cycleCountPlan)
    {
        try {
            $this->assertManagedSector($cycleCountPlan->sectorId);

            $plan = $this->service->cancelPlan($cycleCountPlan);
            return response()->json(['message' => 'Plan cancelled', 'data' => $plan]);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    public function scheduled()
    {
        $query = CycleCountPlan::query()->where('status', 'scheduled');
        $this->applyManagedSectorScope($query);

        return response()->json(['data' => $query->get()]);
    }

    public function inProgress()
    {
        $query = CycleCountPlan::query()->where('status', 'in_progress');
        $this->applyManagedSectorScope($query);

        return response()->json(['data' => $query->get()]);
    }
}