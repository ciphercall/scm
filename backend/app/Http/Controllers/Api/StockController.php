<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdjustStockRequest;
use App\Http\Requests\ReserveStockRequest;
use App\Http\Requests\TransferStockRequest;
use App\Http\Resources\StockReservationResource;
use App\Http\Resources\StockResource;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockReservation;
use App\Services\StockAlertService;
use App\Services\StockService;
use App\Services\CustodyService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class StockController extends Controller
{
    use SectorFilter;
    private const RESERVATION_COLUMNS = [
        'id', 'stockId', 'productId', 'sectorId', 'documentType', 'documentId', 'documentNo',
        'reservedQty', 'issuedQty', 'pendingQty', 'status', 'requiredDate', 'remarks',  'additionalOverheadCost',
        'createdBy', 'expiresAt', 'created_at', 'updated_at', 'deleted_at',
    ];

    protected $stockService;

    protected $alertService;

    public function __construct(
        StockService $stockService,
        StockAlertService $alertService
    ) {
        $this->stockService = $stockService;
        $this->alertService = $alertService;
    }

    /**
     * Get all stocks with filters
     */
    public function index(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $query = Stock::with(['product', 'sector']);
        $query->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId));

        // Apply filters

        if ($request->has('productId')) {
            $query->where('productId', $request->productId);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        if ($request->has('batchNo')) {
            $query->where('batchNo', $request->batchNo);
        }

        if ($request->filled('stockPool') && $request->input('stockPool') !== 'all') {
            $query->where('stockPool', $request->input('stockPool'));
        }

        if ($request->filled('stockCondition') && $request->input('stockCondition') !== 'all') {
            $query->where('stockCondition', $request->input('stockCondition'));
        }

        if ($request->boolean('availablePoolOnly')) {
            $query->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 0);
        }

        // Restrict to stock rows that have at least one manual adjustment
        // recorded against them (used by the Stock Adjustment registry so it
        // doesn't list stock that only ever moved via GRN, transfer, etc.)
        if ($request->boolean('adjustedOnly')) {
            $query->whereHas('ledgerEntries', function ($ledgerQuery) {
                $ledgerQuery->whereIn('transactionType', ['adjustment_in', 'adjustment_out']);
            });
        }

        if ($request->filled('search')) {
            $term = '%'.trim((string) $request->input('search')).'%';
            $query->where(function ($outer) use ($term) {
                $outer->whereHas('product', function ($q) use ($term) {
                    $q->where('productName', 'ilike', $term)
                        ->orWhere('productId', 'ilike', $term);
                })
                    ->orWhere('batchNo', 'ilike', $term)
                    ->orWhere('lotNo', 'ilike', $term);
            });
        }

        // Filter by availability
        if ($request->has('availableOnly') && $request->availableOnly) {
            $query->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 0)
                ->where('status', 'available');
        }

        // Filter by expiry
        if ($request->has('expiring')) {
            $days = $request->input('expiringDays', 30);
            $query->expiring($days);
        }

        if ($request->has('expired') && $request->expired) {
            $query->expired();
        }

        $perPage = $this->resolvePaginationLimit($request, 15, 250);
        $stocks = $query->latest()->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => StockResource::collection($stocks),
            'meta' => $this->paginationMeta($stocks),
        ]);
    }

    /**
     * Get single stock record
     */
    public function show(Request $request, Stock $stock): JsonResponse
    {
        $this->ensureCompanyMatch($stock->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stock->sectorId);

        $stock->load(['product', 'sector', 'ledgerEntries', 'reservations', 'custodyAssignments']);

        return response()->json([
            'success' => true,
            'data' => new StockResource($stock),
        ]);
    }

    /**
     * Get stock by product
     */
    public function getByProduct(Request $request, Product $product): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->ensureCompanyMatch($product->companyId, $companyId);

        $query = Stock::where('productId', $product->id)
            ->with(['sector']);
        $query->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId));

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $stocks = $query->get();
        $summary = $this->stockService->getStockSummary($product->id, $effectiveSectorIds);

        return response()->json([
            'success' => true,
            'data' => [
                'stocks' => StockResource::collection($stocks),
                'summary' => $summary,
            ],
        ]);
    }

    /**
     * Get stock by Sector
     */
    public function getBySector(Request $request, Sector $sector): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->ensureCompanyMatch($sector->companyId, $companyId);

        $managed = $this->resolveManagedSectorIds();
        if ($managed !== null && ! in_array((int) $sector->id, $managed, true)) {
            return response()->json([
                'success' => true,
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => 0,
                    'total' => 0,
                ],
            ]);
        }

        $query = Stock::where('sectorId', $sector->id)
            ->with(['product', 'sector']);
        $query->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId));

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        if ($request->has('availableOnly') && $request->availableOnly) {
            $query->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 0);
        }

        $perPage = $this->resolvePaginationLimit($request, 15, 250);
        $stocks = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => StockResource::collection($stocks),
            'meta' => $this->paginationMeta($stocks),
        ]);
    }

    /**
     * Create a new stock record (manual intake) for a product/sector that has
     * no existing stock row — or top up the matching row if one already exists
     * for that productId/sectorId/batchNo/lotNo/stockCondition/stockPool combo.
     * Unlike adjust(), this does not require a pre-existing {stock} id.
     */
    public function store(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $validated = $request->validate([
            'productId' => 'required|integer|exists:products,id',
            'sectorId' => 'required|integer|exists:sectors,id',
            'quantity' => 'required|numeric|gt:0',
            'unitCost' => 'nullable|numeric|min:0',
            'uomId' => 'nullable|integer|exists:uoms,id',
            'stockCondition' => 'nullable|string',
            'stockPool' => 'nullable|string',
            'batchNo' => 'nullable|string|max:100',
            'lotNo' => 'nullable|string|max:100',
            'remarks' => 'required|string|min:3',
            'referenceNo' => 'nullable|string|max:100',
        ]);

        $sector = Sector::query()->findOrFail($validated['sectorId']);
        $this->ensureCompanyMatch($sector->companyId, $companyId);
        $this->assertManagedSector($sector->id);

        $referenceNo = trim((string) ($validated['referenceNo'] ?? ''));
        if ($referenceNo === '') {
            $referenceNo = sprintf(
                'ADJ-%s-%04d',
                now()->format('ymd'),
                (int) (microtime(true) * 1000) % 10000
            );
        }

        try {
            $stock = $this->stockService->addStock([
                'productId' => $validated['productId'],
                'sectorId' => $validated['sectorId'],
                'companyId' => $companyId ?? $sector->companyId,
                'quantity' => $validated['quantity'],
                'unitCost' => $validated['unitCost'] ?? 0,
                'uomId' => $validated['uomId'] ?? null,
                'stockCondition' => $validated['stockCondition'] ?? Stock::CONDITION_GOOD,
                'stockPool' => $validated['stockPool'] ?? Stock::POOL_AVAILABLE,
                'batchNo' => $validated['batchNo'] ?? null,
                'lotNo' => $validated['lotNo'] ?? null,
                'remarks' => $validated['remarks'],
                'referenceNo' => $referenceNo,
                'transactionType' => 'adjustment_in',
                'transactionDate' => now(),
            ]);

            $stock->loadMissing(['product', 'sector', 'unit']);

            return response()->json([
                'success' => true,
                'message' => 'Stock created successfully',
                'data' => new StockResource($stock),
            ], 201);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Adjust stock quantity
     */
    public function adjust(AdjustStockRequest $request, Stock $stock): JsonResponse
    {
        $this->ensureCompanyMatch($stock->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stock->sectorId);

        try {
            $payload = $request->validated();
            if (empty($payload['referenceNo'])) {
                $payload['referenceNo'] = sprintf(
                    'ADJ-%s-%04d',
                    now()->format('ymd'),
                    (int) (microtime(true) * 1000) % 10000
                );
            }

            $adjustedStock = $this->stockService->adjustStock($stock->id, $payload);
            $adjustedStock->loadMissing(['product', 'sector', 'unit']);

            return response()->json([
                'success' => true,
                'message' => 'Stock adjusted successfully',
                'data' => new StockResource($adjustedStock),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Transfer stock between sectore
     */
    public function transfer(TransferStockRequest $request, Stock $stock): JsonResponse
    {
        $this->ensureCompanyMatch($stock->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stock->sectorId);

        try {
            $result = $this->stockService->transferStock($stock->id, $request->validated());

            return response()->json([
                'success' => true,
                'message' => 'Stock transferred successfully',
                'data' => [
                    'source' => new StockResource($result['source']),
                    'destination' => new StockResource($result['destination']),
                ],
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Reserve stock
     */
    public function reserve(ReserveStockRequest $request, Stock $stock): JsonResponse
    {
        $this->ensureCompanyMatch($stock->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stock->sectorId);

        try {
            $reservation = $this->stockService->reserveStock($stock->id, $request->validated());

            return response()->json([
                'success' => true,
                'message' => 'Stock reserved successfully',
                'data' => new StockReservationResource($reservation->load($this->compactReservationRelations())),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Release reservation
     */
    // public function releaseReservation(int $reservationId): JsonResponse
    // {
    //     $reservation = StockReservation::query()->with('stock')->findOrFail($reservationId);
    //     $this->ensureCompanyMatch($reservation->stock?->companyId, $this->resolveCompanyId(request()));
    //     $this->assertManagedSector($reservation->sectorId);

    //     try {
    //         $this->stockService->releaseReservation($reservationId);

    //         return response()->json([
    //             'success' => true,
    //             'message' => 'Reservation released successfully',
    //         ]);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'success' => false,
    //             'message' => $e->getMessage(),
    //         ], 400);
    //     }
    // }

    public function releaseReservation(Request $request, int $reservationId): JsonResponse
{
    $reservation = StockReservation::query()
        ->with('stock')
        ->findOrFail($reservationId);

    $this->ensureCompanyMatch(
        $reservation->stock?->companyId,
        $this->resolveCompanyId($request)
    );

    $this->assertManagedSector($reservation->sectorId);

    $validated = $request->validate([
        'additionalOverheadCost' => ['nullable', 'numeric', 'min:0'],
    ]);

    try {
        $this->stockService->releaseReservation(
            $reservationId,
            (float) ($validated['additionalOverheadCost'] ?? 0)
        );

        return response()->json([
            'success' => true,
            'message' => 'Reservation released successfully',
        ]);
    } catch (\Exception $e) {
        return response()->json([
            'success' => false,
            'message' => $e->getMessage(),
        ], 400);
    }
}

    /**
     * List stock reservations with filters
     */
    public function reservations(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $query = StockReservation::query()
            ->select(self::RESERVATION_COLUMNS)
            ->with($this->compactReservationRelations());
        $query->when($companyId !== null, function ($reservationQuery) use ($companyId) {
            $reservationQuery->whereHas('stock', function ($stockQuery) use ($companyId) {
                $stockQuery->where('companyId', $companyId);
            });
        });

        if ($request->has('stockId')) {
            $query->where('stockId', $request->stockId);
        }

        if ($request->has('productId')) {
            $query->where('productId', $request->productId);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        if ($request->has('documentType')) {
            $query->where('documentType', $request->documentType);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($innerQuery) use ($search) {
                $innerQuery->where('documentNo', 'ilike', "%{$search}%")
                    ->orWhere('documentType', 'ilike', "%{$search}%")
                    ->orWhere('status', 'ilike', "%{$search}%")
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"));
            });
        }

        $this->applyDateRangeFilter($request, $query, 'requiredDate');

        $perPage = $this->resolvePaginationLimit($request, 100, 250);
        $reservations = $query->latest()->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => StockReservationResource::collection($reservations),
            'meta' => $this->paginationMeta($reservations),
        ]);
    }

    /**
     * Get single stock reservation
     */
    public function reservationShow(Request $request, $id): JsonResponse
    {
        $reservation = StockReservation::with($this->compactReservationRelations())
            ->findOrFail($id);

        $this->ensureCompanyMatch(
            $reservation->stock?->companyId,
            $this->resolveCompanyId($request)
        );
        $this->assertManagedSector($reservation->sectorId);

        return response()->json([
            'success' => true,
            'data' => new StockReservationResource($reservation),
        ]);
    }

    /**
     * Stock summary report
     */
    public function summary(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $query = Stock::with(['product', 'sector'])
            ->selectRaw('"productId", "sectorId",
            SUM(quantity) as "totalQty",
            SUM("reservedQty") as "totalReserved",
            SUM(CASE WHEN "stockPool" = \'available\' THEN "availableQty" ELSE 0 END) as "totalAvailable",
            SUM(CASE WHEN "stockPool" = \'in_custody\' THEN quantity ELSE 0 END) as "inCustodyQty",
            SUM("totalValue") as "totalValue"')
            ->groupBy('productId', 'sectorId')
            ->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId));

        if ($request->has('productId')) {
            $query->where('productId', $request->productId);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $summary = $query->get();

        return response()->json([
            'success' => true,
            'data' => $summary,
        ]);
    }

    public function currentSnapshot(Request $request): JsonResponse
    {
        $this->alertService->restoreExpiredSnoozes();

        $companyId = $this->resolveCompanyId($request);
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);

        // Read-only destination lookup for direct transfers: users with the
        // direct-transfer permission may view stock of any sector they are
        // sending to, even outside their managed sectors.
        if (
            $request->boolean('forDestination')
            && $request->filled('sectorId')
            && (int) $request->input('sectorId') > 0
            && $request->user()?->hasRolePermission('stock_transfer_direct.read')
        ) {
            $effectiveSectorIds = [(int) $request->input('sectorId')];
        }

        if ($this->hasRecipientFilters($request)) {
            return $this->currentSnapshotByRecipient($request, $companyId, $effectiveSectorIds);
        }

        $today = now()->startOfDay()->toDateString();
        $expiringSoonDate = now()->startOfDay()->addDays(30)->toDateString();
        $isPaged = $request->hasAny(['page', 'limit', 'per_page', 'perPage']);
        $perPage = $this->resolvePaginationLimit($request, 100, 500);
        $page = max((int) $request->input('page', 1), 1);
        $forPrint = $request->boolean('forPrint');
        $groupByProduct = $request->input('groupBy', 'product') !== 'line';
        $search = trim((string) $request->input('search', ''));
        $search = $search !== '' ? $search : null;
        $stockPool = $request->input('stockPool', 'available');
        $stockCondition = $request->input('stockCondition', 'all');

        // Two-condition model: `used` condition only exists in the in_custody
        // pool. Force the caller into the in_custody view when they ask for used.
        if ($stockCondition === Stock::CONDITION_USED) {
            $stockPool = Stock::POOL_IN_CUSTODY;
            $stockCondition = 'all';
        }

        $isInCustody = $stockPool === Stock::POOL_IN_CUSTODY;

        $lowStockAlerts = DB::table('stock_alerts')
            ->selectRaw('"productId", "sectorId"')
            ->where('alertType', 'low_stock')
            ->where('status', 'active')
            ->where('isSnoozed', false)
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->groupBy('productId', 'sectorId');

        // Per product+sector+batch in-custody quantity so each snapshot row
        // can show "X of this batch is assigned out" next to its available
        // quantity.
        $inCustodySub = DB::table('stocks as ic')
            ->select('ic.productId', 'ic.sectorId')
            ->selectRaw("COALESCE(ic.\"batchNo\", '') as \"batchKey\"")
            ->selectRaw('SUM(ic.quantity) as "inCustodyQty"')
            ->where('ic.stockPool', Stock::POOL_IN_CUSTODY)
            ->whereNull('ic.deleted_at')
            ->when($companyId !== null, fn ($q) => $q->where('ic.companyId', $companyId))
            ->tap(fn ($q) => $this->applyEffectiveSectorIds($q, $effectiveSectorIds, 'ic.sectorId'))
            ->groupBy('ic.productId', 'ic.sectorId', DB::raw('COALESCE(ic."batchNo", \'\')'));

            $snapshotQuery = DB::table('stocks as s')
            ->leftJoinSub($inCustodySub, 'ic', function ($join) {
                $join->on('ic.productId', '=', 's.productId')
                    ->on('ic.sectorId', '=', 's.sectorId')
                    ->on('ic.batchKey', '=', DB::raw('COALESCE(s."batchNo", \'\')'));
            })
            ->leftJoin('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('sub_categories as sub', 'sub.id', '=', 'p.subCategoryId')
            ->leftJoin('categories as cat', 'cat.id', '=', 'sub.categoryId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->leftJoinSub($lowStockAlerts, 'low_stock_alerts', function ($join) {
                $join->on('low_stock_alerts.productId', '=', 's.productId')
                    ->on('low_stock_alerts.sectorId', '=', 's.sectorId');
            })

            ->selectRaw('s."productId" as "productId"')
            ->selectRaw('MAX(s.id) as "id"')

            ->selectRaw('cat.id as "categoryId"')
            ->selectRaw('cat.name as "categoryName"')

            ->selectRaw('sub.id as "subcategoryId"')
            ->selectRaw('sub."subCategoryName" as "subcategoryName"')

            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            // Secret-product metadata for the frontend reveal/mask toggle.
            ->selectRaw('COALESCE(p."isSecretCode", false) as "isSecretCode"')
            ->selectRaw('p."secretCode" as "secretCode"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as sku')

            ->selectRaw('s."sectorId" as "sectorId"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw('s."batchNo" as "batchNo"')
            ->selectRaw('s."stockCondition" as "stockCondition"')
            ->selectRaw('s."stockPool" as "stockPool"')
            ->selectRaw('MAX(s."acquiredAt") as "acquiredAt"')
            ->selectRaw('MAX(s."originalUnitCost") as "originalUnitCost"')
            ->selectRaw('SUM(COALESCE(s."bookValue", s."totalValue")) as "totalBookValue"')
            ->selectRaw('MAX(p."monthlyDepreciationPercent") as "monthlyDepreciationPercent"')

            ->selectRaw('u.name as uom')

            ->selectRaw('SUM(s.quantity) as "totalQty"')
            ->selectRaw('SUM(s."reservedQty") as "totalReserved"')
            ->selectRaw('SUM(CASE WHEN s."stockPool" = \'available\' THEN s."availableQty" ELSE 0 END) as "totalAvailable"')
            ->selectRaw('COALESCE(MAX(ic."inCustodyQty"), 0) as "inCustodyQty"')
            ->selectRaw('SUM(s."totalValue") as "totalValue"')

            ->selectRaw('MIN(s."expiryDate") as "nextExpiryDate"')

            ->selectRaw(
                'MAX(CASE WHEN s."expiryDate" IS NOT NULL AND s."expiryDate" < ? THEN 1 ELSE 0 END) as "hasExpired"',
                [$today]
            )

            ->selectRaw(
                'MAX(CASE WHEN s."expiryDate" IS NOT NULL AND s."expiryDate" >= ? AND s."expiryDate" <= ? THEN 1 ELSE 0 END) as "hasExpiringSoon"',
                [$today, $expiringSoonDate]
            )

            ->selectRaw(
                'MAX(CASE WHEN low_stock_alerts."productId" IS NULL THEN 0 ELSE 1 END) as "lowStock"'
            )

            ->whereNull('s.deleted_at')

            ->when(
                $companyId !== null,
                fn ($query) => $query->where('s.companyId', $companyId)
            )

            ->when(
                $stockPool !== 'all',
                fn ($query) => $query->where('s.stockPool', $stockPool)
            )
            ->when(
                $stockCondition !== 'all',
                fn ($query) => $query->where('s.stockCondition', $stockCondition)
            )
            ->where(function ($query) use ($stockPool, $isInCustody) {
                if ($stockPool === 'all') {
                    $query->where('s.quantity', '>', 0);
                } elseif ($isInCustody) {
                    $query->where('s.quantity', '>', 0);
                } else {
                    $query->where('s.availableQty', '>', 0);
                }
            })

            // Filters
            ->when(
                $request->filled('categoryId'),
                fn ($query) => $query->where('cat.id', $request->categoryId)
            )

            ->when(
                $request->filled('subcategoryId'),
                fn ($query) => $query->where('sub.id', $request->subcategoryId)
            )

            ->when(
                $request->filled('productId'),
                fn ($query) => $query->where('s.productId', $request->productId)
            )

            ->tap(fn ($query) => $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 's.sectorId'))

            ->when(
                $request->filled('batchNo'),
                fn ($query) => $query->where('s.batchNo', $request->batchNo)
            )

            ->when($search !== null, function ($query) use ($search) {
                $query->where(function ($searchQuery) use ($search) {
                    $searchQuery
                        ->where('p.productName', 'ilike', "%{$search}%")
                        ->orWhere('p.productId', 'ilike', "%{$search}%")
                        ->orWhere('p.secretCode', 'ilike', "%{$search}%")
                        ->orWhere('cat.name', 'ilike', "%{$search}%")
                        ->orWhere('sub.subCategoryName', 'ilike', "%{$search}%")
                        ->orWhere('sec.name', 'ilike', "%{$search}%")
                        ->orWhere('sec.salesPointName', 'ilike', "%{$search}%")
                        ->orWhere('s.batchNo', 'ilike', "%{$search}%");
                });
            })

            ->groupBy(
                's.productId',
                'p.productName',
                'p.productId',
                'p.isSecretCode',
                'p.secretCode',
                'p.id',
                'u.name',
                's.sectorId',
                'sec.name',
                'sec.salesPointName',
                's.batchNo',
                's.stockCondition',
                's.stockPool',
                'cat.id',
                'cat.name',
                'sub.id',
                'sub.subCategoryName'
            )

            // SORTING
            ->orderBy('cat.name')
            ->orderBy('sub.subCategoryName')
            ->orderBy('p.productName')
            ->orderBy('sec.name')
            ->orderBy('s.batchNo');

        $snapshotSubquery = clone $snapshotQuery;
        $flatTotal = DB::query()->fromSub($snapshotSubquery, 'snapshot_rows')->count();
        $summary = $this->serializeCurrentSnapshotSummary(
            DB::query()->fromSub(clone $snapshotQuery, 'snapshot_rows')->selectRaw('
                COUNT(*) as "rowCount",
                COUNT(DISTINCT "productId") as "skuCount",
                COUNT(DISTINCT "sectorId") as "sectorCount",
                COALESCE(SUM("totalQty"), 0) as "totalQty",
                COALESCE(SUM("totalReserved"), 0) as "totalReserved",
                COALESCE(SUM("totalAvailable"), 0) as "totalAvailable",
                COALESCE(SUM("totalValue"), 0) as "totalValue",
                COALESCE(SUM(CASE WHEN "lowStock" = 1 THEN 1 ELSE 0 END), 0) as "lowStockCount",
                COALESCE(SUM(CASE WHEN "hasExpired" = 1 OR "hasExpiringSoon" = 1 THEN 1 ELSE 0 END), 0) as "expiringCount",
                COALESCE(SUM("totalBookValue"), 0) as "totalBookValue"
            ')->first()
        );

        $total = $groupByProduct
            ? (int) ($summary['skuCount'] ?? 0)
            : $flatTotal;

        if (! $forPrint) {
            $poolSummary = DB::table('stocks as s')
            ->whereNull('s.deleted_at')
            ->where('s.quantity', '>', 0)
            ->when($companyId !== null, fn ($q) => $q->where('s.companyId', $companyId))
            ->tap(fn ($q) => $this->applyEffectiveSectorIds($q, $effectiveSectorIds, 's.sectorId'))
            ->selectRaw("
                COALESCE(SUM(CASE WHEN s.\"stockPool\" = 'available' AND s.\"stockCondition\" = 'good' THEN s.quantity ELSE 0 END), 0) as good_qty,
                -- used = custodied: every `used` row sits in the in_custody pool.
                COALESCE(SUM(CASE WHEN s.\"stockCondition\" = 'used' THEN s.quantity ELSE 0 END), 0) as used_qty,
                COALESCE(SUM(CASE WHEN s.\"stockPool\" = 'in_custody' THEN s.quantity ELSE 0 END), 0) as in_custody_qty,
                COALESCE(SUM(CASE WHEN s.\"stockPool\" = 'quarantine' THEN s.quantity ELSE 0 END), 0) as quarantine_qty,
                COALESCE(SUM(CASE WHEN s.\"stockPool\" = 'in_repair' THEN s.quantity ELSE 0 END), 0) as in_repair_qty,
                COALESCE(SUM(CASE WHEN s.\"stockPool\" = 'warranty_hold' THEN s.quantity ELSE 0 END), 0) as warranty_hold_qty,
                COALESCE(SUM(CASE WHEN s.\"stockPool\" = 'qc_failed' THEN s.quantity ELSE 0 END), 0) as qc_failed_qty,
                COALESCE(SUM(COALESCE(s.\"bookValue\", s.\"totalValue\")), 0) as total_book_value
            ")
            ->first();

            $summary = array_merge($summary, [
                'goodQty' => (float) ($poolSummary->good_qty ?? 0),
                'usedQty' => (float) ($poolSummary->used_qty ?? 0),
                'inCustodyQty' => (float) ($poolSummary->in_custody_qty ?? 0),
                'quarantineQty' => (float) ($poolSummary->quarantine_qty ?? 0),
                'inRepairQty' => (float) ($poolSummary->in_repair_qty ?? 0),
                'warrantyHoldQty' => (float) ($poolSummary->warranty_hold_qty ?? 0),
                'qcFailedQty' => (float) ($poolSummary->qc_failed_qty ?? 0),
                'totalBookValue' => (float) ($poolSummary->total_book_value ?? 0),
            ]);
        }

        if ($groupByProduct && $isPaged) {
            $productPageSub = DB::query()->fromSub(clone $snapshotQuery, 'snapshot_rows')
                ->select('productId')
                ->selectRaw('MIN("categoryName") as "categoryName"')
                ->selectRaw('MIN("subcategoryName") as "subcategoryName"')
                ->selectRaw('MIN("productName") as "productName"')
                ->groupBy('productId')
                ->orderByRaw('MIN("categoryName")')
                ->orderByRaw('MIN("subcategoryName")')
                ->orderByRaw('MIN("productName")');

            $pagedProductIds = (clone $productPageSub)
                ->forPage($page, $perPage)
                ->pluck('productId')
                ->all();

            $rows = empty($pagedProductIds)
                ? collect()
                : DB::query()->fromSub(clone $snapshotQuery, 'snapshot_rows')
                    ->whereIn('productId', $pagedProductIds)
                    ->orderBy('categoryName')
                    ->orderBy('subcategoryName')
                    ->orderBy('productName')
                    ->orderBy('sectorName')
                    ->orderBy('batchNo')
                    ->get();
        } else {
            $rowsQuery = clone $snapshotQuery;

            if ($isPaged) {
                $rowsQuery->forPage($page, $perPage);
            }

            $rows = $rowsQuery->get();
        }

        // -----------------------------------------------------------------
        // Used-by-recipient split. We look at stock_ledger 'issue' rows and
        // roll the outQty up to Employee / Vehicle / Department / Project
        // from the linked material_issue. This gives the total issued qty
        // drawn against each dimension, which is what the 'Used' column in
        // the current-stock grid displays. The four dimensions are summed
        // independently, so a single issue with multiple recipient fields
        // can contribute to more than one bucket.
        // -----------------------------------------------------------------
        $productIds = $rows->pluck('productId')->unique()->all();

        $usedByRecipient = collect();

        if (! empty($productIds)) {
            // Two-condition model: `used` stock IS custody, so the per-type
            // breakdown comes from outstanding custody-assignment balances —
            // this covers every holder type (employee incl. legacy 'user',
            // vehicle, department, project, flock, sector) and always matches
            // the in_custody total.
            $usedByRecipient = DB::table('stock_custody_assignments as c')
                ->whereNull('c.deleted_at')
                ->whereIn('c.status', ['active', 'partially_returned'])
                ->whereRaw('c."assignedQty" - COALESCE(c."returnedQty", 0) > 0')
                ->whereIn('c.productId', $productIds)
                ->when($companyId !== null, fn ($q) => $q->where('c.companyId', $companyId))
                ->tap(fn ($q) => $this->applyEffectiveSectorIds($q, $effectiveSectorIds, 'c.sectorId'))
                ->select('c.productId')
                ->selectRaw('COALESCE(SUM(CASE WHEN c."custodyType" IN (\'employee\', \'user\', \'custody\') THEN c."assignedQty" - c."returnedQty" ELSE 0 END), 0) as "employeeUsedQty"')
                ->selectRaw('COALESCE(SUM(CASE WHEN c."custodyType" = \'vehicle\' THEN c."assignedQty" - c."returnedQty" ELSE 0 END), 0) as "vehicleUsedQty"')
                ->selectRaw('COALESCE(SUM(CASE WHEN c."custodyType" = \'department\' THEN c."assignedQty" - c."returnedQty" ELSE 0 END), 0) as "departmentUsedQty"')
                ->selectRaw('COALESCE(SUM(CASE WHEN c."custodyType" = \'project\' THEN c."assignedQty" - c."returnedQty" ELSE 0 END), 0) as "projectUsedQty"')
                ->selectRaw('COALESCE(SUM(CASE WHEN c."custodyType" = \'flock\' THEN c."assignedQty" - c."returnedQty" ELSE 0 END), 0) as "flockUsedQty"')
                ->selectRaw('COALESCE(SUM(CASE WHEN c."custodyType" = \'sector\' THEN c."assignedQty" - c."returnedQty" ELSE 0 END), 0) as "sectorUsedQty"')
                ->groupBy('c.productId')
                ->get()
                ->keyBy('productId');
        }

        $sectors = $forPrint ? [] : DB::table('stocks as s')
            ->join('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->selectRaw('s."sectorId" as id, COALESCE(sec.name, sec."salesPointName") as name')
            ->whereNull('s.deleted_at')
            ->where('s.availableQty', '>', 0)
            ->when($companyId !== null, fn ($query) => $query->where('s.companyId', $companyId))
            ->tap(fn ($query) => $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 's.sectorId'))
            ->groupBy('s.sectorId', 'sec.name', 'sec.salesPointName')
            ->orderBy('name')
            ->get()
            ->map(fn (object $row) => [
                'id' => (int) $row->id,
                'name' => (string) ($row->name ?? '-'),
            ])
            ->values()
            ->all();

        $snapshot = $rows->map(function (object $row) use ($usedByRecipient): array {
            $totalQty = (float) $row->totalQty;
            $totalValue = (float) $row->totalValue;
            $nextExpiryDate = $row->nextExpiryDate ? Carbon::parse($row->nextExpiryDate) : null;
            $recipientUsed = $usedByRecipient->get($row->productId);

            return [
                'id' => $row->id ? (int) $row->id : null,
                'productId' => (int) $row->productId,
                'productName' => (string) $row->productName,
                'isSecretCode' => (bool) ($row->isSecretCode ?? false),
                'secretCode' => $row->secretCode !== null ? (string) $row->secretCode : null,
                'categoryId' => $row->categoryId ? (int) $row->categoryId : null,
                'categoryName' => $row->categoryName,

                'subcategoryId' => $row->subcategoryId ? (int) $row->subcategoryId : null,
                'subcategoryName' => $row->subcategoryName,
                'sku' => (string) $row->sku,
                'sectorId' => (int) $row->sectorId,
                'sectorName' => (string) ($row->sectorName ?? '-'),
                'batchNo' => $row->batchNo !== null ? (string) $row->batchNo : null,
                'qty' => $totalQty,
                'reservedQty' => (float) $row->totalReserved,
                'availableQty' => (float) $row->totalAvailable,
                'inCustodyQty' => (float) ($row->inCustodyQty ?? 0),
                'unitCost' => $totalQty > 0 ? round($totalValue / $totalQty, 2) : 0,
                'totalValue' => $totalValue,
                'unit' => (string) ($row->uom ?? ''),
                'status' => ((int) $row->hasExpired) === 1 ? 'expired' : 'available',
                'isExpired' => ((int) $row->hasExpired) === 1,
                'isExpiringSoon' => ((int) $row->hasExpiringSoon) === 1,
                'expiryDate' => $nextExpiryDate?->format('Y-m-d'),
                'daysToExpiry' => $nextExpiryDate ? Carbon::now()->startOfDay()->diffInDays($nextExpiryDate->startOfDay(), false) : null,
                'lowStock' => ((int) $row->lowStock) === 1,
                'stockCondition' => (string) ($row->stockCondition ?? 'good'),
                'stockPool' => (string) ($row->stockPool ?? 'available'),
                'acquiredAt' => $row->acquiredAt ?? null,
                'originalUnitCost' => $row->originalUnitCost !== null ? (float) $row->originalUnitCost : null,
                'bookValue' => isset($row->totalBookValue) ? (float) $row->totalBookValue : null,
                'monthlyDepreciationPercent' => $row->monthlyDepreciationPercent !== null
                    ? (float) $row->monthlyDepreciationPercent
                    : null,
                'employeeUsedQty' => (float) ($recipientUsed ? ($recipientUsed->employeeUsedQty ?? 0) : 0),
                'vehicleUsedQty' => (float) ($recipientUsed ? ($recipientUsed->vehicleUsedQty ?? 0) : 0),
                'departmentUsedQty' => (float) ($recipientUsed ? ($recipientUsed->departmentUsedQty ?? 0) : 0),
                'projectUsedQty' => (float) ($recipientUsed ? ($recipientUsed->projectUsedQty ?? 0) : 0),
                'flockUsedQty' => (float) ($recipientUsed ? ($recipientUsed->flockUsedQty ?? 0) : 0),
                'sectorUsedQty' => (float) ($recipientUsed ? ($recipientUsed->sectorUsedQty ?? 0) : 0),
            ];
        })->values()->all();

        return response()->json([
            'success' => true,
            'data' => $snapshot,
            'summary' => $summary,
            'sectors' => $sectors,
            'meta' => $isPaged ? [
                'current_page' => $page,
                'last_page' => (int) max(ceil($total / $perPage), 1),
                'per_page' => $perPage,
                'total' => $total,
            ] : [
                'total' => $total,
                'per_page' => count($snapshot),
                'current_page' => 1,
                'last_page' => 1,
            ],
        ]);
    }

    /**
     * True when the request is asking "who used this stock" rather than
     * "what's currently on hand" — i.e. any of the recipient-attribution
     * filters is present. These dimensions don't exist on the `stocks`
     * table (the 'used' bucket is a single merged row per product/sector),
     * so answering them means switching to the stock_ledger/material_issues
     * join instead of the normal snapshot query.
     */
    private function hasRecipientFilters(Request $request): bool
    {
        return $request->filled('employeeId')
            || $request->filled('vehicleId')
            || $request->filled('departmentId')
            || $request->filled('projectId')
            || $request->filled('flockId');
    }

    /**
     * "Current stock" grouped by who it was issued to, instead of by
     * batch/sector. Sourced from active `stock_custody_assignments` rows
     * that point at `stocks` rows with `stockCondition = used`. Custody
     * records are created when a material issue is posted and marked
     * `returned` when the issue is reversed, so `assignedQty - returnedQty`
     * is the remaining used quantity for that recipient. This correctly
     * handles partial reversals and shared used-stock buckets (the same
     * `stocks` row can back multiple custody assignments).
     *
     * Response shape intentionally mirrors currentSnapshot() (data/summary/
     * sectors/meta) so the existing frontend table keeps working — only
     * the row grouping and the extra employeeId/vehicleId/departmentId/
     * projectId/flockId fields differ.
     */
    private function currentSnapshotByRecipient(Request $request, ?int $companyId, ?array $effectiveSectorIds = null): JsonResponse
    {
        $isPaged = $request->hasAny(['page', 'limit', 'per_page', 'perPage']);
        $perPage = $this->resolvePaginationLimit($request, 100, 500);
        $page = max((int) $request->input('page', 1), 1);
        $forPrint = $request->boolean('forPrint');
        $groupByProduct = $request->input('groupBy', 'product') !== 'line';
        $search = trim((string) $request->input('search', ''));
        $search = $search !== '' ? $search : null;
        $issueClass = \App\Models\MaterialIssue::class;
        $effectiveSectorIds = $effectiveSectorIds ?? $this->resolveEffectiveSectorIdsFromRequest($request);

        $resolvedVehicleSql = $this->resolvedVehicleIdSql('c');
        $filterVehicleId = null;

        if ($request->filled('vehicleId')) {
        $no = mb_strtolower(trim((string) $request->input('vehicleNo', '')));

        $filterVehicleId = \App\Models\Vehicle::query()
            ->where('externalTransportId', (int) $request->vehicleId)
            ->when($companyId !== null, fn ($q) => $q->where('companyId', $companyId))
            ->when($no !== '', fn ($q) => $q->where(fn ($w) => $w
                ->whereRaw('LOWER(TRIM("vehicleNo")) = ?', [$no])
                ->orWhereRaw('LOWER(TRIM("registrationNo")) = ?', [$no])))
            ->value('id');
        }   

$baseQuery = DB::table('stock_custody_assignments as c')
    ->join('stocks as s', 's.id', '=', 'c.stockId')

    ->leftJoin('products as p', 'p.id', '=', 'c.productId')
    ->leftJoin('sub_categories as sub', 'sub.id', '=', 'p.subCategoryId')
    ->leftJoin('categories as cat', 'cat.id', '=', 'sub.categoryId')
    ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
    ->leftJoin('sectors as sec', 'sec.id', '=', 'c.sectorId')

    ->leftJoin('employees as emp', function ($join) {
        $join->on('emp.id', '=', 'c.custodyHolderId')
            ->whereIn(
                'c.custodyType',
                ['employee', 'user', 'custody']
            );
    })

    ->leftJoin('vehicles as v', function ($join) use ($resolvedVehicleSql) {
        $join->whereRaw('v."id" = ' . $resolvedVehicleSql)
            ->where('c.custodyType', '=', 'vehicle');
    })

    ->leftJoin('departments as dep', function ($join) {
        $join->on('dep.id', '=', 'c.custodyHolderId')
            ->where('c.custodyType', '=', 'department');
    })

    ->leftJoin('projects as proj', function ($join) {
        $join->on('proj.id', '=', 'c.custodyHolderId')
            ->where('c.custodyType', '=', 'project');
    })

    ->leftJoin('flock_info as f', function ($join) {
        $join->on('f.id', '=', 'c.custodyHolderId')
            ->where('c.custodyType', '=', 'flock');
    })

    ->whereIn(
        'c.status',
        ['active', 'partially_returned']
    )

    ->where('s.stockCondition', 'used')

    // returnedQty null হলেও calculation যেন fail না করে
    ->whereRaw(
        'c."assignedQty" - COALESCE(c."returnedQty", 0) > 0'
    )

    ->when(
        $companyId !== null,
        fn ($q) =>
            $q->where('c.companyId', $companyId)
    )

    ->tap(
        fn ($q) =>
            $this->applyEffectiveSectorIds(
                $q,
                $effectiveSectorIds,
                'c.sectorId'
            )
    )

    // -------------------------------------------------
    // Recipient filters
    // -------------------------------------------------

    ->when(
        $request->filled('employeeId'),
        fn ($q) =>
            $q->where('c.custodyType', 'employee')
                ->where(
                    'c.custodyHolderId',
                    $request->employeeId
                )
    )

    ->when(
        $request->filled('vehicleId'),
        fn ($q) => $q->where('c.custodyType', 'vehicle')
            ->when(
                $filterVehicleId === null,
                fn ($q2) => $q2->whereRaw('1 = 0'),
                fn ($q2) => $q2->whereRaw($resolvedVehicleSql . ' = ?', [$filterVehicleId])
            )
    )

    ->when(
        $request->filled('departmentId'),
        fn ($q) =>
            $q->where('c.custodyType', 'department')
                ->where(
                    'c.custodyHolderId',
                    $request->departmentId
                )
    )

    ->when(
        $request->filled('projectId'),
        fn ($q) =>
            $q->where('c.custodyType', 'project')
                ->where(
                    'c.custodyHolderId',
                    $request->projectId
                )
    )

    ->when(
        $request->filled('flockId'),
        fn ($q) =>
            $q->where('c.custodyType', 'flock')
                ->where(
                    'c.custodyHolderId',
                    $request->flockId
                )
    )

    // -------------------------------------------------
    // Product filters
    // -------------------------------------------------

    ->when(
        $request->filled('productId'),
        fn ($q) =>
            $q->where(
                'c.productId',
                $request->productId
            )
    )

    ->when(
        $request->filled('categoryId'),
        fn ($q) =>
            $q->where(
                'cat.id',
                $request->categoryId
            )
    )

    ->when(
        $request->filled('subcategoryId'),
        fn ($q) =>
            $q->where(
                'sub.id',
                $request->subcategoryId
            )
    )

    ->when(
        $request->filled('startDate'),
        fn ($q) =>
            $q->whereDate(
                'c.assignedAt',
                '>=',
                $request->startDate
            )
    )

    ->when(
        $request->filled('endDate'),
        fn ($q) =>
            $q->whereDate(
                'c.assignedAt',
                '<=',
                $request->endDate
            )
    )

    // -------------------------------------------------
    // Search
    // -------------------------------------------------

    ->when(
        $search !== null,
        function ($query) use ($search) {
            $query->where(
                function ($searchQuery) use ($search) {
                    $searchQuery
                        ->where(
                            'p.productName',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'p.productId',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'p.secretCode',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'cat.name',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'sub.subCategoryName',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'sec.name',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'sec.salesPointName',
                            'ilike',
                            "%{$search}%"
                        )

                        // FIX: emp.name নেই
                        ->orWhere(
                            'emp.first_name',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'emp.last_name',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'emp.emp_id',
                            'ilike',
                            "%{$search}%"
                        )

                        ->orWhere(
                            'v.vehicleNo',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'dep.name',
                            'ilike',
                            "%{$search}%"
                        )
                        ->orWhere(
                            'proj.projectName',
                            'ilike',
                            "%{$search}%"
                        );
                }
            );
        }
    )

    // -------------------------------------------------
    // Select
    // -------------------------------------------------

    ->selectRaw(
        'c."productId" as "productId"'
    )

    ->selectRaw(
        'cat.id as "categoryId"'
    )

    ->selectRaw(
        'cat.name as "categoryName"'
    )

    ->selectRaw(
        'sub.id as "subcategoryId"'
    )

    ->selectRaw(
        'sub."subCategoryName" as "subcategoryName"'
    )

    ->selectRaw(
        'COALESCE(
            p."productName",
            p."productId",
            CAST(p.id AS text)
        ) as "productName"'
    )

    // Same secret-product metadata as the normal current-snapshot path.
    ->selectRaw('COALESCE(p."isSecretCode", false) as "isSecretCode"')
    ->selectRaw('p."secretCode" as "secretCode"')

    ->selectRaw(
        'COALESCE(
            p."productId",
            CAST(p.id AS text)
        ) as sku'
    )

    ->selectRaw(
        'c."sectorId" as "sectorId"'
    )

    ->selectRaw(
        'COALESCE(
            sec.name,
            sec."salesPointName"
        ) as "sectorName"'
    )

    ->selectRaw(
        'u.name as uom'
    )

    ->selectRaw(
        'c."custodyType" as "custodyType"'
    )

    ->selectRaw("
        CASE
            WHEN c.\"custodyType\" IN (
                'employee',
                'user',
                'custody'
            )
            THEN c.\"custodyHolderId\"
        END as \"employeeId\"
    ")

    ->selectRaw("
        CASE
            WHEN c.\"custodyType\" = 'vehicle'
            THEN c.\"custodyHolderId\"
        END as \"vehicleId\"
    ")

    ->selectRaw("
        CASE
            WHEN c.\"custodyType\" = 'department'
            THEN c.\"custodyHolderId\"
        END as \"departmentId\"
    ")

    ->selectRaw("
        CASE
            WHEN c.\"custodyType\" = 'project'
            THEN c.\"custodyHolderId\"
        END as \"projectId\"
    ")

    ->selectRaw("
        CASE
            WHEN c.\"custodyType\" = 'flock'
            THEN c.\"custodyHolderId\"
        END as \"flockId\"
    ")

    ->selectRaw("
        CASE
            WHEN c.\"custodyType\" = 'sector'
            THEN c.\"sectorId\"
        END as \"sectorHolderId\"
    ")

    // FIX: emp.name বাদ
    ->selectRaw("
        TRIM(
            CONCAT_WS(
                ' ',
                emp.first_name,
                emp.last_name
            )
        ) as \"employeeName\"
    ")

    ->selectRaw(
        'emp.emp_id as "employeeCode"'
    )

    ->selectRaw(
        'v."vehicleNo" as "vehicleNo"'
    )

    ->selectRaw(
        'dep.name as "departmentName"'
    )

    ->selectRaw(
        'proj."projectName" as "projectName"'
    )

    ->selectRaw(
        'f."flockName" as "flockName"'
    )

    ->selectRaw('
        COALESCE(
            SUM(
                c."assignedQty"
                - COALESCE(c."returnedQty", 0)
            ),
            0
        ) as "usedQty"
    ')

    ->selectRaw('
        COALESCE(
            SUM(
                (
                    c."assignedQty"
                    - COALESCE(c."returnedQty", 0)
                )
                * COALESCE(c."unitCost", 0)
            ),
            0
        ) as "usedValue"
    ')

    ->selectRaw(
        'COUNT(DISTINCT c.id) as "issueCount"'
    )

    // -------------------------------------------------
    // Group By
    // -------------------------------------------------

    ->groupBy(
        'c.productId',
        'p.productName',
        'p.productId',
        'p.isSecretCode',
        'p.secretCode',
        'p.id',
        'u.name',

        'c.sectorId',
        'sec.name',
        'sec.salesPointName',

        'cat.id',
        'cat.name',

        'sub.id',
        'sub.subCategoryName',

        'c.custodyType',
        'c.custodyHolderId',

        // FIX: emp.name বাদ
        'emp.first_name',
        'emp.last_name',
        'emp.emp_id',

        'v.vehicleNo',
        'dep.name',
        'proj.projectName',
        'f.flockName'
    )

    ->orderBy('p.productName')
    ->orderBy('sec.name');
        
        
            $countSubquery = clone $baseQuery;
        
            $flatTotal = DB::query()->fromSub($countSubquery, 'recipient_rows')->count();

        $summaryRow = DB::query()->fromSub(clone $baseQuery, 'recipient_rows')->selectRaw('
            COUNT(*) as "rowCount",
            COUNT(DISTINCT "productId") as "skuCount",
            COUNT(DISTINCT "sectorId") as "sectorCount",
            COALESCE(SUM("usedQty"), 0) as "totalQty",
            COALESCE(SUM("usedValue"), 0) as "totalValue"
        ')->first();

        $total = $groupByProduct
            ? (int) ($summaryRow->skuCount ?? 0)
            : $flatTotal;

        $sectorUsage = $forPrint ? [] : DB::query()->fromSub(clone $baseQuery, 'recipient_rows')
    ->selectRaw('
        "sectorId",
        "sectorName",
        COALESCE(SUM("usedQty"), 0) as "usedQty",
        COALESCE(SUM("usedValue"), 0) as "usedValue",
        COUNT(DISTINCT "productId") as "productCount"
    ')
    ->groupBy('sectorId', 'sectorName')
    ->orderByDesc('usedQty')
    ->get()
    ->map(fn (object $row) => [
        'sectorId' => (int) $row->sectorId,
        'sectorName' => (string) ($row->sectorName ?? '-'),
        'usedQty' => (float) $row->usedQty,
        'usedValue' => (float) $row->usedValue,
        'productCount' => (int) $row->productCount,
    ])
    ->values()
    ->all();

        if ($groupByProduct && $isPaged) {
            $productPageSub = DB::query()->fromSub(clone $baseQuery, 'recipient_rows')
                ->select('productId')
                ->selectRaw('MIN("productName") as "productName"')
                ->groupBy('productId')
                ->orderByRaw('MIN("productName")');

            $pagedProductIds = (clone $productPageSub)
                ->forPage($page, $perPage)
                ->pluck('productId')
                ->all();

            $rows = empty($pagedProductIds)
                ? collect()
                : DB::query()->fromSub(clone $baseQuery, 'recipient_rows')
                    ->whereIn('productId', $pagedProductIds)
                    ->orderBy('productName')
                    ->orderBy('sectorName')
                    ->get();
        } else {
            $rowsQuery = clone $baseQuery;
            if ($isPaged) {
                $rowsQuery->forPage($page, $perPage);
            }
            $rows = $rowsQuery->get();
        }

        $sectors = $forPrint ? [] : DB::table('stocks as s')
            ->join('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->selectRaw('s."sectorId" as id, COALESCE(sec.name, sec."salesPointName") as name')
            ->whereNull('s.deleted_at')
            ->when($companyId !== null, fn ($query) => $query->where('s.companyId', $companyId))
            ->tap(fn ($query) => $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 's.sectorId'))
            ->groupBy('s.sectorId', 'sec.name', 'sec.salesPointName')
            ->orderBy('name')
            ->get()
            ->map(fn (object $row) => [
                'id' => (int) $row->id,
                'name' => (string) ($row->name ?? '-'),
            ])
            ->values()
            ->all();

        $snapshot = $rows->map(function (object $row): array {
            $usedQty = (float) $row->usedQty;
            $usedValue = (float) $row->usedValue;

            return [
                'productId' => (int) $row->productId,
                'productName' => (string) $row->productName,
                'isSecretCode' => (bool) ($row->isSecretCode ?? false),
                'secretCode' => $row->secretCode !== null ? (string) $row->secretCode : null,
                'categoryId' => $row->categoryId ? (int) $row->categoryId : null,
                'categoryName' => $row->categoryName,
                'subcategoryId' => $row->subcategoryId ? (int) $row->subcategoryId : null,
                'subcategoryName' => $row->subcategoryName,
                'sku' => (string) $row->sku,
                'sectorId' => (int) $row->sectorId,
                'sectorName' => (string) ($row->sectorName ?? '-'),
                'batchNo' => null,
                'qty' => $usedQty,
                'reservedQty' => 0,
                // Recipient rows are custody-backed: the quantity sits in the
                // in_custody pool and is not part of available stock.
                'availableQty' => 0,
                'inCustodyQty' => $usedQty,
                'unitCost' => $usedQty > 0 ? round($usedValue / $usedQty, 2) : 0,
                'totalValue' => $usedValue,
                'unit' => (string) ($row->uom ?? ''),
                'status' => 'used',
                'isExpired' => false,
                'isExpiringSoon' => false,
                'expiryDate' => null,
                'daysToExpiry' => null,
                'lowStock' => false,
                'stockCondition' => 'used',
                'stockPool' => 'in_custody',
                'acquiredAt' => null,
                'originalUnitCost' => null,
                'bookValue' => null,
                'monthlyDepreciationPercent' => null,
                'employeeId' => $row->employeeId ? (int) $row->employeeId : null,
                'employeeName' => $row->employeeName,
                'vehicleId' => $row->vehicleId ? (int) $row->vehicleId : null,
                'vehicleNo' => $row->vehicleNo,
                'departmentId' => $row->departmentId ? (int) $row->departmentId : null,
                'departmentName' => $row->departmentName,
                'projectId' => $row->projectId ? (int) $row->projectId : null,
                'projectName' => $row->projectName,
                'flockId' => $row->flockId ? (int) $row->flockId : null,
                'flockName' => $row->flockName,
                'custodyType' => $row->custodyType,
                'issueCount' => (int) $row->issueCount,
            ];
        })->values()->all();

        return response()->json([
            'success' => true,
            'mode' => 'recipient',
            'data' => $snapshot,
            'summary' => [
            'rowCount' => (int) ($summaryRow->rowCount ?? 0),
            'skuCount' => (int) ($summaryRow->skuCount ?? 0),
            'sectorCount' => (int) ($summaryRow->sectorCount ?? 0),
            'totalQty' => (float) ($summaryRow->totalQty ?? 0),
            'totalReserved' => 0,
            'totalAvailable' => 0,
            'totalValue' => (float) ($summaryRow->totalValue ?? 0),
            'totalBookValue' => 0,
            'lowStockCount' => 0,
            'expiringCount' => 0,
            'goodQty' => 0,
            'usedQty' => (float) ($summaryRow->totalQty ?? 0),
            'inCustodyQty' => (float) ($summaryRow->totalQty ?? 0),
            // NEW — unambiguous names so the frontend doesn't have to guess
            // that "totalAvailable" secretly means "used" in this mode:
            'totalUsedQty' => (float) ($summaryRow->totalQty ?? 0),
            'totalUsedValue' => (float) ($summaryRow->totalValue ?? 0),
            'quarantineQty' => 0,
            'inRepairQty' => 0,
            'warrantyHoldQty' => 0,
            'qcFailedQty' => 0,
        ],
        'sectors' => $sectors,
        'sectorSummary' => $sectorUsage, 
            'meta' => $isPaged ? [
                'current_page' => $page,
                'last_page' => (int) max(ceil($total / $perPage), 1),
                'per_page' => $perPage,
                'total' => $total,
            ] : [
                'total' => $total,
                'per_page' => count($snapshot),
                'current_page' => 1,
                'last_page' => 1,
            ],
        ]);
    }

    public function batchNumberSelector(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $batchNumbers = DB::table('stocks')
            ->select('batchNo')
            ->whereNull('deleted_at')
            ->whereNotNull('batchNo')
            ->where('batchNo', '!=', '')
            // Only issuable rows: in-custody, quarantine and other non-live
            // pools must not offer their batches for picking — and only
            // `good` condition stock is issuable (used = custodied).
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('stockCondition', Stock::CONDITION_GOOD)
            ->where('availableQty', '>', 0)
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->tap(fn ($query) => $this->applyManagedSectorScope($query, 'sectorId'))
            ->distinct()
            ->orderBy('batchNo')
            ->limit(500)
            ->pluck('batchNo')
            ->map(fn ($batchNo) => [
                'id' => (string) $batchNo,
                'label' => (string) $batchNo,
            ])
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'data' => $batchNumbers,
        ]);
    }

    private function serializeCurrentSnapshotSummary(?object $row): array
    {
        return [
            'rowCount' => (int) ($row->rowCount ?? 0),
            'skuCount' => (int) ($row->skuCount ?? 0),
            'sectorCount' => (int) ($row->sectorCount ?? 0),
            'totalQty' => (float) ($row->totalQty ?? 0),
            'totalReserved' => (float) ($row->totalReserved ?? 0),
            'totalAvailable' => (float) ($row->totalAvailable ?? 0),
            'totalValue' => (float) ($row->totalValue ?? 0),
            'totalBookValue' => (float) ($row->totalBookValue ?? 0),
            'lowStockCount' => (int) ($row->lowStockCount ?? 0),
            'expiringCount' => (int) ($row->expiringCount ?? 0),
        ];
    }

    /**
     * Stock movement report
     */
    public function movement(Request $request): JsonResponse
    {
        $startDate = $request->input('startDate', now()->subDays(30)->toDateString());
        $endDate = $request->input('endDate', now()->toDateString());
        $companyId = $this->resolveCompanyId($request);

        $query = Stock::with(['product', 'sector', 'ledgerEntries' => function ($q) use ($startDate, $endDate) {
            $q->whereBetween('transactionDate', [$startDate, $endDate]);
        }]);
        $query->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId));

        if ($request->has('productId')) {
            $query->where('productId', $request->productId);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $stocks = $query->get();

        return response()->json([
            'success' => true,
            'data' => StockResource::collection($stocks),
        ]);
    }

    /**
     * Stock aging report
     */
    public function aging(Request $request): JsonResponse
    {
        $productId = $request->input('productId');
        $sectorId = $request->input('sectorId');
        $companyId = $this->resolveCompanyId($request);

        if (is_null($productId) && is_null($sectorId)) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide at least productId or sectorId to generate aging report.',
            ], 400);
        }

        if ($productId !== null) {
            $this->ensureCompanyMatch(Product::query()->findOrFail($productId)->companyId, $companyId);
        }

        if ($sectorId !== null) {
            $this->ensureCompanyMatch(Sector::query()->findOrFail($sectorId)->companyId, $companyId);
            $managed = $this->resolveManagedSectorIds();
            if ($managed !== null && ! in_array((int) $sectorId, $managed, true)) {
                return response()->json([
                    'success' => true,
                    'data' => [],
                ]);
            }
        }

        $aging = $this->stockService->getStockAging($productId, $sectorId);

        return response()->json([
            'success' => true,
            'data' => $aging,
        ]);
    }

    /**
     * Low stock report
     */
    public function lowStock(Request $request): JsonResponse
    {
        $alerts = $this->alertService->getReorderRecommendations($this->resolveCompanyId($request));

        return response()->json([
            'success' => true,
            'data' => $alerts,
        ]);
    }

    /**
     * Expiring stock report
     */
    public function expiring(Request $request): JsonResponse
    {
        $days = $request->input('days', 30);
        $companyId = $this->resolveCompanyId($request);

        $stocks = Stock::with(['product', 'sector'])
            ->expiring($days)
            ->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId))
            ->tap(fn ($q) => $this->applyManagedSectorScope($q, 'sectorId'))
            ->where('quantity', '>', 0)
            ->orderBy('expiryDate')
            ->get();

        return response()->json([
            'success' => true,
            'data' => StockResource::collection($stocks),
        ]);
    }

    /**
     * Expired stock report
     */
    public function expired(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $stocks = Stock::with(['product', 'sector'])
            ->expired()
            ->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId))
            ->tap(fn ($q) => $this->applyManagedSectorScope($q, 'sectorId'))
            ->where('quantity', '>', 0)
            ->orderBy('expiryDate')
            ->get();

        return response()->json([
            'success' => true,
            'data' => StockResource::collection($stocks),
        ]);
    }

    /**
     * Export stock data
     */
    public function export(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $query = Stock::with(['product', 'sector', 'unit:id,name']);
        $query->when($companyId !== null, fn ($stockQuery) => $stockQuery->where('companyId', $companyId));

        // Apply same filters as index
        if ($request->has('productId')) {
            $query->where('productId', $request->productId);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        $stocks = $query->get()->map(function ($stock) {
            return [
                'Product' => $stock->product->productName ?? $stock->product->name ?? '',
                'SKU' => $stock->product->productId ?? $stock->product->sku ?? '',
                'Sector' => $stock->sector->name ?? '',
                'Batch No' => $stock->batchNo ?? '',
                'Lot No' => $stock->lotNo ?? '',
                'Quantity' => $stock->quantity,
                'Reserved' => $stock->reservedQty,
                'Available' => $stock->availableQty,
                'UOM' => $stock->unit?->name ?? '',
                'Unit Cost' => $stock->unitCost,
                'Total Value' => $stock->totalValue,
                'Status' => ucfirst($stock->status),
                'Manufacture Date' => $stock->manufactureDate?->format('Y-m-d') ?? '',
                'Expiry Date' => $stock->expiryDate?->format('Y-m-d') ?? '',
                'Last Movement' => $stock->lastMovementAt?->format('Y-m-d H:i:s') ?? '',
            ];
        });

        return response()->json([
            'success' => true,
            'data' => $stocks,
        ]);
    }

    // Workflow For reservation

    //  Partial:Fulfilled issue reservation

    public function issue(Request $request, $id)
    {
        $reservation = StockReservation::findOrFail($id);
        $this->assertManagedSector($reservation->sectorId);

        if (in_array($reservation->status, ['fulfilled', 'cancelled'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'Cannot issue stock for a completed or cancelled reservation',
            ], 422);
        }

        $validated = $request->validate([
            'qtyToIssue' => ['required', 'numeric', 'gt:0', "lte:{$reservation->pendingQty}"],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        $qtyToIssue = (float) $validated['qtyToIssue'];
        $newTotalIssued = (float) $reservation->issuedQty + $qtyToIssue;

        if ($newTotalIssued > (float) $reservation->reservedQty) {
            return response()->json([
                'status' => 'error',
                'message' => "Quantity exceeds reserved amount. Max available: {$reservation->pendingQty}",
            ], 422);
        }

        $status = ($newTotalIssued >= (float) $reservation->reservedQty)
            ? 'fulfilled'
            : 'partially_issued';

        $reservation->update([
            'issuedQty' => $newTotalIssued,
            'pendingQty' => max(0, (float) $reservation->reservedQty - $newTotalIssued),
            'status' => $status,
            'remarks' => $validated['remarks'] ?? $reservation->remarks,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Stock issued successfully',
            'data' => StockReservationResource::make($reservation->load($this->compactReservationRelations())),
        ]);
    }

    //  cancelled reservations
    public function cancel(Request $request, $id)
    {
        $reservation = StockReservation::findOrFail($id);
        $this->assertManagedSector($reservation->sectorId);

        if ($reservation->issuedQty > 0) {
            return response()->json(['message' => 'Cannot cancel a reservation that has already started issuing stock.'], 422);
        }

        $reservation->update(['status' => 'cancelled']);

        return response()->json(['message' => 'Reservation cancelled successfully']);
    }

    public function reorderRecommendations(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);

        if (is_null($companyId)) {
            return response()->json([
                'success' => false,
                'message' => 'Company ID is required. Unable to determine company context.',
            ], 400);
        }

        $data = $this->alertService->getReorderRecommendations($companyId);

        return response()->json(['data' => $data]);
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

        abort_if(! is_numeric($resourceCompanyId) || (int) $resourceCompanyId !== $companyId, 404);
    }

    private function compactReservationRelations(): array
    {
        return [
            'stock:id,companyId,uomId,batchNo,lotNo',
            'stock.unit:id,name',
            'product:id,productId,productName',
            'sector:id,name',
            'creator:id,name',
        ];
    }

    private function resolvedVehicleIdSql(string $alias = 'c'): string
{
    $issue = DB::getPdo()->quote(\App\Models\MaterialIssue::class);

    return "(CASE WHEN {$alias}.\"sourceDocumentType\" = {$issue}
        THEN COALESCE(
            (SELECT v2.\"id\" FROM vehicles v2
              WHERE v2.\"externalTransportId\" = {$alias}.\"custodyHolderId\"
                AND v2.\"companyId\" = {$alias}.\"companyId\" LIMIT 1),
            (SELECT v1.\"id\" FROM vehicles v1
              WHERE v1.\"id\" = {$alias}.\"custodyHolderId\"
                AND v1.\"companyId\" = {$alias}.\"companyId\" LIMIT 1))
        ELSE COALESCE(
            (SELECT v1.\"id\" FROM vehicles v1
              WHERE v1.\"id\" = {$alias}.\"custodyHolderId\"
                AND v1.\"companyId\" = {$alias}.\"companyId\" LIMIT 1),
            (SELECT v2.\"id\" FROM vehicles v2
              WHERE v2.\"externalTransportId\" = {$alias}.\"custodyHolderId\"
                AND v2.\"companyId\" = {$alias}.\"companyId\" LIMIT 1))
    END)";
}
}