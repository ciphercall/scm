<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Sector;
use App\Models\SectorStockPolicy;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\StockLedger;
use App\Services\StockService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SectorStockController extends Controller
{
    use SectorFilter;

    public function __construct(private StockService $stockService) {}

    private function denyUnlessManagedSector(Sector $sector): ?JsonResponse
    {
        $managed = $this->resolveManagedSectorIds();
        if ($managed !== null && ! in_array((int) $sector->id, $managed, true)) {
            return response()->json([
                'success' => false,
                'message' => 'You do not have access to this sector.',
            ], 403);
        }

        return null;
    }

    public function overview(Request $request, Sector $sector): JsonResponse
    {
        if ($denied = $this->denyUnlessManagedSector($sector)) {
            return $denied;
        }

        $stocks = DB::table('stocks')
            ->where('sectorId', $sector->id)
            ->whereNull('deleted_at')
            ->where('quantity', '>', 0)
            ->selectRaw("
                COALESCE(SUM(quantity), 0) as total_qty,
                COALESCE(SUM(\"totalValue\"), 0) as total_value,
                COALESCE(SUM(CASE WHEN \"stockPool\" = 'available' AND \"stockCondition\" = 'good' THEN quantity ELSE 0 END), 0) as good_qty,
                -- used = custodied: every `used` row sits in the in_custody pool.
                COALESCE(SUM(CASE WHEN \"stockCondition\" = 'used' THEN quantity ELSE 0 END), 0) as used_qty,
                COALESCE(SUM(CASE WHEN \"stockPool\" = 'in_custody' THEN quantity ELSE 0 END), 0) as in_custody_qty,
                COALESCE(SUM(CASE WHEN \"stockPool\" = 'quarantine' THEN quantity ELSE 0 END), 0) as quarantine_qty,
                COALESCE(SUM(CASE WHEN \"stockPool\" = 'in_repair' THEN quantity ELSE 0 END), 0) as in_repair_qty,
                COALESCE(SUM(CASE WHEN \"stockPool\" = 'warranty_hold' THEN quantity ELSE 0 END), 0) as warranty_hold_qty,
                COALESCE(SUM(CASE WHEN \"stockPool\" = 'qc_failed' THEN quantity ELSE 0 END), 0) as qc_failed_qty
            ")
            ->first();

        $custodyOut = StockCustodyAssignment::query()
            ->where('sectorId', $sector->id)
            ->whereIn('status', ['active', 'partially_returned'])
            ->sum(DB::raw('"assignedQty" - "returnedQty"'));

        $lowStockCount = SectorStockPolicy::query()
            ->where('sectorId', $sector->id)
            ->where('isActive', true)
            ->get()
            ->filter(function ($policy) use ($sector) {
                $qty = (float) Stock::query()
                    ->where('sectorId', $sector->id)
                    ->where('productId', $policy->productId)
                    ->where('stockPool', Stock::POOL_AVAILABLE)
                    ->sum('availableQty');
                $min = $policy->minQty ?? $policy->reorderLevel;

                return $min !== null && $qty < (float) $min;
            })
            ->count();

        return response()->json([
            'success' => true,
            'data' => [
                'sector' => $sector->only(['id', 'name', 'salesPointName', 'storeType', 'isMainInventory']),
                'totalQty' => (float) ($stocks->total_qty ?? 0),
                'totalValue' => (float) ($stocks->total_value ?? 0),
                'goodQty' => (float) ($stocks->good_qty ?? 0),
                'usedQty' => (float) ($stocks->used_qty ?? 0),
                'quarantineQty' => (float) ($stocks->quarantine_qty ?? 0),
                'inRepairQty' => (float) ($stocks->in_repair_qty ?? 0),
                'warrantyHoldQty' => (float) ($stocks->warranty_hold_qty ?? 0),
                'qcFailedQty' => (float) ($stocks->qc_failed_qty ?? 0),
                'inCustodyQty' => (float) ($stocks->in_custody_qty ?? 0),
                'custodyOutQty' => (float) $custodyOut,
                'lowStockCount' => $lowStockCount,
            ],
        ]);
    }

    public function products(Request $request, Sector $sector): JsonResponse
    {
        if ($denied = $this->denyUnlessManagedSector($sector)) {
            return $denied;
        }

        // Default path is unchanged: StockController::currentSnapshot() is
        // built from the `stocks` table outward, so a product with no stock
        // row (or only zero-quantity rows) in this sector/pool simply never
        // appears. That's correct for the normal "what's on hand" view, so
        // we only switch to the products-outward query below when the
        // caller explicitly asks to see zero-stock lines too.
        if ($request->boolean('includeZeroStock')) {
            return $this->productsIncludingZeroStock($request, $sector);
        }

        $request->merge(['sectorId' => $sector->id]);

        return app(StockController::class)->currentSnapshot($request);
    }

    /**
     * "Current stock" for a sector, but starting from `products` instead of
     * `stocks`, so every product belonging to the sector's company shows a
     * line — 0 qty / 0 value when it has no stock row for the requested
     * pool in this sector. Response shape mirrors currentSnapshot() closely
     * enough that the existing frontend normalizer (normalizeCurrentSnapshotRecord)
     * handles it unchanged; each row additionally carries `hasStock` so the
     * UI can distinguish a real 0 from a normal line.
     *
     * NOTE: this assumes products are scoped to a sector purely via the
     * sector's companyId (`p."companyId" = sector.companyId`) — the same
     * assumption `stocks` rows already make. If products are instead
     * restricted to specific sectors through a mapping table, add that
     * join/filter here.
     */
    private function productsIncludingZeroStock(Request $request, Sector $sector): JsonResponse
    {
        $stockPool = $request->input('stockPool', 'available');
        $perPage = $this->resolvePaginationLimit($request, 100, 500);
        $page = max((int) $request->input('page', 1), 1);
        $search = trim((string) $request->input('search', ''));
        $search = $search !== '' ? $search : null;
        $batchNo = $request->filled('batchNo') ? $request->input('batchNo') : null;

        // Per-product totals for this sector + pool. Grouped down to one row
        // per product so the outer join below is 1:1 — batch-level detail
        // isn't preserved here, only the aggregate (this view answers
        // "does this product have stock in this sector?", not "which batch").
        $stockSub = DB::table('stocks as s')
            ->select('s.productId')
            ->selectRaw('MAX(s.id) as id')
            ->selectRaw('SUM(s.quantity) as qty')
            ->selectRaw('SUM(s."reservedQty") as "reservedQty"')
            ->selectRaw('SUM(s."availableQty") as "availableQty"')
            ->selectRaw('SUM(s."totalValue") as "totalValue"')
            ->selectRaw('SUM(COALESCE(s."bookValue", s."totalValue")) as "bookValue"')
            ->selectRaw('MAX(s."batchNo") as "batchNo"')
            ->selectRaw("MAX(CASE WHEN s.\"stockCondition\" = 'used' THEN 1 ELSE 0 END) as \"isUsed\"")
            ->whereNull('s.deleted_at')
            ->where('s.sectorId', $sector->id)
            ->when($stockPool !== 'all', fn ($q) => $q->where('s.stockPool', $stockPool))
            ->when($batchNo !== null, fn ($q) => $q->where('s.batchNo', $batchNo))
            ->groupBy('s.productId');

        $base = DB::table('products as p')
            ->leftJoinSub($stockSub, 'st', 'st.productId', '=', 'p.id')
            ->leftJoin('sub_categories as sub', 'sub.id', '=', 'p.subCategoryId')
            ->leftJoin('categories as cat', 'cat.id', '=', 'sub.categoryId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->where('p.companyId', $sector->companyId)
            ->when(
                $request->filled('categoryId'),
                fn ($q) => $q->where('cat.id', $request->categoryId)
            )
            ->when(
                $request->filled('subcategoryId'),
                fn ($q) => $q->where('sub.id', $request->subcategoryId)
            )
            ->when(
                $request->filled('productId'),
                fn ($q) => $q->where('p.id', $request->productId)
            )
            // A specific batch only ever exists on a stock row, so a product
            // with no stock can never match one — require the join to have
            // actually found a row instead of letting it fall back to 0.
            ->when(
                $batchNo !== null,
                fn ($q) => $q->whereNotNull('st.productId')
            )
            ->when($search !== null, function ($query) use ($search) {
                $term = "%{$search}%";
                $query->where(function ($sq) use ($term) {
                    $sq->whereRaw('p."productName" ilike ?', [$term])
                        ->orWhereRaw('p."productId" ilike ?', [$term]);
                });
            })
            ->selectRaw('p.id as "productId"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as sku')
            ->selectRaw('cat.id as "categoryId"')
            ->selectRaw('cat.name as "categoryName"')
            ->selectRaw('sub.id as "subcategoryId"')
            ->selectRaw('sub."subCategoryName" as "subcategoryName"')
            ->selectRaw('u.name as uom')
            ->selectRaw('st.id as id')
            ->selectRaw('? as "sectorId"', [$sector->id])
            ->selectRaw('COALESCE(st.qty, 0) as qty')
            ->selectRaw('COALESCE(st."reservedQty", 0) as "reservedQty"')
            ->selectRaw('COALESCE(st."availableQty", 0) as "availableQty"')
            ->selectRaw('COALESCE(st."totalValue", 0) as "totalValue"')
            ->selectRaw('COALESCE(st."bookValue", 0) as "bookValue"')
            ->selectRaw('st."batchNo" as "batchNo"')
            ->selectRaw('COALESCE(st."isUsed", 0) as "isUsed"')
            ->orderBy('cat.name')
            ->orderBy('sub.subCategoryName')
            ->orderBy('p.productName');

        $summaryRow = DB::query()->fromSub(clone $base, 'zero_stock_rows')->selectRaw('
            COUNT(*) as "rowCount",
            COALESCE(SUM(qty), 0) as "totalQty",
            COALESCE(SUM("reservedQty"), 0) as "totalReserved",
            COALESCE(SUM("availableQty"), 0) as "totalAvailable",
            COALESCE(SUM("totalValue"), 0) as "totalValue",
            COALESCE(SUM("bookValue"), 0) as "totalBookValue",
            COALESCE(SUM(CASE WHEN qty > 0 THEN 1 ELSE 0 END), 0) as "inStockCount"
        ')->first();

        $paginated = $base->paginate($perPage, ['*'], 'page', $page);

        $rows = collect($paginated->items())->map(function (object $row) use ($stockPool): array {
            $qty = (float) $row->qty;
            $totalValue = (float) $row->totalValue;

            return [
                'id' => $row->id ? (int) $row->id : null,
                'productId' => (int) $row->productId,
                'productName' => (string) $row->productName,
                'categoryId' => $row->categoryId ? (int) $row->categoryId : null,
                'categoryName' => $row->categoryName,
                'subcategoryId' => $row->subcategoryId ? (int) $row->subcategoryId : null,
                'subcategoryName' => $row->subcategoryName,
                'sku' => (string) $row->sku,
                'sectorId' => (int) $row->sectorId,
                'batchNo' => $row->batchNo,
                'qty' => $qty,
                'reservedQty' => (float) $row->reservedQty,
                'availableQty' => (float) $row->availableQty,
                'unitCost' => $qty > 0 ? round($totalValue / $qty, 2) : 0,
                'totalValue' => $totalValue,
                'unit' => (string) ($row->uom ?? ''),
                'bookValue' => (float) $row->bookValue,
                'stockCondition' => ((int) $row->isUsed) === 1 ? 'used' : 'good',
                'stockPool' => $stockPool === 'all' ? 'available' : $stockPool,
                // Lets the frontend tell "genuinely 0" apart from a normal
                // line without inferring it from qty alone.
                'hasStock' => $qty > 0,
            ];
        })->values();

        return response()->json([
            'success' => true,
            'data' => $rows,
            'summary' => [
                'rowCount' => (int) ($summaryRow->rowCount ?? 0),
                'skuCount' => (int) ($summaryRow->rowCount ?? 0),
                'sectorCount' => 1,
                'totalQty' => (float) ($summaryRow->totalQty ?? 0),
                'totalReserved' => (float) ($summaryRow->totalReserved ?? 0),
                'totalAvailable' => (float) ($summaryRow->totalAvailable ?? 0),
                'totalValue' => (float) ($summaryRow->totalValue ?? 0),
                'totalBookValue' => (float) ($summaryRow->totalBookValue ?? 0),
                'inStockCount' => (int) ($summaryRow->inStockCount ?? 0),
            ],
            'meta' => $this->paginationMeta($paginated),
        ]);
    }

    public function policies(Sector $sector): JsonResponse
    {
        if ($denied = $this->denyUnlessManagedSector($sector)) {
            return $denied;
        }

        $policies = SectorStockPolicy::query()
            ->where('sectorId', $sector->id)
            ->with(['product:id,productName,productId,reorderLevel,minQuantity'])
            ->orderBy('productId')
            ->get();

        return response()->json(['success' => true, 'data' => $policies]);
    }

    public function storePolicy(Request $request, Sector $sector): JsonResponse
    {
        if ($denied = $this->denyUnlessManagedSector($sector)) {
            return $denied;
        }

        $data = $request->validate([
            'productId' => 'required|exists:products,id',
            'companyId' => 'required|exists:companies,id',
            'minQty' => 'nullable|numeric|min:0',
            'maxQty' => 'nullable|numeric|min:0',
            'reorderLevel' => 'nullable|numeric|min:0',
            'safetyStock' => 'nullable|numeric|min:0',
            'isActive' => 'nullable|boolean',
            'remarks' => 'nullable|string',
        ]);

        $policy = SectorStockPolicy::query()->updateOrCreate(
            ['sectorId' => $sector->id, 'productId' => $data['productId']],
            array_merge($data, [
                'sectorId' => $sector->id,
                'updatedBy' => $request->user()->id,
            ])
        );

        return response()->json(['success' => true, 'data' => $policy->load('product')], 201);
    }

    public function updatePolicy(Request $request, SectorStockPolicy $policy): JsonResponse
    {
        $data = $request->validate([
            'minQty' => 'nullable|numeric|min:0',
            'maxQty' => 'nullable|numeric|min:0',
            'reorderLevel' => 'nullable|numeric|min:0',
            'safetyStock' => 'nullable|numeric|min:0',
            'isActive' => 'nullable|boolean',
            'remarks' => 'nullable|string',
        ]);

        $policy->update(array_merge($data, ['updatedBy' => $request->user()->id]));

        return response()->json(['success' => true, 'data' => $policy->fresh('product')]);
    }

    public function movements(Request $request, Sector $sector): JsonResponse
    {
        if ($denied = $this->denyUnlessManagedSector($sector)) {
            return $denied;
        }

        $entries = StockLedger::query()
            ->where('sectorId', $sector->id)
            ->with(['product:id,productName,productId'])
            ->orderByDesc('transactionDate')
            ->orderByDesc('id')
            ->limit($request->input('limit', 50))
            ->get();

        return response()->json(['success' => true, 'data' => $entries]);
    }

    public function adjust(Request $request, Sector $sector): JsonResponse
    {
        if ($denied = $this->denyUnlessManagedSector($sector)) {
            return $denied;
        }

        $data = $request->validate([
            'stockId' => 'required|exists:stocks,id',
            'quantity' => 'required|numeric',
            'remarks' => 'nullable|string',
        ]);

        $stock = Stock::query()->whereKey($data['stockId'])->where('sectorId', $sector->id)->firstOrFail();

        if ($data['quantity'] > 0) {
            $stock = $this->stockService->addStock([
                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,
                'companyId' => $stock->companyId,
                'stockId' => $stock->id,
                'quantity' => (float) $data['quantity'],
                'unitCost' => (float) $stock->unitCost,
                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,
                'stockCondition' => $stock->stockCondition,
                'stockPool' => $stock->stockPool,
                'transactionType' => 'adjustment_in',
                'referenceNo' => 'SECTOR-ADJ-' . $sector->id,
                'createdBy' => $request->user()->id,
                'remarks' => $data['remarks'] ?? null,
            ]);
        } else {
            $stock = $this->stockService->removeStock([
                'stockId' => $stock->id,
                'quantity' => abs((float) $data['quantity']),
                'transactionType' => 'adjustment_out',
                'referenceNo' => 'SECTOR-ADJ-' . $sector->id,
                'createdBy' => $request->user()->id,
                'remarks' => $data['remarks'] ?? null,
            ]);
        }

        return response()->json(['success' => true, 'data' => $stock]);
    }
}