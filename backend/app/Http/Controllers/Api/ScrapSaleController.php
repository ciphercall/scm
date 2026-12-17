<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\QuarantineEntry;
use App\Models\ScrapSale;
use App\Models\ScrapSaleItem;
use App\Services\ScrapSaleService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ScrapSaleController extends Controller
{
    use SectorFilter;
    private const SALE_COLUMNS = [
        'id', 'saleNo', 'companyId', 'disposalId', 'quarantineEntryId', 'quarantineEntryIds','buyerId',
        'buyerName', 'buyerContact', 'wastageDealerId', 'wastageDealerCode', 'saleDate', 'description', 'totalItems', 'totalQty',
        'totalAmount','saleTotalAmount', 'receivedAmount', 'pendingAmount', 'paymentStatus', 'status',
        'remarks', 'createdBy', 'created_at', 'updated_at', 'deleted_at',
    ];

    public function __construct(private ScrapSaleService $service) {}

    /* ---------- list ---------- */

    public function index(Request $request): JsonResponse
    {
        $query = ScrapSale::query()
            ->select(self::SALE_COLUMNS)
            ->with([
                'company:id,nameEn',
                'buyer:id,buyerCode,buyerName,contactPerson,phone,email,status',
                'quarantineEntry:id,entryNo,sectorId,quarantineSectorId',
                'creator:id,name',
                'items.product',
                'items.unit',
            ])
            ->withCount('items')
            ->withSum('returnItems as returnedQty', 'baseReturnQty')
            ->orderByDesc('created_at');

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('saleNo', 'ilike', "%{$search}%")
                  ->orWhere('description', 'ilike', "%{$search}%")
                  ->orWhere('buyerName', 'ilike', "%{$search}%")
                  ->orWhere('buyerContact', 'ilike', "%{$search}%")
                  ->orWhere('remarks', 'ilike', "%{$search}%")
                  ->orWhere('paymentStatus', 'ilike', "%{$search}%")
                  ->orWhere('status', 'ilike', "%{$search}%")
                  ->orWhereHas('buyer', function ($buyerQuery) use ($search) {
                      $buyerQuery->where('buyerName', 'ilike', "%{$search}%")
                          ->orWhere('buyerCode', 'ilike', "%{$search}%")
                          ->orWhere('phone', 'ilike', "%{$search}%")
                          ->orWhere('email', 'ilike', "%{$search}%");
                  })
                  ->orWhereHas('quarantineEntry', function ($entryQuery) use ($search) {
                      $entryQuery->where('entryNo', 'ilike', "%{$search}%");
                  })
                  ->orWhereHas('items.product', function ($productQuery) use ($search) {
                      $productQuery->where('productName', 'ilike', "%{$search}%")
                          ->orWhere('productId', 'ilike', "%{$search}%");
                  });
            });
        }

        if ($status = $request->input('status')) {
            // "returned" = closed by cancel & return, or any sale that has sent units back to stock.
            $status === 'returned'
                ? $query->where(fn ($q) => $q->where('status', 'returned')->orWhereHas('returnItems'))
                : $query->where('status', $status);
        }

        if ($companyId = $request->input('companyId')) {
            $query->where('companyId', $companyId);
        }

        if ($scrapBuyerId = $request->input('scrapBuyerId', $request->input('buyerId'))) {
            $query->where('buyerId', $scrapBuyerId);
        }

        $this->applyDateRangeFilter($request, $query, 'saleDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        $this->applyRelatedQuarantineTouchScope(
            $query,
            'quarantineEntry',
            $this->resolveEffectiveSectorIdsFromRequest($request)
        );

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $data  = $query->paginate($limit);
        $this->attachItemSourceSectors($data->getCollection());

        return response()->json([
            'data' => $data->items(),
            'meta'  => $this->paginationMeta($data),
        ]);
    }

    /* ---------- show ---------- */

    public function show(ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $scrapSale->load([
            'company', 'disposal', 'quarantineEntry.sector',
            'buyer', 'items.product', 'items.unit', 'items.disposalItem',
            'creator',
        ]);

        $this->attachItemSourceSectors(collect([$scrapSale]));
        // Scrap units on the linked quarantine entries that this sale is not selling.
        $scrapSale->setAttribute('returnableItems', $this->service->getReturnableItems($scrapSale)->values());

        return response()->json(['data' => $scrapSale]);
    }


    private function attachItemSourceSectors($sales): void
    {
        $ids = collect($sales)->flatMap(function ($sale) {
            $linked = $sale->quarantineEntryIds ?? [];
            if (is_string($linked)) {
                $linked = json_decode($linked, true) ?: [];
            }
            return array_merge(is_array($linked) ? $linked : [],
                $sale->quarantineEntryId ? [$sale->quarantineEntryId] : []);
        })->filter()->unique()->values();

        if ($ids->isEmpty()) return;

        $entries = QuarantineEntry::query()
            ->with('sector:id,name')
            ->whereIn('id', $ids->all())
            ->get(['id', 'entryNo', 'sectorId']);

        $byCode = $entries->keyBy(fn ($entry) => strtoupper((string) $entry->entryNo));
        $byId = $entries->keyBy('id');

        foreach ($sales as $sale) {
            $linked = $sale->quarantineEntryIds ?? [];
            if (is_string($linked)) $linked = json_decode($linked, true) ?: [];
            if (!is_array($linked)) $linked = [];
            if ($sale->quarantineEntryId) $linked[] = $sale->quarantineEntryId;
            $linked = array_values(array_unique(array_map('intval', $linked)));
            $allowed = array_fill_keys($linked, true);

            // These maps are useful to the React UI, even for older records.
            $sale->setAttribute('quarantineEntries', collect($linked)
                ->map(fn ($id) => $byId->get($id))
                ->filter()->map(fn ($entry) => [
                    'id' => $entry->id,
                    'entryNo' => $entry->entryNo,
                    'sectorId' => $entry->sectorId,
                    'sectorName' => $entry->sector?->name,
                ])->values()->all());

            foreach ($sale->items as $item) {
                $entry = null;
                if (preg_match('/QRN-[0-9]+/i', (string) $item->remarks, $matches)) {
                    $candidate = $byCode->get(strtoupper($matches[0]));
                    if ($candidate && isset($allowed[(int) $candidate->id])) $entry = $candidate;
                }
                if (!$entry && count($linked) === 1) $entry = $byId->get($linked[0]);
                $item->setAttribute('sourceSectorId', $entry?->sectorId);
                $item->setAttribute('sourceSectorName', $entry?->sector?->name);
                $item->setAttribute('quarantineEntryId', $entry?->id);
            }
        }
    }

    /* ---------- CRUD ---------- */

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'companyId'            => 'required|exists:companies,id',
            'quarantineEntryIds'   => 'required|array|min:1',
            'quarantineEntryIds.*' => 'exists:quarantine_entries,id',
            'saleDate'             => 'nullable|date',
            'scrapBuyerId'         => 'nullable|exists:scrap_buyers,id',
            'buyerId'              => 'nullable|exists:scrap_buyers,id',
            'buyerName'            => 'nullable|string|max:255',
            'buyerContact'         => 'nullable|string|max:255',
            'wastageDealerId'      => 'nullable|integer',
            'wastageDealerCode'    => 'nullable|string|max:100',
            'saleTotalAmount'      => 'required|numeric|gte:0',
            'description'          => 'nullable|string',
            'remarks'              => 'nullable|string',
            'items'                => 'required|array|min:1',
            'items.*.productId'    => 'required|exists:products,id',
            'items.*.quantity'     => 'required|numeric|gt:0',
            'items.*.unitPrice'    => 'required|numeric|gte:0',
        ]); 

        $this->assertQuarantinePickerAccess(
            array_map('intval', $request->input('quarantineEntryIds', []))
        );

        $this->assertEntriesAreSellable(array_map('intval', $request->input('quarantineEntryIds', [])));
        
        $sale = $this->service->create(array_merge(
            $request->all(),
            ['createdBy' => auth()->id()],
        ));

        return response()->json($sale, 201);
    }

    public function createFromQuarantine(Request $request, QuarantineEntry $quarantine): JsonResponse
    {
        $request->validate([
            'scrapBuyerId' => 'nullable|exists:scrap_buyers,id',
            'buyerId'      => 'nullable|exists:scrap_buyers,id',
            'buyerName'    => 'nullable|string|max:255',
            'buyerContact' => 'nullable|string|max:255',
            'wastageDealerId'   => 'nullable|integer',
            'wastageDealerCode' => 'nullable|string|max:100',
            'saleDate'     => 'nullable|date',
            'description'  => 'nullable|string',
            'remarks'      => 'nullable|string',
        ]);

        $this->assertDocumentTouchesManagedSectors([
            $quarantine->sectorId,
            $quarantine->quarantineSectorId,
        ]);

        $sale = $this->service->createFromQuarantine($quarantine, array_merge(
            $request->all(),
            ['createdBy' => auth()->id()],
        ));

        return response()->json($sale, 201);
    }

    public function update(Request $request, ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $request->validate([
            'companyId'            => 'required|exists:companies,id',
            'quarantineEntryIds'   => 'required|array|min:1',
            'quarantineEntryIds.*' => 'exists:quarantine_entries,id',
            'saleDate'             => 'nullable|date',
            'scrapBuyerId'         => 'nullable|exists:scrap_buyers,id',
            'buyerId'              => 'nullable|exists:scrap_buyers,id',
            'buyerName'            => 'nullable|string|max:255',
            'buyerContact'         => 'nullable|string|max:255',
            'wastageDealerId'      => 'nullable|integer',
            'wastageDealerCode'    => 'nullable|string|max:100',
            'description'          => 'nullable|string',
            'remarks'              => 'nullable|string',
            'items'                => 'required|array|min:1',
            'items.*.productId'    => 'required|exists:products,id',
            'items.*.quantity'     => 'required|numeric|gt:0',
            'items.*.unitPrice'    => 'required|numeric|gte:0',
        ]);

        $sale = $this->service->update($scrapSale, $request->all());

        return response()->json($sale);
    }

    public function destroy(ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $this->service->delete($scrapSale);

        return response()->json(['message' => 'Deleted.']);
    }

    /* ---------- item management ---------- */

    public function addItem(Request $request, ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $request->validate([
            'productId' => 'required|exists:products,id',
            'quantity'  => 'required|numeric|gt:0',
            'unitPrice' => 'required|numeric|gte:0',
        ]);

        $item = $this->service->addItem($scrapSale, $request->all());

        return response()->json($item, 201);
    }

    public function updateItem(Request $request, ScrapSale $scrapSale, ScrapSaleItem $item): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $item = $this->service->updateItem($scrapSale, $item, $request->all());

        return response()->json($item);
    }

    public function removeItem(ScrapSale $scrapSale, ScrapSaleItem $item): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $this->service->removeItem($scrapSale, $item);

        return response()->json(['message' => 'Item removed.']);
    }

    /* ---------- workflow ---------- */

    public function confirm(ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $sale = $this->service->confirm($scrapSale);

        return response()->json($sale);
    }

    public function markDelivered(ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $sale = $this->service->markDelivered($scrapSale);

        return response()->json($sale);
    }

    public function recordPayment(Request $request, ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $request->validate([
            'amountReceived'     => 'required|numeric|gt:0',
            'paymentMethod'      => 'required|in:cash,bank,cheque',
            'paymentDate'        => 'required|date',
            'paymentReference'   => 'nullable|string|max:255',
            'bankId'             => 'nullable|exists:bank_lists,id',
            'revenueLedgerId'    => 'nullable|exists:account_ledger_name,id',
        ]);

        $sale = $this->service->recordPayment(
            $scrapSale,
            (float) $request->input('amountReceived'),
            auth()->id(),
            $request->only(['paymentMethod', 'paymentDate', 'paymentReference', 'bankId', 'revenueLedgerId'])
        );

        return response()->json($sale);
    }

    public function cancel(Request $request, ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        // returnToSource=false: just cancel. true: cancel and return the scrap units to source stock.
        $sale = $this->service->cancel(
            $scrapSale,
            $request->boolean('returnToSource'),
            auth()->id()
        );

        return response()->json($sale);
    }

    /**
     * Return the scrap units this sale is NOT selling (quarantine scrap qty - sale qty) to stock.
     * items[] is optional; without it every returnable unit goes back.
     */
    public function returnToStock(Request $request, ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $request->validate([
            'returnDestination'          => 'nullable|string',
            'mainSectorId'               => 'nullable|integer|exists:sectors,id',
            'items'                      => 'nullable|array',
            'items.*.quarantineItemId'   => 'required_with:items|integer',
            'items.*.returnQty'          => 'required_with:items|numeric|gt:0',
            'items.*.returnDestination'  => 'nullable|string',
            'items.*.mainSectorId'       => 'nullable|integer|exists:sectors,id',
            'items.*.remarks'            => 'nullable|string|max:255',
        ]);

        $sale = $this->service->returnToStock(
            $scrapSale,
            $request->all(),
            (int) auth()->id()
        );

        return response()->json(['data' => $sale]);
    }

    public function returnHistory(ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        return response()->json(['data' => $this->service->getReturnHistory($scrapSale)]);
    }

    public function print(ScrapSale $scrapSale): JsonResponse
    {
        $this->assertScrapSaleSectorAccess($scrapSale);

        $scrapSale->load(['company', 'quarantineEntry', 'buyer', 'items.product','items.unit', 'creator']);

        return response()->json(['data' => $scrapSale]);
    }

    private function assertScrapSaleSectorAccess(ScrapSale $scrapSale): void
    {
        $entry = $scrapSale->relationLoaded('quarantineEntry')
            ? $scrapSale->quarantineEntry
            : $scrapSale->quarantineEntry()->first(['id', 'sectorId', 'quarantineSectorId']);

        $this->assertDocumentTouchesManagedSectors([
            $entry?->sectorId,
            $entry?->quarantineSectorId,
        ]);
    }

    private function assertQuarantinePickerAccess(array $quarantineEntryIds): void
{
    if (empty($quarantineEntryIds)) {
        return;
    }

    $entries = QuarantineEntry::query()
        ->whereIn('id', $quarantineEntryIds)
        ->get(['id', 'sectorId', 'quarantineSectorId']);

    foreach ($entries as $entry) {
        $this->assertDocumentTouchesManagedSectors([
            $entry->sectorId,
            $entry->quarantineSectorId,
        ]);
    }
}

    private function assertEntriesBelongToCompany(array $entryIds, int $companyId): void
    {
        $mismatch = QuarantineEntry::query()
            ->whereIn('id', $entryIds)
            ->where('companyId', '!=', $companyId)
            ->exists();

        abort_if($mismatch, 422, 'All quarantine entries must belong to the selected company.');
    }

    private function assertEntriesAreSellable(array $entryIds): void
{
    $cancelled = QuarantineEntry::query()
        ->whereIn('id', $entryIds)
        ->where('status', 'cancelled')   // adjust column/value to your model
        ->pluck('entryNo');

    if ($cancelled->isNotEmpty()) {
        throw ValidationException::withMessages([
            'quarantineEntryIds' => [
                'Cancelled quarantine entries cannot be sold: ' . $cancelled->implode(', ') . '.',
            ],
        ]);
    }
}
}