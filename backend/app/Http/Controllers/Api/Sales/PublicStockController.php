<?php

namespace App\Http\Controllers\Api\Sales;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Services\salesIntrigate\PublicStockService;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class PublicStockController extends Controller
{
    public function __construct(
        protected PublicStockService $service,
        protected StockService $stockService
    ) {
    }

    // ------------------------------------------------------------------
    // READ
    // ------------------------------------------------------------------

    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $filters = $this->validatedFilters($request);

        // Sales sees only good, sellable stock; callers cannot override this.
        $filters['stockPool']      = 'available';
        $filters['expired']        = 'exclude';
        $filters['stockCondition'] = 'good';

        // null sectorIds = no user/sector restriction
        $page = $this->service->getGoodStock($filters, null);

        $rows = collect($page->items())->map(fn ($item) => json_decode(json_encode($item), true));
        $conditions = $this->stockConditions($rows->pluck('stockId')->filter()->all());

        $data = $rows->map(function ($row) use ($conditions) {
            $row['stockCondition'] = $conditions[$row['stockId'] ?? null] ?? null;
            return $row;
        })->values();

        return $this->cors(response()->json([
            'data'    => $data,
            'summary' => $this->service->getGoodStockSummary($filters, null),
            'meta'    => [
                'currentPage' => $page->currentPage(),
                'perPage'     => $page->perPage(),
                'total'       => $page->total(),
                'lastPage'    => $page->lastPage(),
            ],
        ], 200));
    }

    public function sectors(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        return $this->cors(response()->json([
            'data' => $this->service->getAccessibleSectors(null),
        ], 200));
    }

    // ------------------------------------------------------------------
    // WRITE
    // ------------------------------------------------------------------

    /**
     * POST /public/stock/deduct   (sale_order | transfer_out)
     * All-or-nothing: deducts only when good, available, non-expired
     * quantity >= requested quantity. Without batchNo it allocates
     * earliest-expiry-first across batches.
     */
    public function deduct(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }
        if ($denied = $this->denyUnlessAuthorized($request)) {
            return $denied;
        }

        try {
            $v = $request->validate([
                'sectorId'        => 'required|integer|exists:sectors,id',
                'productId'       => 'required|integer|exists:products,id',
                'quantity'        => 'required|numeric|gt:0',
                'batchNo'         => 'nullable|string|max:100',
                'referenceNo'     => 'required|string|max:100',
                'transactionType' => 'required|in:sale_order,transfer_out',
                'transactionDate' => 'nullable|date',
                'salesUserId'     => 'required|string|max:100',
                'salesUserName'   => 'required|string|max:150',
                'remarks'         => 'nullable|string|max:250',
            ]);

            $type = $v['transactionType'];

            // Idempotency: a retry of the same document must not deduct twice.
            if ($this->alreadyProcessed($v['referenceNo'], $type)) {
                return $this->cors(response()->json([
                    'success'   => true,
                    'duplicate' => true,
                    'message'   => 'Already processed; nothing changed.',
                ], 200));
            }

            $qty       = (float) $v['quantity'];
            $createdBy = $this->integrationUserId();
            $remarks   = $this->salesRemarks($v, 'Sales software integration');

            $allocations = DB::transaction(function () use ($v, $qty, $type, $createdBy, $remarks) {
                $rows = Stock::query()
                    ->where('productId', $v['productId'])
                    ->where('sectorId', $v['sectorId'])
                    ->where('stockPool', Stock::POOL_AVAILABLE)
                    ->where('stockCondition', Stock::CONDITION_GOOD)
                    ->where('availableQty', '>', 0)
                    ->when(!empty($v['batchNo']), fn ($q) => $q->where('batchNo', $v['batchNo']))
                    ->where(fn ($q) => $q->whereNull('expiryDate')
                        ->orWhereDate('expiryDate', '>=', now()->toDateString()))
                    ->orderByRaw('"expiryDate" ASC NULLS LAST')
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                $total = (float) $rows->sum(fn ($r) => (float) $r->availableQty);

                if ($total < $qty) {
                    throw ValidationException::withMessages([
                        'quantity'     => ["Insufficient good stock. Available: {$total}, Requested: {$qty}"],
                        'availableQty' => [(string) $total],
                        'requestedQty' => [(string) $qty],
                    ]);
                }

                $remaining = $qty;
                $out = [];

                foreach ($rows as $row) {
                    if ($remaining <= 0) {
                        break;
                    }
                    $take = min($remaining, (float) $row->availableQty);

                    $after = $this->stockService->removeStock([
                        'stockId'          => $row->id,
                        'quantity'         => $take,
                        'referenceNo'      => $v['referenceNo'],
                        'transactionType'  => $type,
                        'transactionDate'  => $v['transactionDate'] ?? now(),
                        'remarks'          => $remarks,
                        'lastMovementType' => $type,
                        'createdBy'        => $createdBy,
                    ]);

                    $out[] = [
                        'stockId'      => $after->id,
                        'batchNo'      => $after->batchNo,
                        'expiryDate'   => $after->expiryDate,
                        'deductedQty'  => $take,
                        'remainingQty' => (float) $after->availableQty,
                    ];
                    $remaining -= $take;
                }

                return $out;
            });

            return $this->cors(response()->json([
                'success' => true,
                'message' => 'Stock deducted',
                'data'    => [
                    'referenceNo'   => $v['referenceNo'],
                    'productId'     => (int) $v['productId'],
                    'sectorId'      => (int) $v['sectorId'],
                    'totalDeducted' => $qty,
                    'allocations'   => $allocations,
                ],
            ], 200));
        } catch (ValidationException $e) {
            return $this->cors(response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors'  => $e->errors(),
            ], 422));
        } catch (\Throwable $e) {
            return $this->cors(response()->json(['success' => false, 'message' => $e->getMessage()], 422));
        }
    }

    /**
     * POST /public/stock/add   (sale_return | transfer_in)
     * Adds good stock into the available pool of one sector.
     */
    public function add(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }
        if ($denied = $this->denyUnlessAuthorized($request)) {
            return $denied;
        }

        try {
            $v = $request->validate([
                'sectorId'        => 'required|integer|exists:sectors,id',
                'productId'       => 'required|integer|exists:products,id',
                'quantity'        => 'required|numeric|gt:0',
                'unitCost'        => 'nullable|numeric|min:0',
                'uomId'           => 'nullable|integer',
                'batchNo'         => 'nullable|string|max:100',   // omitted => system generates one
                'lotNo'           => 'nullable|string|max:100',
                'manufactureDate' => 'nullable|date',
                'expiryDate'      => 'nullable|date',
                'referenceNo'     => 'required|string|max:100',
                'transactionType' => 'required|in:sale_return,transfer_in',
                'transactionDate' => 'nullable|date',
                'salesUserId'     => 'required|string|max:100',
                'salesUserName'   => 'required|string|max:150',
                'remarks'         => 'nullable|string|max:250',
            ]);

            $type = $v['transactionType'];

            if ($this->alreadyProcessed($v['referenceNo'], $type)) {
                return $this->cors(response()->json([
                    'success'   => true,
                    'duplicate' => true,
                    'message'   => 'Already processed; nothing changed.',
                ], 200));
            }

            $sector  = Sector::query()->findOrFail($v['sectorId']);
            $product = Product::query()->findOrFail($v['productId']);

            if ((int) $product->companyId !== (int) $sector->companyId) {
                throw ValidationException::withMessages([
                    'productId' => ["Product does not belong to the sector's company."],
                ]);
            }

            $stock = $this->stockService->addStock([
                'productId'       => $v['productId'],
                'sectorId'        => $v['sectorId'],
                'companyId'       => $sector->companyId,
                'quantity'        => $v['quantity'],
                'unitCost'        => $v['unitCost'] ?? null,   // null => reuse the stock row's existing cost
                'uomId'           => $v['uomId'] ?? null,
                'batchNo'         => $v['batchNo'] ?? null,
                'lotNo'           => $v['lotNo'] ?? null,
                'manufactureDate' => $v['manufactureDate'] ?? null,
                'expiryDate'      => $v['expiryDate'] ?? null,
                'stockCondition'  => Stock::CONDITION_GOOD,
                'stockPool'       => Stock::POOL_AVAILABLE,
                'referenceNo'     => $v['referenceNo'],
                'transactionType' => $type,
                'transactionDate' => $v['transactionDate'] ?? now(),
                'remarks'         => $this->salesRemarks($v, 'Sales software integration'),
                'createdBy'       => $this->integrationUserId(),
            ]);

            return $this->cors(response()->json([
                'success' => true,
                'message' => 'Stock added',
                'data'    => [
                    'referenceNo'  => $v['referenceNo'],
                    'stockId'      => $stock->id,
                    'productId'    => $stock->productId,
                    'sectorId'     => $stock->sectorId,
                    'batchNo'      => $stock->batchNo,
                    'expiryDate'   => $stock->expiryDate,
                    'addedQty'     => (float) $v['quantity'],
                    'availableQty' => (float) $stock->availableQty,
                ],
            ], 201));
        } catch (ValidationException $e) {
            return $this->cors(response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors'  => $e->errors(),
            ], 422));
        } catch (\Throwable $e) {
            return $this->cors(response()->json(['success' => false, 'message' => $e->getMessage()], 422));
        }
    }

    // ------------------------------------------------------------------
    // HELPERS
    // ------------------------------------------------------------------

    private function validatedFilters(Request $request): array
    {
        return $request->validate([
            'sectorId'       => 'nullable|integer',
            'productId'      => 'nullable|integer',
            'categoryId'     => 'nullable|integer',
            'subCategoryId'  => 'nullable|integer',
            'batchNo'        => 'nullable|string|max:100',
            'search'         => 'nullable|string|max:100',
            'stockDateFrom'  => 'nullable|date',
            'stockDateTo'    => 'nullable|date|after_or_equal:stockDateFrom',
            'expiryFrom'     => 'nullable|date',
            'expiryTo'       => 'nullable|date|after_or_equal:expiryFrom',
            'expiringInDays' => 'nullable|integer|min:1|max:3650',
            'perPage'        => 'nullable|integer|min:1|max:200',
        ]);
    }

    /** @return array<int|string, string|null> stockId => condition */
    private function stockConditions(array $stockIds): array
    {
        if (!$stockIds || !Schema::hasTable('stocks') || !Schema::hasColumn('stocks', 'stockCondition')) {
            return [];
        }

        return DB::table('stocks')->whereIn('id', $stockIds)->pluck('stockCondition', 'id')->all();
    }

    private function alreadyProcessed(string $referenceNo, string $type): bool
    {
        return StockLedger::query()
            ->where('referenceNo', $referenceNo)
            ->where('transactionType', $type)
            ->exists();
    }

    /** The SCM user stamped on ledger rows created through this API. */
    private function integrationUserId(): int
    {
        $id = config('services.integration.user_id');

        if (!is_numeric($id)) {
            throw ValidationException::withMessages([
                'server' => ['SCM_INTEGRATION_USER_ID is not configured.'],
            ]);
        }

        return (int) $id;
    }

    /** Appends the Sales software user to the ledger remarks. */
    private function salesRemarks(array $v, string $default): string
    {
        $base = trim((string) ($v['remarks'] ?? '')) ?: $default;

        return "{$base} | Sales user: {$v['salesUserName']} (#{$v['salesUserId']})";
    }

    /** Mutating public endpoints need a shared secret; returns a 401 response or null. */
    private function denyUnlessAuthorized(Request $request): JsonResponse|Response|null
    {
        $expected = (string) config('services.sales_integration.key');
        $given    = (string) $request->header('X-Api-Key', '');

        if ($expected === '' || !hash_equals($expected, $given)) {
            return $this->cors(response()->json(['success' => false, 'message' => 'Unauthorized'], 401));
        }

        return null;
    }

    private function cors($response)
    {
        return $response
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With, X-Api-Key, Idempotency-Key');
    }
}