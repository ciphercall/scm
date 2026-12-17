<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StockLedger;
use App\Models\Product;
use App\Models\Sector;
use App\Services\StockLedgerService;
use App\Http\Resources\StockLedgerResource;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class StockLedgerController extends Controller
{
    use SectorFilter;
    private const LEDGER_COLUMNS = [
        'id', 'referenceNo', 'productId', 'sectorId', 'companyId', 'stockId', 'transactionDate',
        'transactionType', 'documentType', 'documentId', 'inQty', 'outQty', 'balanceQty', 'uomId',
        'unitCost', 'totalCost', 'balanceValue', 'batchNo', 'lotNo', 'vendorId', 'customerId',
        'departmentId', 'projectId', 'remarks', 'createdBy', 'created_at', 'updated_at',
    ];

    protected $ledgerService;

    public function __construct(StockLedgerService $ledgerService)
    {
        $this->ledgerService = $ledgerService;
    }

    /**
     * Get ledger entries with filters
     */
    public function index(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $ledgerTable = (new StockLedger())->getTable();

        // Numbers computed live, straight off inQty/outQty — no reliance on
        // the stored balanceQty. Rows that moved stock inside a quarantine /
        // recheck / repair pool are excluded from the three Total Stock figures below
        // and tracked separately in heldRunningQty / heldLedgerTotalQty /
        // liveHeldTotal, so they never inflate or deflate Total Balance:
        //
        //  - dynamicBalanceQty: running total up to THIS row (by
        //    transactionDate/id). Combined with the Opening Balance the
        //    frontend already requests via startDate, a filtered page's
        //    first row lines up correctly with no stored/cacheable value.
        //  - ledgerTotalQty: the same sum with no upper bound — the
        //    ledger's own all-time total for that product+sector. Same
        //    value on every row of a given product+sector; this is what
        //    should equal live stock once everything reconciles.
        //  - liveStockTotal: present stock for that product+sector, using the
        //    Current Stock page's rule (available-pool availableQty + custody).
        //
        // Correlated subqueries so they respect each row's own product+
        // sector regardless of whatever date/type/search filters the
        // surrounding query applies. Needs a (productId, sectorId,
        // transactionDate, id) index on the ledger table to stay cheap
        // at scale — add one if it isn't there already.
        // Quarantine / recheck rows are kept OUT of the Total Balance figures
        // (they are not part of Total Stock = good + used) and tracked in
        // their own running figures instead.
        // Repair (stockPool "in_repair") is kept out of Total Balance too, but
        // gets its own running figures.
        $repairPattern = StockLedgerService::REPAIR_POOL_PATTERN;
        $outPattern = StockLedgerService::OUT_OF_TOTAL_POOL_PATTERN;

        $outSl2 = $this->ledgerService->heldRowCondition('sl2', $outPattern);
        $outSl3 = $this->ledgerService->heldRowCondition('sl3', $outPattern);
        $heldSl2 = $this->ledgerService->heldRowCondition('sl2');
        $heldSl3 = $this->ledgerService->heldRowCondition('sl3');
        $repairSl2 = $this->ledgerService->heldRowCondition('sl2', $repairPattern);
        $repairSl3 = $this->ledgerService->heldRowCondition('sl3', $repairPattern);
        $usedSl2 = $this->ledgerService->usedRowCondition('sl2');
        $usedSl3 = $this->ledgerService->usedRowCondition('sl3');
        $heldMain = $this->ledgerService->heldRowCondition($ledgerTable);
        $repairMain = $this->ledgerService->heldRowCondition($ledgerTable, $repairPattern);

        $rowOrderSql = <<<SQL
            (
                sl2."transactionDate" < "{$ledgerTable}"."transactionDate"
                OR (
                    sl2."transactionDate" = "{$ledgerTable}"."transactionDate"
                    AND sl2."id" <= "{$ledgerTable}"."id"
                )
            )
        SQL;

        $query = StockLedger::query()
            ->select(array_map(fn ($column) => "{$ledgerTable}.{$column}", self::LEDGER_COLUMNS))
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$outSl2} THEN 0
                                             ELSE COALESCE(sl2."inQty", 0) - COALESCE(sl2."outQty", 0) END), 0)
                    FROM "{$ledgerTable}" sl2
                    WHERE sl2."productId" = "{$ledgerTable}"."productId"
                      AND sl2."sectorId" = "{$ledgerTable}"."sectorId"
                      AND {$rowOrderSql}
                ) as "dynamicBalanceQty"
            SQL)
            // Running quarantine / recheck balance up to THIS row.
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$heldSl2}
                                             THEN COALESCE(sl2."inQty", 0) - COALESCE(sl2."outQty", 0)
                                             ELSE 0 END), 0)
                    FROM "{$ledgerTable}" sl2
                    WHERE sl2."productId" = "{$ledgerTable}"."productId"
                      AND sl2."sectorId" = "{$ledgerTable}"."sectorId"
                      AND {$rowOrderSql}
                ) as "heldRunningQty"
            SQL)
            // Running repair balance up to THIS row.
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$repairSl2}
                                             THEN COALESCE(sl2."inQty", 0) - COALESCE(sl2."outQty", 0)
                                             ELSE 0 END), 0)
                    FROM "{$ledgerTable}" sl2
                    WHERE sl2."productId" = "{$ledgerTable}"."productId"
                      AND sl2."sectorId" = "{$ledgerTable}"."sectorId"
                      AND {$rowOrderSql}
                ) as "repairRunningQty"
            SQL)
            // Running used-stock balance up to THIS row (subset of Total Balance).
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$usedSl2}
                                             THEN COALESCE(sl2."inQty", 0) - COALESCE(sl2."outQty", 0)
                                             ELSE 0 END), 0)
                    FROM "{$ledgerTable}" sl2
                    WHERE sl2."productId" = "{$ledgerTable}"."productId"
                      AND sl2."sectorId" = "{$ledgerTable}"."sectorId"
                      AND {$rowOrderSql}
                ) as "usedRunningQty"
            SQL)
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$usedSl3}
                                             THEN COALESCE(sl3."inQty", 0) - COALESCE(sl3."outQty", 0)
                                             ELSE 0 END), 0)
                    FROM "{$ledgerTable}" sl3
                    WHERE sl3."productId" = "{$ledgerTable}"."productId"
                      AND sl3."sectorId" = "{$ledgerTable}"."sectorId"
                ) as "usedLedgerTotalQty"
            SQL)
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$outSl3} THEN 0
                                             ELSE COALESCE(sl3."inQty", 0) - COALESCE(sl3."outQty", 0) END), 0)
                    FROM "{$ledgerTable}" sl3
                    WHERE sl3."productId" = "{$ledgerTable}"."productId"
                      AND sl3."sectorId" = "{$ledgerTable}"."sectorId"
                ) as "ledgerTotalQty"
            SQL)
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$heldSl3}
                                             THEN COALESCE(sl3."inQty", 0) - COALESCE(sl3."outQty", 0)
                                             ELSE 0 END), 0)
                    FROM "{$ledgerTable}" sl3
                    WHERE sl3."productId" = "{$ledgerTable}"."productId"
                      AND sl3."sectorId" = "{$ledgerTable}"."sectorId"
                ) as "heldLedgerTotalQty"
            SQL)
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$repairSl3}
                                             THEN COALESCE(sl3."inQty", 0) - COALESCE(sl3."outQty", 0)
                                             ELSE 0 END), 0)
                    FROM "{$ledgerTable}" sl3
                    WHERE sl3."productId" = "{$ledgerTable}"."productId"
                      AND sl3."sectorId" = "{$ledgerTable}"."sectorId"
                ) as "repairLedgerTotalQty"
            SQL)
            ->selectRaw("({$heldMain}) as \"isHeldPool\"")
            ->selectRaw("({$repairMain}) as \"isRepairPool\"")
            ->selectSub($this->ledgerService->presentStockSubquery($ledgerTable), 'liveStockTotal')
            ->selectSub($this->ledgerService->usedStockSubquery($ledgerTable), 'liveUsedTotal')
            ->selectSub($this->ledgerService->heldStockSubquery($ledgerTable), 'liveHeldTotal')
            ->selectSub($this->ledgerService->heldStockSubquery($ledgerTable, $repairPattern), 'liveRepairTotal')
            ->with([
                'product:id,productId,productName',
                'sector:id,name',
                'vendor:id,vendor_code,display_name,legal_name',
                'customer:id,name',
                'department:id,name',
                'project:id,projectName',
                'creator:id,name',
                'unit:id,name',
                // Powers StockLedgerResource::resolveLinkedSector() for
                // transfer_out / transfer_in rows without a query per row.
                'getDocument' => function ($morphTo) {
                    $morphTo->morphWith([
                        \App\Models\StockTransfer::class => ['toSector:id,name'],
                        \App\Models\StockReceive::class => ['sourceSector:id,name'],
                    ]);
                },
            ]);
        $query->when($companyId !== null, fn ($ledgerQuery) => $ledgerQuery->where("{$ledgerTable}.companyId", $companyId));

        // Apply filters
        if ($request->has('productId')) {
            $query->where("{$ledgerTable}.productId", $request->productId);
        }

        // Category filters must run in SQL, before server pagination.
        // Product is already a defined Eloquent relationship on StockLedger.
        if ($request->filled('categoryId')) {
            $query->whereHas('product', function ($productQuery) use ($request) {
                $productQuery->where('categoryId', (int) $request->input('categoryId'));
            });
        }

        if ($request->filled('subcategoryId') || $request->filled('subCategoryId')) {
            $subCategoryId = (int) ($request->input('subcategoryId') ?: $request->input('subCategoryId'));
            $query->whereHas('product', function ($productQuery) use ($subCategoryId) {
                $productQuery->where('subCategoryId', $subCategoryId);
            });
        }

        if ($request->filled('sku')) {
            $sku = trim((string) $request->input('sku'));
            $query->whereHas('product', fn ($productQuery) =>
                $productQuery->where('productId', 'ilike', "%{$sku}%")
            );
        }

        if ($request->filled('stockId')) {
            $query->where("{$ledgerTable}.stockId", $request->input('stockId'));
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, "{$ledgerTable}.sectorId");

        if ($request->filled('transactionTypes')) {
            $types = $request->input('transactionTypes');
            if (is_string($types)) {
                $types = array_filter(array_map('trim', explode(',', $types)));
            }
            if (is_array($types) && count($types) > 0) {
                $query->whereIn("{$ledgerTable}.transactionType", $types);
            }
        } elseif ($request->filled('transactionType')) {
            $type = $request->input('transactionType');
            if (is_string($type) && str_contains($type, ',')) {
                $query->whereIn("{$ledgerTable}.transactionType", array_filter(array_map('trim', explode(',', $type))));
            } else {
                $query->where("{$ledgerTable}.transactionType", $type);
            }
        }

        if ($request->filled('startDate')) {
            // Phase B5 perf: use half-open >= so index is seekable.
            $query->where("{$ledgerTable}.transactionDate", '>=', $request->startDate);
        }

        if ($request->filled('endDate')) {
            // Phase B5 perf: half-open < (next day) keeps index usable
            // and matches the original inclusive whereDate semantic.
            $query->where("{$ledgerTable}.transactionDate", '<', \Carbon\Carbon::parse($request->endDate)->addDay()->toDateString());
        }

        if ($request->has('referenceNo')) {
            $query->where("{$ledgerTable}.referenceNo", 'like', '%' . $request->referenceNo . '%');
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($searchQuery) use ($search, $ledgerTable) {
                $searchQuery->where("{$ledgerTable}.referenceNo", 'ilike', "%{$search}%")
                    ->orWhere("{$ledgerTable}.documentType", 'ilike', "%{$search}%")
                    ->orWhere("{$ledgerTable}.transactionType", 'ilike', "%{$search}%")
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"));
            });
        }

        if ($request->has('batchNo')) {
            $query->where("{$ledgerTable}.batchNo", $request->batchNo);
        }

        if ($request->has('documentType') && $request->has('documentId')) {
            $query->where("{$ledgerTable}.documentType", $request->documentType)
                  ->where("{$ledgerTable}.documentId", $request->documentId);
        }

        // Computed live on every request — nothing here is cached or stored.
        // Works whether the view is scoped to a product, a sector, both, or
        // neither; see getOpeningBalance() for how each case is handled.
        $openingBalance = null;
        if ($request->filled('startDate')) {
            $openingBalance = $this->ledgerService->getOpeningBalance(
                $request->filled('productId') ? (int) $request->input('productId') : null,
                $request->filled('sectorId') ? (int) $request->input('sectorId') : null,
                $effectiveSectorIds,
                $request->input('startDate'),
                $companyId
            );
        }

        // Side-rail stock split: only when the view is scoped to one product AND
        // one sector the user is allowed to see.
        $stockBreakdown = null;
        if ($request->filled('productId') && $request->filled('sectorId')) {
            $scopedSectorId = (int) $request->input('sectorId');
            if (! is_array($effectiveSectorIds) || in_array($scopedSectorId, array_map('intval', $effectiveSectorIds), true)) {
                $stockBreakdown = $this->ledgerService->getStockBreakdown(
                    (int) $request->input('productId'),
                    $scopedSectorId
                );
            }
        }

        // Group display lines (not stock records) before pagination.
        // Same movement + reference + product + sector + day is one row,
        // irrespective of the number of batches in the stock ledger.
        // Keep inbound/outbound and source/destination sector separate.
        // A cloned scoped query ensures category, search and access filters
        // are applied identically to the grouped results.
        
        $groupQuery = clone $query;

        // The grouped subquery replaces the original SELECT expressions.
        // Remove bindings belonging to those discarded expressions, including
        // parameters from selectSub() and selectRaw() on the original query.
        $groupQuery->getQuery()->columns = null;
        $groupQuery->getQuery()->orders = null;
        $groupQuery->getQuery()->setBindings([], 'select');

        $groupQuery->selectRaw(<<<SQL
            MAX("{$ledgerTable}"."id") AS "representativeId",
            "{$ledgerTable}"."referenceNo",
            "{$ledgerTable}"."companyId",
            "{$ledgerTable}"."productId",
            "{$ledgerTable}"."sectorId",
            "{$ledgerTable}"."transactionType",
            "{$ledgerTable}"."transactionDate",
            SUM(COALESCE("{$ledgerTable}"."inQty", 0)) AS "groupInQty",
            SUM(COALESCE("{$ledgerTable}"."outQty", 0)) AS "groupOutQty",
            SUM(COALESCE("{$ledgerTable}"."totalCost", 0)) AS "groupTotalCost",
            STRING_AGG(DISTINCT NULLIF(TRIM("{$ledgerTable}"."batchNo"), ''), ', '
                ORDER BY NULLIF(TRIM("{$ledgerTable}"."batchNo"), '')) AS "groupBatchNos",
            COUNT(*) AS "groupBatchLines"
        SQL)
        ->groupBy(
            "{$ledgerTable}.referenceNo", "{$ledgerTable}.companyId",
            "{$ledgerTable}.productId", "{$ledgerTable}.sectorId",
            "{$ledgerTable}.transactionType", "{$ledgerTable}.transactionDate"
        );

        $query->joinSub($groupQuery, 'ledger_group', function ($join) use ($ledgerTable) {
            $join->on("{$ledgerTable}.id", '=', 'ledger_group.representativeId');
        })->addSelect([
            'ledger_group.groupInQty', 'ledger_group.groupOutQty',
            'ledger_group.groupTotalCost', 'ledger_group.groupBatchNos',
            'ledger_group.groupBatchLines',
        ]);

        $perPage = $this->resolvePaginationLimit($request, 15, 500);
        $ledgers = $query->orderBy("{$ledgerTable}.transactionDate", 'desc')
                        ->orderBy("{$ledgerTable}.id", 'desc')
                        ->paginate($perPage);

        // Preserve the resource's normal nested API contract, replacing
        // batch-level movement figures with the group's summed figures.
        $data = $ledgers->getCollection()->map(function ($ledger) use ($request) {
            $row = (new StockLedgerResource($ledger))->toArray($request);
            $row['batchNos'] = $ledger->groupBatchNos ?: ($ledger->batchNo ?: '');
            $row['batchLineCount'] = (int) $ledger->groupBatchLines;
            $row['quantities']['in'] = (float) $ledger->groupInQty;
            $row['quantities']['out'] = (float) $ledger->groupOutQty;
            $row['quantities']['net'] = (float) $ledger->groupInQty - (float) $ledger->groupOutQty;
            $row['cost']['totalCost'] = (float) $ledger->groupTotalCost;

            // Quarantine / recheck tracking (kept out of Total Balance).
            $row['isHeldPool'] = (bool) $ledger->isHeldPool;
            $row['heldRunningQty'] = (float) $ledger->heldRunningQty;
            $row['heldLedgerTotalQty'] = (float) $ledger->heldLedgerTotalQty;
            $row['liveHeldTotal'] = (float) $ledger->liveHeldTotal;

            // Used-stock tracking (subset of Total Balance; good = total - used).
            $row['usedRunningQty'] = (float) $ledger->usedRunningQty;
            $row['usedLedgerTotalQty'] = (float) $ledger->usedLedgerTotalQty;
            $row['liveUsedTotal'] = (float) $ledger->liveUsedTotal;

            // Repair tracking (kept out of Total Balance).
            $row['isRepairPool'] = (bool) $ledger->isRepairPool;
            $row['repairRunningQty'] = (float) $ledger->repairRunningQty;
            $row['repairLedgerTotalQty'] = (float) $ledger->repairLedgerTotalQty;
            $row['liveRepairTotal'] = (float) $ledger->liveRepairTotal;
            return $row;
        })->values();

        return response()->json([
            'success' => true,
            'data' => $data,
            'meta' => $this->paginationMeta($ledgers),
            'openingBalance' => $openingBalance,
            'stockBreakdown' => $stockBreakdown,
        ]);
    }

    /**
     * Get single ledger entry
     */
    public function show(Request $request, StockLedger $stockLedger): JsonResponse
    {
        $this->ensureCompanyMatch($stockLedger->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($stockLedger->sectorId);

        $stockLedger->load([
            'product',
            'sector',
            'stock',
            'vendor',
            'customer',
            'department',
            'project',
            'creator'
        ]);

        return response()->json([
            'success' => true,
            'data' => new StockLedgerResource($stockLedger),
        ]);
    }

    /**
     * Get ledger by product
     */
    public function getByProduct(Request $request, Product $product): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->ensureCompanyMatch($product->companyId, $companyId);

        $filters = $this->mergeEffectiveSectorIdsIntoFilters([
            'companyId' => $companyId,
            'sectorId' => $request->input('sectorId'),
            'transactionType' => $request->input('transactionType'),
            'startDate' => $request->input('startDate'),
            'endDate' => $request->input('endDate'),
            'batchNo' => $request->input('batchNo'),
        ], $request);

        $ledgers = $this->ledgerService->getByProduct($product->id, array_filter($filters, fn ($value) => $value !== null && $value !== ''));

        return response()->json([
            'success' => true,
            'data' => StockLedgerResource::collection($ledgers),
        ]);
    }

    /**
     * Get ledger by sector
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
            ]);
        }

        $filters = [
            'companyId' => $companyId,
            'productId' => $request->input('productId'),
            'transactionType' => $request->input('transactionType'),
            'startDate' => $request->input('startDate'),
            'endDate' => $request->input('endDate'),
        ];

        $ledgers = $this->ledgerService->getBySector($sector->id, array_filter($filters));

        return response()->json([
            'success' => true,
            'data' => StockLedgerResource::collection($ledgers),
        ]);
    }

    /**
     * Get ledger by document
     */
    public function getByDocument(Request $request): JsonResponse
    {
        $request->validate([
            'documentType' => 'required|string',
            'documentId' => 'required|integer',
        ]);

        $companyId = $this->resolveCompanyId($request);

        $ledgers = $this->ledgerService->getByDocument(
            $request->documentType,
            $request->documentId,
            ['companyId' => $companyId]
        );

        $managed = $this->resolveManagedSectorIds();
        if ($managed !== null) {
            $ledgers = $ledgers->filter(
                fn ($entry) => in_array((int) $entry->sectorId, $managed, true)
            )->values();
        }

        return response()->json([
            'success' => true,
            'data' => StockLedgerResource::collection($ledgers),
        ]);
    }

    /**
     * Get daily movements summary
     */
    public function dailyMovements(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $filters = $this->mergeEffectiveSectorIdsIntoFilters([
            'companyId' => $companyId,
            'sectorId' => $request->input('sectorId'),
            'transactionType' => $request->input('transactionType'),
            'startDate' => $request->input('startDate', now()->subDays(30)->toDateString()),
            'endDate' => $request->input('endDate', now()->toDateString()),
        ], $request);

        $movements = $this->ledgerService->getDailyMovements($filters);

        return response()->json([
            'success' => true,
            'data' => $movements,
        ]);
    }

    /**
     * Export ledger data
     */
    public function export(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        if ($request->filled('productId')) {
            $this->ensureCompanyMatch(Product::query()->findOrFail($request->input('productId'))->companyId, $companyId);
        }

        $filters = $this->mergeEffectiveSectorIdsIntoFilters([
            'companyId' => $companyId,
            'productId' => $request->input('productId'),
            'sectorId' => $request->input('sectorId'),
            'transactionType' => $request->input('transactionType'),
            'startDate' => $request->input('startDate'),
            'endDate' => $request->input('endDate'),
        ], $request);

        $data = $this->ledgerService->exportLedger($filters);

        return response()->json([
            'success' => true,
            'data' => $data,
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
}