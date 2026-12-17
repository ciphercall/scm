<?php

namespace App\Http\Controllers\Api;

use App\Jobs\GenerateStockAlertsJob;
use App\Http\Controllers\Controller;
use App\Http\Resources\StockAlertResource;
use App\Models\StockAlert;
use App\Services\StockAlertService;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class StockAlertController extends Controller
{
    use SectorFilter;
    private const ALERT_COLUMNS = [
        'id', 'productId', 'sectorId', 'companyId', 'alertType', 'currentQty', 'thresholdQty',
        'reorderQty', 'expiryDate', 'daysToExpiry', 'message', 'severity', 'status',
        'acknowledgedBy', 'acknowledgedAt', 'resolvedBy', 'resolvedAt', 'createdBy',
        'isSnoozed', 'snoozedUntil', 'snoozeReason', 'lastSnoozedBy', 'created_at', 'updated_at',
    ];

    protected $alertService;

    public function __construct(StockAlertService $alertService)
    {
        $this->alertService = $alertService;
    }

    /**
     * Get alerts with filters
     */
    public function index(Request $request): JsonResponse
    {
        $this->alertService->restoreExpiredSnoozes();
        $companyId = $this->resolveCompanyId($request);

        $query = StockAlert::query()
            ->select(self::ALERT_COLUMNS)
            ->with($this->compactAlertRelations());
        $query->when($companyId !== null, fn ($alertQuery) => $alertQuery->where('companyId', $companyId));

        if ($request->filled('alertType')) {
            $query->where('alertType', $request->alertType);
        }

        if ($request->filled('severity')) {
            $query->where('severity', $request->severity);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        } else {
            // Default to active alerts
            $query->where('status', 'active');
            if (!$request->boolean('include_snoozed')) {
                $query->where('isSnoozed', false);
            }
        }

        $this->applyProductHierarchyFilter($request, $query, 'product');

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $this->applySearchFilter($request, $query);

        $this->applyDateRangeFilter($request, $query, 'created_at');

        $perPage = $this->resolvePaginationLimit($request, 100, 100);
        $alerts = $query->latest()->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => StockAlertResource::collection($alerts),
            'meta' => $this->paginationMeta($alerts),
        ]);
    }

    /**
     * Get alert summary
     */
    public function summary(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);

        $summary = $this->alertService->getAlertSummary($companyId, $effective);

        return response()->json([
            'success' => true,
            'data' => $summary,
        ]);
    }

    /**
     * Get single alert
     */
    public function show(Request $request, StockAlert $stockAlert): JsonResponse
    {
        $this->ensureCompanyMatch($stockAlert->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stockAlert->sectorId);

        $stockAlert->load([
            'product:id,productName,productId',
            'sector:id,name',
            'acknowledgedBy:id,name',
            'resolvedBy:id,name',
            'lastSnoozedByUser:id,name',
            'snoozes' => fn ($query) => $query->with(['snoozedByUser:id,name', 'endedByUser:id,name'])->latest(),
        ]);

        return response()->json([
            'success' => true,
            'data' => new StockAlertResource($stockAlert),
        ]);
    }

    /**
     * Generate alerts
     */
    // public function generate(Request $request): JsonResponse
    // {
    //     try {
    //         $companyId = auth()->user()->companyId;
    //         $generated = $this->alertService->generateAlerts($companyId);

    //         return response()->json([
    //             'success' => true,
    //             'message' => 'Alerts generated successfully',
    //             'data' => $generated,
    //         ]);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'success' => false,
    //             'message' => $e->getMessage(),
    //         ], 400);
    //     }
    // }

    public function generate(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'companyId' => 'nullable|exists:companies,id',
            ]);

            $user = auth()->user();

            if (!$user) {
                return response()->json([
                    'success' => false,
                    'message' => 'Unauthorized.',
                ], 403);
            }

            $requestedCompanyId = $request->filled('companyId')
                ? (int) $request->input('companyId')
                : null;

            $isSuperAdmin = (bool) ($user->isSuperAdmin ?? false);

            $companyId = $isSuperAdmin
                ? $requestedCompanyId
                : ($requestedCompanyId ?? $user->companyId);

            if (!$isSuperAdmin && !$companyId) {
                return response()->json([
                    'success' => false,
                    'message' => 'No company context was supplied.',
                ], 403);
            }

            GenerateStockAlertsJob::dispatch($companyId ? (int) $companyId : null);

            return response()->json([
                'success' => true,
                'queued' => true,
                'message' => 'Stock alert generation queued successfully. Current alert summary returned until the worker completes.',
                'data' => $this->alertService->getAlertSummary(
                    $companyId ? (int) $companyId : null,
                    $this->resolveEffectiveSectorIdsFromRequest($request)
                ),
            ], 202);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Acknowledge alert
     */
    public function acknowledge(StockAlert $stockAlert): JsonResponse
    {
        $this->ensureCompanyMatch($stockAlert->companyId, $this->resolveCompanyId(request()));
        $this->assertManagedSector($stockAlert->sectorId);

        try {
            $stockAlert->acknowledge(auth()->id());

            return response()->json([
                'success' => true,
                'message' => 'Alert acknowledged successfully',
                'data' => new StockAlertResource($stockAlert->fresh($this->compactAlertRelations())),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Resolve alert
     */
    public function resolve(StockAlert $stockAlert): JsonResponse
    {
        $this->ensureCompanyMatch($stockAlert->companyId, $this->resolveCompanyId(request()));
        $this->assertManagedSector($stockAlert->sectorId);

        try {
            $stockAlert->resolve(auth()->id());

            return response()->json([
                'success' => true,
                'message' => 'Alert resolved successfully',
                'data' => new StockAlertResource($stockAlert->fresh($this->compactAlertRelations())),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Ignore alert
     */
    public function ignore(StockAlert $stockAlert): JsonResponse
    {
        $this->ensureCompanyMatch($stockAlert->companyId, $this->resolveCompanyId(request()));
        $this->assertManagedSector($stockAlert->sectorId);

        try {
            $stockAlert->ignore(auth()->id());

            return response()->json([
                'success' => true,
                'message' => 'Alert ignored successfully',
                'data' => new StockAlertResource($stockAlert->fresh($this->compactAlertRelations())),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Get or update alert settings
     */
    public function settings(Request $request): JsonResponse
    {
        // This would typically load/save company-specific alert settings
        // For now, returning default settings
        
        if ($request->isMethod('post')) {
            // Save settings logic here
            return response()->json([
                'success' => true,
                'message' => 'Settings updated successfully',
            ]);
        }

        // Get settings
        $settings = [
            'lowStockEnabled' => true,
            'lowStockThresholdType' => 'reorder_point', // or 'percentage'
            'expiringDaysWarning' => 30,
            'slowMovingDays' => 90,
            'deadStockDays' => 180,
            'enableEmailNotifications' => true,
            'criticalAlertEmail' => true,
            'dailyAlertDigest' => true,
        ];

        return response()->json([
            'success' => true,
            'data' => $settings,
        ]);
    }

    public function snooze(Request $request, StockAlert $stockAlert): JsonResponse
    {
        $this->ensureCompanyMatch($stockAlert->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stockAlert->sectorId);

        $data = $request->validate([
            'reason' => 'required|string',
            'startDate' => 'nullable|date',
            'reviewDate' => 'nullable|date|after_or_equal:startDate',
            'endDate' => 'nullable|date|after_or_equal:startDate',
        ]);

        $alert = $this->alertService->snoozeAlert($stockAlert, $data, auth()->id());

        return response()->json([
            'success' => true,
            'message' => 'Alert snoozed successfully',
            'data' => new StockAlertResource($alert->loadMissing($this->detailAlertRelations())),
        ]);
    }

    public function reEnable(StockAlert $stockAlert): JsonResponse
    {
        $this->ensureCompanyMatch($stockAlert->companyId, $this->resolveCompanyId(request()));
        $this->assertManagedSector($stockAlert->sectorId);

        $alert = $this->alertService->reEnableAlert($stockAlert, auth()->id());

        return response()->json([
            'success' => true,
            'message' => 'Alert re-enabled successfully',
            'data' => new StockAlertResource($alert->loadMissing($this->detailAlertRelations())),
        ]);
    }

    public function snoozed(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $this->alertService->restoreExpiredSnoozes();

        $query = StockAlert::query()
            ->select(self::ALERT_COLUMNS)
            ->with($this->compactAlertRelations(includeSnoozeActor: true))
            ->where('isSnoozed', true)
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->latest();

        if ($request->filled('alertType')) {
            $query->where('alertType', $request->alertType);
        }

        if ($request->filled('severity')) {
            $query->where('severity', $request->severity);
        }

        $this->applyProductHierarchyFilter($request, $query, 'product');

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $this->applySearchFilter($request, $query);

        $this->applyDateRangeFilter($request, $query, 'created_at');

        $alerts = $query->paginate($this->resolvePaginationLimit($request, 100, 100));

        return response()->json([
            'success' => true,
            'data' => StockAlertResource::collection($alerts),
            'meta' => $this->paginationMeta($alerts),
        ]);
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

    private function compactAlertRelations(bool $includeSnoozeActor = false): array
    {
        $relations = [
            'product:id,productName,productId',
            'sector:id,name',
        ];

        if ($includeSnoozeActor) {
            $relations[] = 'lastSnoozedByUser:id,name';
        }

        return $relations;
    }

    private function detailAlertRelations(): array
    {
        return [
            'product:id,productName,productId',
            'sector:id,name',
            'acknowledgedBy:id,name',
            'resolvedBy:id,name',
            'lastSnoozedByUser:id,name',
            'snoozes' => fn ($query) => $query->with(['snoozedByUser:id,name', 'endedByUser:id,name'])->latest(),
        ];
    }

    private function applySearchFilter(Request $request, $query): void
    {
        if (!$request->filled('search')) {
            return;
        }

        $search = trim((string) $request->input('search'));
        $numericId = null;

        if (preg_match('/^(?:SAL-)?0*(\d+)$/i', $search, $matches) === 1) {
            $numericId = (int) $matches[1];
        }

        $query->where(function ($searchQuery) use ($search, $numericId) {
            $searchQuery->where('message', 'ilike', "%{$search}%")
                ->orWhere('alertType', 'ilike', "%{$search}%")
                ->orWhere('severity', 'ilike', "%{$search}%")
                ->orWhere('status', 'ilike', "%{$search}%")
                ->orWhereHas('product', function ($productQuery) use ($search) {
                    $productQuery->where('productName', 'ilike', "%{$search}%")
                        ->orWhere('productId', 'ilike', "%{$search}%");
                })
                ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"));

            if ($numericId !== null) {
                $searchQuery->orWhere('id', $numericId);
            }
        });
    }
}   