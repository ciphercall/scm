<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MaterialIssue;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Category;
use App\Services\CustodyService;
use App\Services\Integration\TransportVehicleEnsureService;
use App\Traits\SectorFilter;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StockCustodyController extends Controller
{
    use SectorFilter;

    public function __construct(private CustodyService $custodyService) {}

    public function index(Request $request): JsonResponse
    {
        $query = StockCustodyAssignment::query()
            ->with(['product:id,productName,productId', 'sector:id,name', 'assignedByUser:id,name'])
            // Legacy `user`/`custody` rows display under `employee` — a
            // custodyType=employee filter must still match them.
            ->when($request->custodyType, function ($q) use ($request) {
                $type = $request->custodyType;
                if ($type === 'employee') {
                    return $q->whereIn('custodyType', ['employee', 'user', 'custody']);
                }

                return $q->where('custodyType', $type);
            })
            ->when($request->holderId, function ($q) use ($request) {
                // Vehicle custody may be keyed by the local vehicles.id or
                // the external transport id — accept both.
                if ($request->custodyType === 'vehicle') {
                    return $q->whereIn('custodyHolderId', app(TransportVehicleEnsureService::class)
                        ->custodyHolderIds((int) $request->holderId));
                }

                return $q->where('custodyHolderId', $request->holderId);
            })
            ->when($request->search, function ($q) use ($request) {
                $term = '%'.$request->search.'%';
                $q->where(function ($qq) use ($term) {
                    $qq->whereHas('product', fn ($p) => $p->where('productName', 'like', $term))
                        ->orWhereHas('sector', fn ($s) => $s->where('name', 'like', $term));
                });
            })
            ->when($request->productId, fn ($q) => $q->where('productId', $request->productId))
            ->when($request->companyId, fn ($q) => $q->where('companyId', $request->companyId))
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->orderByDesc('assignedAt');

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        $paginator = $query->paginate($request->input('per_page', 100));
        $this->attachVehicleNumbers($paginator);

        return response()->json([
            'success' => true,
            'data' => $paginator,
        ]);
    }

    public function show(StockCustodyAssignment $stockCustody): JsonResponse
    {
        $this->assertManagedSector($stockCustody->sectorId);

        return response()->json([
            'success' => true,
            'data' => $stockCustody->load(['product', 'sector', 'assignedByUser']),
        ]);
    }

    public function assign(Request $request): JsonResponse
    {
        $data = $request->validate([
            'custodyType' => 'required|in:user,vehicle,employee,department,project,flock,sector',
            'custodyHolderId' => 'required|integer',
            'stockId' => 'required|exists:stocks,id',
            'assignedQty' => 'required|numeric|min:0.0001',
            'uomId' => 'nullable|integer|exists:units,id',
            'expectedReturnAt' => 'nullable|date',
            'remarks' => 'nullable|string',
            'hybridSectorUsed' => 'nullable|boolean',
            'skipStockDeduction' => 'nullable|boolean',
        ]);

        $stock = Stock::query()->findOrFail($data['stockId']);
        $this->assertManagedSector($stock->sectorId);

        $data['assignedBy'] = $request->user()->id;

        $assignment = $this->custodyService->assign($data);

        return response()->json(['success' => true, 'data' => $assignment], 201);
    }

    public function update(Request $request, StockCustodyAssignment $stockCustody): JsonResponse
    {
        $this->assertManagedSector($stockCustody->sectorId);

        $data = $request->validate([
            'expectedReturnAt' => 'nullable|date',
            'remarks' => 'nullable|string',
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->custodyService->update($stockCustody, $data),
        ]);
    }

    public function returnQty(Request $request, StockCustodyAssignment $stockCustody): JsonResponse
    {
        $this->assertManagedSector($stockCustody->sectorId);

        $data = $request->validate([
            'returnQty' => 'required|numeric|min:0.0001',
            'returnSectorId' => 'nullable|exists:sectors,id',
            // Returned items are always restocked as `good`; `returnPool`
            // routes physically damaged/unusable returns into quarantine
            // instead of the available pool.
            'returnPool' => 'nullable|in:available,quarantine',
        ]);

        if (! empty($data['returnSectorId'])) {
            $this->assertManagedSector($data['returnSectorId']);
        }

        return response()->json([
            'success' => true,
            'data' => $this->custodyService->returnQty(
                $stockCustody,
                (float) $data['returnQty'],
                $data['returnSectorId'] ?? null,
                $request->user()->id,
                returnPool: $data['returnPool'] ?? null
            ),
        ]);
    }

    public function transfer(Request $request, StockCustodyAssignment $stockCustody): JsonResponse
    {
        $this->assertManagedSector($stockCustody->sectorId);

        $data = $request->validate([
            'custodyType' => 'required|in:user,vehicle,employee,department,project,flock,sector',
            'custodyHolderId' => 'required|integer',
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->custodyService->transferHolder(
                $stockCustody,
                $data['custodyType'],
                (int) $data['custodyHolderId'],
                $request->user()->id
            ),
        ]);
    }

    public function userStockSummary(User $user): JsonResponse
    {
        $query = StockCustodyAssignment::query()
            // Employee-targeted custody: new rows use `employee`; legacy rows
            // were written as `user`/`custody` and display as employee.
            ->whereIn('custodyType', ['employee', 'user', 'custody'])
            ->where('custodyHolderId', $user->id)
            ->whereIn('status', ['active', 'partially_returned'])
            ->with(['product:id,productName,productId', 'sector:id,name']);

        $this->applyManagedSectorScope($query);

        $assignments = $query->get();

        return response()->json([
            'success' => true,
            'data' => [
                'userId' => $user->id,
                'activeCount' => $assignments->count(),
                'totalAssignedQty' => $assignments->sum(fn ($a) => $a->balanceQty()),
                'items' => $assignments,
            ],
        ]);
    }


    public function userSummary(Request $request): JsonResponse
{
    $data = $request->validate([
        'dateFrom'   => 'nullable|date',
        'dateTo'     => 'nullable|date|after_or_equal:dateFrom',
        'userId'     => 'nullable|integer',
        'productId'  => 'nullable|integer',
        'categoryId' => 'nullable|integer',
        'includeInactive' => 'nullable|boolean',
        'per_page'   => 'nullable|integer|min:1|max:5000',
    ]);

    // Legacy `user`/`custody` rows display as employee, same as index().
    $base = StockCustodyAssignment::query()
        ->whereIn('custodyType', ['employee', 'user', 'custody'])
        ->when($request->companyId, fn ($q, $id) => $q->where('companyId', $id))
        ->when($data['dateFrom'] ?? null, fn ($q, $d) => $q->where('assignedAt', '>=', Carbon::parse($d)->startOfDay()))
        ->when($data['dateTo'] ?? null, fn ($q, $d) => $q->where('assignedAt', '<=', Carbon::parse($d)->endOfDay()))
                ->when($data['categoryId'] ?? null, fn ($q, $id) => $q->where('p.categoryId', $id))
       
        ->select('custodyHolderId', 'productId', 'sectorId', 'assignedQty', 'returnedQty', 'unitCost');

    $this->applyEffectiveSectorIds(
        $base,
        $this->resolveEffectiveSectorIdsFromRequest($request),
        'sectorId'
    );

       $filtered = DB::query()
        ->fromSub($base->toBase(), 'c')
        ->leftJoin('employees as e', 'e.id', '=', 'c.custodyHolderId')
        ->leftJoin('products as p', 'p.id', '=', 'c.productId')
        ->leftJoin('sectors as s', 's.id', '=', 'c.sectorId')
        ->when($data['userId'] ?? null, fn ($q, $id) => $q->where('c.custodyHolderId', $id))
        ->when($data['productId'] ?? null, fn ($q, $id) => $q->where('c.productId', $id))
        ->when($data['categoryId'] ?? null, fn ($q, $id) => $q->where('p.categoryId', $id))
        // default: hide stock held by inactive employees
        ->when(! $request->boolean('includeInactive'), fn ($q) =>
            $q->whereRaw('COALESCE(e."status", \'\') <> \'inactive\''));


    $grouped = $filtered
        ->selectRaw(
            'c."custodyHolderId" as "holderId",
            TRIM(CONCAT_WS(\' \', e."first_name", e."last_name")) as "holderName",
            e."emp_id" as "holderEmpId",
            c."productId", p."productName", p."categoryId",
            c."sectorId", s."name" as "sectorName",
            COUNT(*) as "entries",
            SUM(c."assignedQty") as "consumedQty",
            SUM(c."returnedQty") as "returnedQty",
            SUM(c."assignedQty" - c."returnedQty") as "balanceQty",
            SUM(c."assignedQty" * c."unitCost") as "consumedValue",
            SUM((c."assignedQty" - c."returnedQty") * c."unitCost") as "balanceValue"'
        )
        ->groupBy('c.custodyHolderId', 'e.first_name', 'e.last_name', 'e.emp_id',
                'c.productId', 'p.productName', 'p.categoryId', 'c.sectorId', 's.name');

  
    // Totals come from the same grouped rows, so cards always match the table.
    $totals = DB::query()
        ->fromSub(clone $grouped, 'g')
        ->selectRaw(
            'COALESCE(SUM(g."consumedQty"),0) as "totalConsumedQty",
             COALESCE(SUM(g."returnedQty"),0) as "totalReturnedQty",
             COALESCE(SUM(g."balanceQty"),0) as "totalBalanceQty",
             COALESCE(SUM(g."consumedValue"),0) as "totalConsumedValue",
             COALESCE(SUM(g."balanceValue"),0) as "totalBalanceValue"'
        )->first();

    $rows = $grouped
        ->orderBy('e.first_name')
        ->orderBy('p.productName')
        ->paginate($data['per_page'] ?? 25);

    return response()->json(['success' => true, 'data' => $rows, 'summary' => $totals]);


}

/** One call for the user, product and category dropdowns. */

    public function userFilterOptions(Request $request): JsonResponse
{
    $query = StockCustodyAssignment::query()
        ->whereIn('custodyType', ['employee', 'user', 'custody']);
    $this->applyManagedSectorScope($query);

    
    $holderQuery = clone $query;
    if ($request->filled('sectorId')) {
        $this->applyEffectiveSectorIds(
            $holderQuery,
            $this->resolveEffectiveSectorIdsFromRequest($request),
            'sectorId'
        );
    }

    $holderIds  = $holderQuery->distinct()->pluck('custodyHolderId');
    $productIds = (clone $query)->distinct()->pluck('productId');

       $employees = DB::table('employees')
        ->whereIn('id', $holderIds)
        ->when(! $request->boolean('includeInactive'), fn ($q) =>
            $q->where(fn ($w) => $w->whereNull('status')->orWhere('status', '!=', 'inactive')))
        ->get(['id', 'first_name', 'last_name', 'emp_id']);
    $products = DB::table('products')->whereIn('id', $productIds)
        ->orderBy('productName')->get(['id', 'productName', 'categoryId']);
    $categories = Category::query()
        ->whereIn('id', $products->pluck('categoryId')->filter()->unique())
        ->get();

    return response()->json([
        'success' => true,
        'data' => [
            'users' => $employees->map(fn ($e) => [
                    'value' => (string) $e->id,
                    'label' => trim("{$e->first_name} {$e->last_name}").($e->emp_id ? " ({$e->emp_id})" : ''),
                ])->values(),
            'products' => $products->map(fn ($p) => ['value' => (string) $p->id, 'label' => $p->productName])->values(),
            'categories' => $categories
                ->map(fn ($c) => ['value' => (string) $c->id, 'label' => $c->categoryName ?? $c->name ?? "Category {$c->id}"])
                ->sortBy('label', SORT_NATURAL | SORT_FLAG_CASE)
                ->values(),
        ],
    ]);
}

    /**
     * custodyHolderId is either vehicles.id or the external transport id,
     * so resolve in bulk (one query) and prefer a local-id match.
     */
    private const PERSONAL_USE_ISSUE_TYPE_ID = '38';

    public function vehicleCategoryOptions(): JsonResponse
{
    $query = StockCustodyAssignment::query()->where('custodyType', 'vehicle');
    $this->applyManagedSectorScope($query);

    $categoryIds = DB::table('products')
        ->whereIn('id', $query->distinct()->pluck('productId'))
        ->whereNotNull('categoryId')
        ->distinct()
        ->pluck('categoryId');

    // Eloquent keeps the soft-delete scope on `categories`
    $categories = Category::query()->whereIn('id', $categoryIds)->get();

    return response()->json([
        'success' => true,
        'data' => $categories
            ->map(fn ($c) => [
                'value' => (string) $c->id,
                'label' => $c->categoryName ?? $c->name ?? "Category {$c->id}",
            ])
            ->sortBy('label', SORT_NATURAL | SORT_FLAG_CASE)
            ->values(),
    ]);
}

    // vehicle used stock summary, grouped by vehicle and product, with totals

    public function vehicleSummary(Request $request): JsonResponse
    {
        $data = $request->validate([
            'dateFrom' => 'nullable|date',
            'dateTo' => 'nullable|date|after_or_equal:dateFrom',
            'usageType' => 'nullable|in:personal,vehicle',
            'problemTypeId' => 'nullable|integer',
            'productId' => 'nullable|integer',
            'categoryId' => 'nullable|integer',
            'vehicleId' => 'nullable|integer',
            'per_page' => 'nullable|integer|min:1|max:500',
        ]);

        // Resolve custodyHolderId -> local vehicles.id (material-issue rows hold the
        // EXTERNAL transport id, other sources hold the local id). Needs 1 binding.
        $vehicleSql = $this->vehicleResolverSql();

        $problemTypeSql = '(SELECT NULLIF(mi."problemType"::text, \'\') FROM material_issues mi
            WHERE mi."id" = stock_custody_assignments."sourceDocumentId"
            AND stock_custody_assignments."sourceDocumentType" = ?)';

        // Inner query: plain custody rows (sector scope + dates), no joins,
        // so the soft-delete and sector scopes behave exactly as in index().
        $base = StockCustodyAssignment::query()
            ->where('custodyType', 'vehicle')
            ->when($request->companyId, fn ($q, $id) => $q->where('companyId', $id))
            ->when($data['dateFrom'] ?? null, fn ($q, $d) => $q->where('assignedAt', '>=', Carbon::parse($d)->startOfDay()))
            ->when($data['dateTo'] ?? null, fn ($q, $d) => $q->where('assignedAt', '<=', Carbon::parse($d)->endOfDay()))
            ->selectRaw(
                'stock_custody_assignments."productId", stock_custody_assignments."sectorId",
                stock_custody_assignments."assignedQty",
                stock_custody_assignments."returnedQty", stock_custody_assignments."unitCost",
                '.$vehicleSql.' as "resolvedVehicleId", '.$problemTypeSql.' as "pt"',
                [MaterialIssue::class, MaterialIssue::class]
            );

        $this->applyEffectiveSectorIds(
            $base,
            $this->resolveEffectiveSectorIdsFromRequest($request),
            'sectorId'
        );

        $personal = '(c."pt" IS NOT NULL
            AND jsonb_array_length(c."pt"::jsonb) > 0
            AND NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements_text(c."pt"::jsonb) AS e(val)
                WHERE e.val <> \''.self::PERSONAL_USE_ISSUE_TYPE_ID.'\'
            ))';

        // Returns recorded through Material Return, grouped per (local vehicle, product).
        // An assignment's returnedQty is only bumped when the return line could be
        // matched back to its in-custody stock row. A line that cannot be matched
        // (e.g. it points at a pre-custody issue item) is restocked but never drains
        // the assignment, so the page would show "returned 0". Reading the accepted
        // return lines here keeps the page correct for those returns too.
        // Return lines store the EXTERNAL transport id (the vehicle dropdown value),
        // so resolve external first and fall back to the local id.
        $returnVehicleSql = '(COALESCE(
            (SELECT v2."id" FROM vehicles v2
              WHERE v2."externalTransportId" = mri."custodyHolderId"
                AND v2."companyId" = mr."companyId" LIMIT 1),
            (SELECT v1."id" FROM vehicles v1
              WHERE v1."id" = mri."custodyHolderId"
                AND v1."companyId" = mr."companyId" LIMIT 1)))';

        $returnsSub = DB::table('material_return_items as mri')
            ->join('material_returns as mr', 'mr.id', '=', 'mri.returnId')
            ->whereNull('mr.deleted_at')
            ->whereIn('mr.status', ['accepted', 'completed'])
            ->where('mri.status', 'restocked')
            ->where('mri.custodyType', 'vehicle')
            ->when($request->companyId, fn ($q, $id) => $q->where('mr.companyId', $id))
            ->when($data['dateFrom'] ?? null, fn ($q, $d) => $q->where('mr.returnDate', '>=', Carbon::parse($d)->startOfDay()))
            ->when($data['dateTo'] ?? null, fn ($q, $d) => $q->where('mr.returnDate', '<=', Carbon::parse($d)->endOfDay()))
            ->selectRaw($returnVehicleSql . ' as "vehicleId", mri."productId", SUM(mri."acceptedQty") as "retQty"')
            ->groupByRaw('1, 2');

        $filtered = DB::query()
            ->fromSub($base->toBase(), 'c')
            ->leftJoin('vehicles as v', 'v.id', '=', 'c.resolvedVehicleId')
            ->leftJoin('products as p', 'p.id', '=', 'c.productId')
            ->leftJoin('sectors as s', 's.id', '=', 'c.sectorId')
            // Only attaches return totals to vehicle/product rows that already exist
            // (and already passed the sector scope), so nothing new is introduced.
            ->leftJoinSub($returnsSub, 'r', function ($j) {
                $j->on('r.vehicleId', '=', 'c.resolvedVehicleId')
                    ->on('r.productId', '=', 'c.productId');
            })
            ->when($data['vehicleId'] ?? null, fn ($q, $id) => $q->where('c.resolvedVehicleId', $id))
            ->when($data['productId'] ?? null, fn ($q, $id) => $q->where('c.productId', $id))
            ->when($data['categoryId'] ?? null, fn ($q, $id) => $q->where('p.categoryId', $id))
            // jsonb_exists() instead of the ? operator, which PDO treats as a placeholder
            ->when($data['problemTypeId'] ?? null, fn ($q, $id) => $q->whereRaw('jsonb_exists(c.\"pt\"::jsonb, ?)', [(string) $id]))
            ->when($data['usageType'] ?? null, fn ($q, $t) => $q->whereRaw($t === 'personal' ? $personal : "NOT {$personal}"));

        // Returned = the larger of what the assignments say and what accepted return
        // lines say, so already-correct rows are unchanged and undrained returns show.
        $returnedExpr = 'GREATEST(SUM(c."returnedQty"), COALESCE(MAX(r."retQty"), 0))';
        $consumedValueExpr = 'SUM(c."assignedQty" * c."unitCost")';
        $avgCostExpr = '(' . $consumedValueExpr . ' / NULLIF(SUM(c."assignedQty"), 0))';

        $grouped = $filtered
            ->selectRaw(
                'c."resolvedVehicleId" as "vehicleId",
                COALESCE(v."vehicleNo", v."registrationNo") as "vehicleLabel",
                c."productId", p."productName", p."categoryId",
                c."sectorId", s."name" as "sectorName",
                CASE WHEN ' . $personal . ' THEN \'personal\' ELSE \'vehicle\' END as "usageType",
                COUNT(*) as "entries",
                SUM(c."assignedQty") as "consumedQty",
                ' . $returnedExpr . ' as "returnedQty",
                GREATEST(SUM(c."assignedQty") - ' . $returnedExpr . ', 0) as "balanceQty",
                ' . $consumedValueExpr . ' as "consumedValue",
                GREATEST(' . $consumedValueExpr . ' - ' . $returnedExpr . ' * COALESCE(' . $avgCostExpr . ', 0), 0) as "balanceValue"'
            )
            ->groupBy('c.resolvedVehicleId', 'v.vehicleNo', 'v.registrationNo',
                'c.productId', 'p.productName', 'p.categoryId',
                'c.sectorId', 's.name', 'usageType');

        // Totals are summed from the grouped rows so the joined return totals are
        // never counted twice.
        $totals = DB::query()
            ->fromSub(clone $grouped, 'g')
            ->selectRaw(
                'COALESCE(SUM(g."consumedQty"),0) as "totalConsumedQty",
                COALESCE(SUM(g."returnedQty"),0) as "totalReturnedQty",
                COALESCE(SUM(g."balanceQty"),0) as "totalBalanceQty",
                COALESCE(SUM(g."consumedValue"),0) as "totalConsumedValue",
                COALESCE(SUM(g."balanceValue"),0) as "totalBalanceValue"'
            )->first();

        $rows = $grouped
            ->orderBy('vehicleLabel')
            ->orderBy('p.productName')
            ->paginate($data['per_page'] ?? 25);

        return response()->json(['success' => true, 'data' => $rows, 'summary' => $totals]);
    }

    public function vehicleProductOptions(): JsonResponse
    {
        $query = StockCustodyAssignment::query()->where('custodyType', 'vehicle');
        $this->applyManagedSectorScope($query);

        $products = DB::table('products')
            ->whereIn('id', $query->distinct()->pluck('productId'))
            ->orderBy('productName')
            ->get(['id', 'productName']);

        return response()->json([
            'success' => true,
            'data' => $products->map(fn ($p) => [
                'value' => (string) $p->id,
                'label' => $p->productName,
            ])->values(),
        ]);
    }

    private function attachVehicleNumbers($paginator): void
    {
        $rows = collect($paginator->items())->where('custodyType', 'vehicle');
        if ($rows->isEmpty()) {
            return;
        }

        $holderIds = $rows->pluck('custodyHolderId')->unique()->values();

        $vehicles = Vehicle::query()
            ->where(fn ($q) => $q->whereIn('id', $holderIds)
                ->orWhereIn('externalTransportId', $holderIds))
            ->get(['id', 'companyId', 'externalTransportId', 'vehicleNo', 'registrationNo']);

        foreach ($rows as $row) {
            $sameCompany = $vehicles->where('companyId', $row->companyId);
            $isMaterialIssue = $row->sourceDocumentType === MaterialIssue::class;

            $byLocal = $sameCompany->firstWhere('id', $row->custodyHolderId);
            $byExternal = $sameCompany->firstWhere('externalTransportId', $row->custodyHolderId);
            $match = $isMaterialIssue ? ($byExternal ?? $byLocal) : ($byLocal ?? $byExternal);

            $row->setAttribute('vehicleNo', $match?->vehicleNo ?: $match?->registrationNo);
        }
    }

    /**
     * SQL that resolves stock_custody_assignments.custodyHolderId to a local
     * vehicles.id. Material-issue rows store the EXTERNAL transport id; all other
     * sources store the local vehicles.id. Needs ONE binding: MaterialIssue::class.
     */
    private function vehicleResolverSql(): string
    {
        return '(CASE WHEN stock_custody_assignments."sourceDocumentType" = ?
            THEN COALESCE(
                (SELECT v2."id" FROM vehicles v2
                  WHERE v2."externalTransportId" = stock_custody_assignments."custodyHolderId"
                    AND v2."companyId" = stock_custody_assignments."companyId" LIMIT 1),
                (SELECT v1."id" FROM vehicles v1
                  WHERE v1."id" = stock_custody_assignments."custodyHolderId"
                    AND v1."companyId" = stock_custody_assignments."companyId" LIMIT 1))
            ELSE COALESCE(
                (SELECT v1."id" FROM vehicles v1
                  WHERE v1."id" = stock_custody_assignments."custodyHolderId"
                    AND v1."companyId" = stock_custody_assignments."companyId" LIMIT 1),
                (SELECT v2."id" FROM vehicles v2
                  WHERE v2."externalTransportId" = stock_custody_assignments."custodyHolderId"
                    AND v2."companyId" = stock_custody_assignments."companyId" LIMIT 1))
        END)';
    }

    public function vehicleOptions(Request $request): JsonResponse
    {
        $query = StockCustodyAssignment::query()->where('custodyType', 'vehicle');
        $this->applyManagedSectorScope($query);

        $resolvedIds = $query
            ->selectRaw($this->vehicleResolverSql().' as "rid"', [MaterialIssue::class])
            ->pluck('rid')
            ->filter()
            ->unique()
            ->values();

        $vehicles = Vehicle::query()
            ->whereIn('id', $resolvedIds)
            ->orderBy('vehicleNo')
            ->get(['id', 'vehicleNo', 'registrationNo']);

        return response()->json([
            'success' => true,
            'data' => $vehicles->map(fn ($v) => [
                'value' => (string) $v->id,
                'label' => $v->vehicleNo ?: $v->registrationNo ?: "Vehicle {$v->id}",
            ])->values(),
        ]);
    }
}