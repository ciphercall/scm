<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\ValidatesStockReturnDestination;
use App\Http\Controllers\Controller;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockTransfer;
use App\Services\QuarantineService;
use App\Services\QuarantineSourceDisplayResolver;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class QuarantineController extends Controller
{
    use ValidatesStockReturnDestination;
    use SectorFilter;

    private const SOURCE_VALUES = [
        'production',
        'receiving',
        'stock_check',
        'customer_return',
        'qc_failed',
        'other',
        'stock_good',
        // 'stock_used' intentionally removed: used stock is always custodied
        // (stockPool = in_custody) and can never be quarantined from available
        // stock. QuarantineService still rejects it for legacy entries.
        'sector',
        'department',
        'employee',
        'vehicle',
        'project',
        'flock',
        // Legacy alias accepted on write until clients migrate; stored as vehicle via service normalize if needed
        'transport_vehicle',
    ];

    public const ENTITY_SOURCE_VALUES = [
        'sector',
        'department',
        'employee',
        'vehicle',
        'project',
        'flock',
        'transport_vehicle',
    ];

    private const PRODUCT_CONDITION_VALUES = [
        'good-intact',
        'good-used',
        'used',
        'damaged',
        'defective',
        'expired',
        'contaminated',
        'suspected',
        'other',
    ];

    private const ENTRY_COLUMNS = [
        'id', 'entryNo', 'companyId', 'sectorId', 'quarantineSectorId', 'entryDate', 'source', 'sourceReference',
        'sourceType', 'sourceId', 'totalItems', 'totalQty', 'totalValue', 'reason', 'description','stockMoved',
        'status', 'remarks', 'reviewedBy', 'reviewedAt', 'createdBy', 'created_at', 'updated_at',
        'deleted_at',
    ];

    private const PRODUCT_TYPE_VALUES = [
    'Iron',
    'Hard Pipe',
    'Plastic Botol',
    'Tin + sheet',
    'Plastic Drum (30 Ltr)',
    'Cartoon',
    'Reject Mobil',
    'Vehicle Tyre',
    'Polithin pipe',
    'Plastic Drum (25-30 Ltr)',
    'Tin+sheet',
    'Gi Net+Sheet',
    'Nest box pad',
    'Plastic',
    'Tin+GI net',
    'Reject Polythin Pipe',
    'GI Net',
    'Machine water tray',
    'Eggs Caret',
    'Paper',
    'Gunny Bag-01 no',
    'Gunny Bag-02 no',
    'Gunny Bag-03 no',
    'Plastic Bag',
    'Wastage Feed',
    'Tin-Sheet',
    'Sheet/Teen',
    'Dia',
    'A/c',
    'Piston',
    'Liner',
    'Wastage Motor',
    'Copper Wire',
    'Shoe',
    'Pick up Tire',
    'Battery',
    'Filter',
    'Burnable Wastage',
    'Plastic Container (30 Ltr)',

    // Additional graded bag types
    'Plastic Bag - A',
    'Plastic Bag - B',
    'Plastic Bag - C',
    'Jute Bag - A',
    'Jute Bag - B',
    'Jute Bag - C',
];

    public function __construct(
        private QuarantineService $service,
        private QuarantineSourceDisplayResolver $sourceDisplayResolver
    ) {}

    /* ---------- list ---------- */

    public function index(Request $request): JsonResponse
    {
        $query = QuarantineEntry::query()
            ->select(self::ENTRY_COLUMNS)
            ->with([
                'company:id,nameEn',
                'sector:id,name',
                'quarantineSector:id,name',
                'creator:id,name',
                'reviewer:id,name',
            ])
            ->withCount('items')
            ->withExists(['stockTransfers as replacement_transfer_sent'])
            ->orderByDesc('created_at');

        if ($request->boolean('withItems')) {
            $query->with([
                'items.product:id,productName,productId',
                'items.decider:id,name',
                'items.unit:id,name',
            ]);
        }

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('entryNo', 'ilike', "%{$search}%")
                  ->orWhere('reason', 'ilike', "%{$search}%")
                  ->orWhere('source', 'ilike', "%{$search}%")
                  ->orWhere('sourceReference', 'ilike', "%{$search}%")
                  ->orWhere('description', 'ilike', "%{$search}%")
                  ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
                  ->orWhereHas('quarantineSector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
                  ->orWhereHas('creator', fn ($userQuery) => $userQuery->where('name', 'ilike', "%{$search}%"))
                  ->orWhereHas('items.product', function ($productQuery) use ($search) {
                      $productQuery->where('productName', 'ilike', "%{$search}%")
                          ->orWhere('productId', 'ilike', "%{$search}%");
                  });
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        if ($companyId = $request->input('companyId')) {
            $query->where('companyId', $companyId);
        }

        if ($source = $request->input('source')) {
            $query->where('source', $source);
        }

        if ($request->boolean('repairable')) {
            $ids = app(\App\Services\RepairOrderService::class) // adjust namespace
                ->repairableQuarantineEntryIds($request->integer('excludingRepairOrderId') ?: null);

            $query->where('status', '!=', 'cancelled')->whereIn('id', $ids);
        }

        if ($request->filled('sourceId')) {
            $sourceId = (int) $request->input('sourceId');

            if (in_array($source, ['vehicle', 'transport_vehicle'], true)) {
                // The frontend sends the EXTERNAL transport-API vehicle id
                // here, but QuarantineEntry.sourceId stores the LOCAL
                // vehicles.id (see TransportVehicleEnsureService::ensure()).
                // Resolve external -> local via vehicles.externalTransportId,
                // scoped to the company the given sectorId belongs to.
                $vehicleCompanyId = $request->input('companyId');

                if (!$vehicleCompanyId && ($sectorId = $request->input('sectorId'))) {
                    $vehicleCompanyId = Sector::query()->find($sectorId)?->companyId;
                }

                $localVehicleId = \App\Models\Vehicle::query()
                    ->where('externalTransportId', $sourceId)
                    ->when($vehicleCompanyId, fn ($q) => $q->where('companyId', $vehicleCompanyId))
                    ->value('id');

                // -1 guarantees an empty result instead of accidentally
                // matching an unrelated row when resolution fails.
                $query->where('sourceId', $localVehicleId ?? -1);
            } else {
                $query->where('sourceId', $sourceId);
            }
        }

        $this->applyBidirectionalSectorFilters(
            $query,
            $request,
            'sectorId',
            'quarantineSectorId',
            'sectorId',
            'quarantineSectorId',
            true,
            false
        );

        $this->applyDateRangeFilter($request, $query, 'entryDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

$excludeTransferred = $request->boolean('excludeTransferred');

if ($excludeTransferred) {
    $query->whereNotIn('id', function ($subQuery) {
        $subQuery->select('quarantineId')
            ->from('stock_transfers')
            ->whereNotNull('quarantineId');
    });
}

// Item-level "not transferred yet" filter (Stock Transfer -> Recheck
// Reference). Unlike `excludeTransferred`, which hides an entry as soon as ANY
// transfer exists for it, this keeps the entry visible while at least one of
// its items has no live (non-cancelled) transfer line. Items that already
// went out are flagged `transferred` on the payload instead of disappearing.
if ($request->boolean('excludeFullyTransferred')) {
    $takenItemIds = $this->service->transferredQuarantineItemIds(
        $request->integer('excludingTransferId') ?: null // edit mode keeps its own lines
    );

    // Keep the entry only while it still has an item that can actually go out:
    // flagged Transferable = Yes AND not already on a live transfer.
    $query->whereHas('items', fn ($q) => $q
        ->where('isTransferAble', 'Yes')
        ->whereNotIn('id', $takenItemIds));
}

if ($request->boolean('excludeRepaired')) {
    $excludingRepairOrderId = $request->integer('excludingRepairOrderId'); // edit mode keeps its own source entry

    $query->whereNotIn('id', function ($sub) use ($excludingRepairOrderId) {
        $sub->select('quarantineEntryId')
            ->from('repair_orders')   // your actual table name
            ->whereNotNull('quarantineEntryId')
            ->whereNull('deleted_at')
            ->whereIn('status', ['approved', 'in_repair', 'completed', 'returned_to_stock', 'failed'])
            ->when($excludingRepairOrderId, fn ($q) => $q->where('id', '!=', $excludingRepairOrderId));
    });
}

        //  Scrape sale exclude 

        $excludeScrapSaled = $request->boolean('excludeScrapSaled');

        if ($excludeScrapSaled) {
            $excludingSaleId = $request->integer('excludingSaleId'); // so editing a sale doesn't hide its own entries

            $usedEntryIds = \App\Models\ScrapSale::query()
                ->whereNotIn('status', ['cancelled'])
                ->when($excludingSaleId, fn ($q) => $q->whereKeyNot($excludingSaleId))
                ->get(['id', 'quarantineEntryIds'])
                ->flatMap(fn ($sale) => $sale->quarantineEntryIds ?? [])
                ->unique()
                ->values()
                ->all();

            if ($usedEntryIds) {
                $query->whereNotIn('id', $usedEntryIds);
            }
        }

        if ($request->boolean('excludeWasted')) {
            $excludingWastageId = $request->integer('excludingWastageId'); // keeps a wastage's own entries visible when editing it

            $wastedEntryIds = \App\Models\Wastage::query()
                ->whereNotIn('status', ['cancelled'])
                ->when($excludingWastageId, fn ($q) => $q->whereKeyNot($excludingWastageId))
                ->get(['id', 'quarantineEntryIds', 'referenceType', 'referenceId'])
                ->flatMap(function ($wastage) {
                    $ids = collect($wastage->quarantineEntryIds ?? []);

                    if ($wastage->referenceType === QuarantineEntry::class && $wastage->referenceId) {
                        $ids->push($wastage->referenceId);
                    }

                    return $ids;
                })
                ->filter()
                ->unique()
                ->values()
                ->all();

            if ($wastedEntryIds) {
                $query->whereNotIn('id', $wastedEntryIds);
            }
        }

        



        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $data  = $query->paginate($limit);

        $this->sourceDisplayResolver->apply($data->items());
        $this->service->attachTransferState(
            $data->items(),
            $request->integer('excludingTransferId') ?: null
        );

        return response()->json([
            'data' => $data->items(),
            'meta'  => $this->paginationMeta($data),
        ]);
    }

    /* ---------- show ---------- */

    public function show(Request $request, QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $quarantineEntry->load([
            'company', 'sector', 'quarantineSector', 'creator', 'reviewer',
            'items.product', 'items.stock',  'items.unit','items.decider',
            'returnItems.returnSector', 'returnItems.quarantineItem.product',
            'repairOrders', 'scrapSales',
        ]);
        $quarantineEntry->loadExists(['stockTransfers as replacement_transfer_sent']);
        $this->sourceDisplayResolver->apply([$quarantineEntry]);
        $this->service->attachTransferState([$quarantineEntry], $request->integer('excludingTransferId') ?: null);

        return response()->json($quarantineEntry);
    }

    /* ---------- CRUD ---------- */

    public function store(Request $request): JsonResponse
    {
        $request->validate($this->entryValidationRules($request));

        $this->assertManagedSector($request->sectorId);

        $sector = Sector::findOrFail($request->sectorId);
        $companyId = $this->resolveCompanyId($request, $sector);

        $entry = $this->service->create(array_merge(
            $request->all(),
            ['companyId' => $companyId, 'createdBy' => auth()->id()],
        ));

        return response()->json($entry, 201);
    }

    public function update(Request $request, QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $request->validate([
            'source' => 'sometimes|in:' . implode(',', self::SOURCE_VALUES),
            'sectorId' => 'sometimes|exists:sectors,id',
            'sourceId' => 'nullable|integer',
            'sourceType' => 'nullable|string|max:191',
            'sourceReference' => 'nullable|string|max:255',
            'quarantineSectorId' => 'nullable|exists:sectors,id',
            'items.*.condition' => 'nullable|in:' . implode(',', self::PRODUCT_CONDITION_VALUES),
        ]);

        if ($request->filled('sectorId')) {
            $this->assertManagedSector($request->sectorId);
        }

        $entry = $this->service->update($quarantineEntry, $request->all());

        return response()->json($entry);
    }

    public function destroy(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $this->service->delete($quarantineEntry);

        return response()->json(['message' => 'Deleted.']);
    }

    /* ---------- item management ---------- */

    public function addItem(Request $request, QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $request->validate($this->itemValidationRules($quarantineEntry->source));

        $item = $this->service->addItem($quarantineEntry, $request->all());

        return response()->json($item, 201);
    }

    public function updateItem(Request $request, QuarantineEntry $quarantineEntry, QuarantineItem $item): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $request->validate($this->itemValidationRules($quarantineEntry->source));

        $updated = $this->service->updateItem($quarantineEntry, $item, $request->all());

        return response()->json($updated);
    }

    /**
     * Flip an item's Transferable flag (Yes/No) after the entry has left draft.
     * Used from the Stock Transfer form and the Recheck status-update (decide)
     * screens. Refused once the item is on a live transfer.
     */
    public function setItemTransferable(Request $request, QuarantineEntry $quarantineEntry, QuarantineItem $item): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $data = $request->validate([
            'isTransferAble' => 'required|in:Yes,No',
        ]);

        $updated = $this->service->setItemTransferable($quarantineEntry, $item, $data['isTransferAble']);

        return response()->json($updated);
    }

    public function removeItem(QuarantineEntry $quarantineEntry, QuarantineItem $item): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $this->service->removeItem($quarantineEntry, $item);

        return response()->json(['message' => 'Item removed.']);
    }

    /* ---------- workflow ---------- */

    public function submit(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $entry = $this->service->submit($quarantineEntry);

        return response()->json($entry);
    }

    public function startReview(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $entry = $this->service->startReview($quarantineEntry, auth()->id());

        return response()->json($entry);
    }

    public function submitAndStartReview(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $entry = $this->service->submitAndStartReview($quarantineEntry, auth()->id());

        return response()->json($entry);
    }


    public function decideItem(Request $request, QuarantineEntry $quarantineEntry, QuarantineItem $item): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $request->validate([
            'decision'    => 'required|in:repair,scrap,wastage,return_to_stock',
            'decisionQty' => 'nullable|numeric|gt:0',
            'serialNumbers' => ['sometimes', 'array'],
            'serialNumbers.*' => ['required', 'string', 'max:255', 'distinct'],

            'productType' => [
                'nullable',
                'string',
                Rule::in(self::PRODUCT_TYPE_VALUES),
                'required_if:decision,scrap,wastage',
            ],
        ]);

        $decided = $this->service->decideItem($quarantineEntry, $item, $request->all(), auth()->id());

        return response()->json($decided);
    }


    public function decideItemSplit(Request $request, QuarantineEntry $quarantineEntry, QuarantineItem $item)
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $data = $request->validate([
            'splits' => ['required', 'array', 'min:1'],
            'splits.*.decision' => ['required', 'string'],
            'splits.*.decisionQty' => ['required', 'numeric', 'gt:0'],
            'splits.*.decisionRemarks' => ['nullable', 'string'],
        ]);

        $item = $this->service->decideItemSplit($quarantineEntry, $item, $data['splits'], $request->user()->id);

        return response()->json($item);
    }

    public function returnToStock(Request $request, QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $payload = $this->validatedStockReturnPayload($request);

        $entry = $this->service->returnToStock(
            $quarantineEntry,
            $payload,
            (int) auth()->id()
        );

        return response()->json($entry);
    }

    public function returnHistory(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        return response()->json([
            'success' => true,
            'data' => $this->service->getReturnHistory($quarantineEntry),
        ]);
    }

    public function close(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $entry = $this->service->close($quarantineEntry);

        return response()->json($entry);
    }

    public function cancel(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $entry = $this->service->cancel($quarantineEntry);

        return response()->json($entry);
    }

    public function print(QuarantineEntry $quarantineEntry): JsonResponse
    {
        $this->assertQuarantineSectorAccess($quarantineEntry);

        $quarantineEntry->load(['company', 'sector', 'quarantineSector', 'items.product', 'creator', 'reviewer']);
        $this->sourceDisplayResolver->apply([$quarantineEntry]);

        return response()->json($quarantineEntry);
    }

    private function entryValidationRules(Request $request): array
    {
        $conditionRule = 'nullable|in:' . implode(',', self::PRODUCT_CONDITION_VALUES);

        $rules = [
            'sectorId'            => 'required|exists:sectors,id',
            'quarantineSectorId'  => 'nullable|exists:sectors,id',
            'entryDate'           => 'nullable|date',
            'source'              => 'required|in:' . implode(',', self::SOURCE_VALUES),
            'items'               => 'required|array|min:1',
            'items.*.productId'   => 'required|exists:products,id',
            'items.*.quantity'    => 'required|numeric|gt:0',
            'items.*.stockId'     => ['nullable', Rule::exists(Stock::class, 'id')],
            'items.*.condition'   => $conditionRule,
            'items.*.isTransferAble' => 'nullable|in:Yes,No',
        ];

        if ($this->isStockSource($request->input('source')) || $this->isEntitySource($request->input('source'))) {
            $rules['items.*.stockId'] = ['required', Rule::exists(Stock::class, 'id')];
        }

        return $rules;
    }

    private function itemValidationRules(?string $source): array
    {
        $rules = [
            'productId' => 'required|exists:products,id',
            'quantity'  => 'required|numeric|gt:0',
            'stockId'   => ['nullable', Rule::exists(Stock::class, 'id')],
            'condition' => 'nullable|in:' . implode(',', self::PRODUCT_CONDITION_VALUES),
            'isTransferAble' => 'nullable|in:Yes,No',
        ];

        if ($this->isStockSource($source) || $this->isEntitySource($source)) {
            $rules['stockId'] = ['required', Rule::exists(Stock::class, 'id')];
        }

        return $rules;
    }

    private function isStockSource(?string $source): bool
    {
        return in_array($source, ['stock_good', 'stock_used'], true);
    }

    private function isEntitySource(?string $source): bool
    {
        return in_array($source, self::ENTITY_SOURCE_VALUES, true);
    }

    private function isTransportVehicleSource(?string $source): bool
    {
        return in_array($source, ['vehicle', 'transport_vehicle'], true);
    }

    private function resolveCompanyId(Request $request, Sector $sector): int
    {
        if ($sector->companyId) {
            return (int) $sector->companyId;
        }

        $productIds = collect($request->input('items', []))
            ->pluck('productId')
            ->filter()
            ->map(fn ($productId) => (int) $productId)
            ->unique()
            ->values();

        $companyIds = Stock::query()
            ->where('sectorId', $sector->id)
            ->when($productIds->isNotEmpty(), fn ($query) => $query->whereIn('productId', $productIds->all()))
            ->whereNotNull('companyId')
            ->pluck('companyId')
            ->unique()
            ->values();

        if ($companyIds->count() === 1) {
            return (int) $companyIds->first();
        }

        throw ValidationException::withMessages([
            'sectorId' => [$companyIds->count() > 1
                ? 'The selected sector maps to multiple companies. Update the sector company assignment before creating quarantine entries.'
                : 'The selected sector is not linked to a company and no stock company could be resolved for the selected items.'
            ],
        ]);
    }

    private function assertQuarantineSectorAccess(QuarantineEntry $quarantineEntry): void
    {
        $this->assertDocumentTouchesManagedSectors([
            $quarantineEntry->sectorId,
            $quarantineEntry->quarantineSectorId,
        ]);
    }
}