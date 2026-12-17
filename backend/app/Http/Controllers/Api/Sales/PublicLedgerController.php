<?php

namespace App\Http\Controllers\Api\Sales;

use App\Http\Controllers\Controller;
use App\Models\StockLedger;
use App\Services\StockLedgerService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Public, read-only stock ledger for the sales software.
 *
 * Mirrors the main ledger's rules: rows that moved stock inside a
 * quarantine / recheck / repair pool are left out, so balances are
 * good + used stock only (same as the public stock API).
 * No vendor, customer, creator, cost or remarks fields are exposed.
 */
class PublicLedgerController extends Controller
{
    public function __construct(protected StockLedgerService $ledgerService)
    {
    }

    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $v = $request->validate([
            'companyId'       => 'nullable|integer',
            'sectorId'        => 'nullable|integer',
            'productId'       => 'nullable|integer',
            'categoryId'      => 'nullable|integer',
            'subCategoryId'   => 'nullable|integer',
            'sku'             => 'nullable|string|max:100',
            'stockId'         => 'nullable|integer',
            'transactionType' => 'nullable|string|max:255', // one, or comma separated
            'startDate'       => 'nullable|date',
            'endDate'         => 'nullable|date|after_or_equal:startDate',
            'referenceNo'     => 'nullable|string|max:100',
            'batchNo'         => 'nullable|string|max:100',
            'documentType'    => 'nullable|string|max:100',
            'documentId'      => 'nullable|integer',
            'search'          => 'nullable|string|max:100',
            'sort'            => 'nullable|in:asc,desc',
            'perPage'         => 'nullable|integer|min:1|max:200',
        ]);

        $table      = (new StockLedger())->getTable();
        $outPattern = StockLedgerService::OUT_OF_TOTAL_POOL_PATTERN;
        $outSl2     = $this->ledgerService->heldRowCondition('sl2', $outPattern);
        $outMain    = $this->ledgerService->heldRowCondition($table, $outPattern);

        $columns = [
            'id', 'referenceNo', 'productId', 'sectorId', 'companyId', 'stockId', 'transactionDate',
            'transactionType', 'documentType', 'documentId', 'inQty', 'outQty', 'uomId',
            'batchNo', 'lotNo', 'created_at',
        ];

        $query = StockLedger::query()
            ->select(array_map(fn ($c) => "{$table}.{$c}", $columns))
            // Running good + used balance up to THIS row, per product + sector.
            ->selectRaw(<<<SQL
                (
                    SELECT COALESCE(SUM(CASE WHEN {$outSl2} THEN 0
                                             ELSE COALESCE(sl2."inQty", 0) - COALESCE(sl2."outQty", 0) END), 0)
                    FROM "{$table}" sl2
                    WHERE sl2."productId" = "{$table}"."productId"
                      AND sl2."sectorId" = "{$table}"."sectorId"
                      AND (
                            sl2."transactionDate" < "{$table}"."transactionDate"
                            OR (sl2."transactionDate" = "{$table}"."transactionDate" AND sl2."id" <= "{$table}"."id")
                      )
                ) as "runningBalanceQty"
            SQL)
            ->with([
                'product:id,productId,productName',
                'sector:id,name',
                'unit:id,name',
            ])
            // Good stock only: never show quarantine / recheck / repair movements.
            ->whereRaw("NOT ({$outMain})");

        $query
            ->when(!empty($v['companyId']), fn ($q) => $q->where("{$table}.companyId", (int) $v['companyId']))
            ->when(!empty($v['sectorId']), fn ($q) => $q->where("{$table}.sectorId", (int) $v['sectorId']))
            ->when(!empty($v['productId']), fn ($q) => $q->where("{$table}.productId", (int) $v['productId']))
            ->when(!empty($v['stockId']), fn ($q) => $q->where("{$table}.stockId", (int) $v['stockId']))
            ->when(!empty($v['categoryId']), fn ($q) => $q->whereHas('product', fn ($p) => $p->where('categoryId', (int) $v['categoryId'])))
            ->when(!empty($v['subCategoryId']), fn ($q) => $q->whereHas('product', fn ($p) => $p->where('subCategoryId', (int) $v['subCategoryId'])))
            ->when(!empty($v['sku']), fn ($q) => $q->whereHas('product', fn ($p) => $p->where('productId', 'ilike', '%' . $this->like($v['sku']) . '%')))
            ->when(!empty($v['transactionType']), function ($q) use ($v, $table) {
                $types = array_filter(array_map('trim', explode(',', $v['transactionType'])));
                $q->whereIn("{$table}.transactionType", $types);
            })
            ->when(!empty($v['startDate']), fn ($q) => $q->where("{$table}.transactionDate", '>=', $v['startDate']))
            ->when(!empty($v['endDate']), fn ($q) => $q->where("{$table}.transactionDate", '<', Carbon::parse($v['endDate'])->addDay()->toDateString()))
            ->when(!empty($v['referenceNo']), fn ($q) => $q->where("{$table}.referenceNo", 'ilike', '%' . $this->like($v['referenceNo']) . '%'))
            ->when(!empty($v['batchNo']), fn ($q) => $q->where("{$table}.batchNo", $v['batchNo']))
            ->when(!empty($v['documentType']) && !empty($v['documentId']), fn ($q) => $q
                ->where("{$table}.documentType", $v['documentType'])
                ->where("{$table}.documentId", (int) $v['documentId']))
            ->when(!empty($v['search']), function ($q) use ($v, $table) {
                $s = '%' . $this->like($v['search']) . '%';
                $q->where(fn ($w) => $w
                    ->where("{$table}.referenceNo", 'ilike', $s)
                    ->orWhere("{$table}.documentType", 'ilike', $s)
                    ->orWhere("{$table}.transactionType", 'ilike', $s)
                    ->orWhereHas('product', fn ($p) => $p->where('productName', 'ilike', $s)->orWhere('productId', 'ilike', $s))
                    ->orWhereHas('sector', fn ($sec) => $sec->where('name', 'ilike', $s)));
            });

        // Opening balance (good + used) at startDate, same method the main ledger uses.
        $openingBalance = null;
        if (!empty($v['startDate'])) {
            $opening = $this->ledgerService->getOpeningBalance(
                !empty($v['productId']) ? (int) $v['productId'] : null,
                !empty($v['sectorId']) ? (int) $v['sectorId'] : null,
                null,
                $v['startDate'],
                !empty($v['companyId']) ? (int) $v['companyId'] : null
            );
            $openingBalance = [
                'balanceQty'    => (float) $opening['balanceQty'],
                'asOf'          => $opening['asOf'],
                'mixedProducts' => (bool) $opening['mixedProducts'],
            ];
        }

        $direction = $v['sort'] ?? 'desc';
        $page = $query
            ->orderBy("{$table}.transactionDate", $direction)
            ->orderBy("{$table}.id", $direction)
            ->paginate((int) ($v['perPage'] ?? 50));

        $data = $page->getCollection()->map(fn ($r) => [
            'ledgerId'        => $r->id,
            'referenceNo'     => $r->referenceNo,
            'transactionDate' => $r->transactionDate instanceof \DateTimeInterface
                ? $r->transactionDate->format('Y-m-d')
                : (string) $r->transactionDate,
            'transactionType' => $r->transactionType,
            'documentType'    => $r->documentType,
            'documentId'      => $r->documentId,
            'sector'          => ['id' => $r->sectorId, 'name' => $r->sector?->name],
            'product'         => ['id' => $r->productId, 'name' => $r->product?->productName, 'code' => $r->product?->productId],
            'stockId'         => $r->stockId,
            'batchNo'         => $r->batchNo,
            'lotNo'           => $r->lotNo,
            'uomId'           => $r->uomId,
            'unit'            => $r->unit?->name,
            'inQty'           => (float) $r->inQty,
            'outQty'          => (float) $r->outQty,
            'netQty'          => (float) $r->inQty - (float) $r->outQty,
            'balanceQty'      => (float) $r->runningBalanceQty,
            'createdAt'       => $r->created_at,
        ])->values();

        return $this->cors(response()->json([
            'success'        => true,
            'data'           => $data,
            'openingBalance' => $openingBalance,
            'meta'           => [
                'currentPage' => $page->currentPage(),
                'perPage'     => $page->perPage(),
                'total'       => $page->total(),
                'lastPage'    => $page->lastPage(),
            ],
        ], 200));
    }

    private function like(string $value): string
    {
        return addcslashes(trim($value), '\\%_');
    }

    private function cors($response)
    {
        return $response
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}