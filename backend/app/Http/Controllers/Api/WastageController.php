<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\ValidatesStockReturnDestination;
use App\Http\Controllers\Controller;
use App\Models\QuarantineEntry;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\Wastage;
use App\Models\WastageItem;
use App\Models\WastageReturnItem;
use App\Services\WastageService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class WastageController extends Controller
{
    use SectorFilter;
    use ValidatesStockReturnDestination;

    private const WASTAGE_COLUMNS = [
        'id', 'wastageNo', 'companyId', 'sectorId', 'wastageDate', 'wastageType',
        'reason', 'description', 'referenceType', 'referenceId', 'quarantineEntryIds', 'sectorIds',
        'totalItems', 'totalQty', 'totalValue', 'responsibleUserId', 'departmentId', 
        'status', 'remarks', 'approvedBy', 'approvedAt', 'createdBy', 'created_at', 
        'updated_at', 'deleted_at',
    ]; 

    public function __construct(private WastageService $wastageService) {}

    // List all wastages
    public function index(Request $request): JsonResponse
    {
        $query = Wastage::query()
            ->select(self::WASTAGE_COLUMNS)
            ->addSelect([
                'primaryProductName' => WastageItem::query()
                    ->select('products.productName')
                    ->join('products', 'products.id', '=', 'wastage_items.productId')
                    ->whereColumn('wastage_items.wastageId', 'wastages.id')
                    ->orderBy('wastage_items.id')
                    ->limit(1),
                'primaryProductSku' => WastageItem::query()
                    ->select('products.productId')
                    ->join('products', 'products.id', '=', 'wastage_items.productId')
                    ->whereColumn('wastage_items.wastageId', 'wastages.id')
                    ->orderBy('wastage_items.id')
                    ->limit(1),
            ])
            ->with([
                'company:id,nameEn',
                'sector:id,name,salesPointName',
                'creator:id,name',
                'approvedByUser:id,name',
                'disposal:id,wastageId,disposalNo,status',
                'referenceQuarantineEntry:id,entryNo,sourceReference,sectorId',
                'items.product.unit',
            ])
            ->withCount('items');

        if ($request->search) {
            $search = $request->search;
            $query->where(function ($wastageQuery) use ($search) {
                $wastageQuery->where('wastageNo', 'ilike', "%{$search}%")
                    ->orWhere('wastageType', 'ilike', "%{$search}%")
                    ->orWhere('reason', 'ilike', "%{$search}%")
                    ->orWhere('description', 'ilike', "%{$search}%")
                    ->orWhere('remarks', 'ilike', "%{$search}%")
                    ->orWhereHas('sector', function ($sectorQuery) use ($search) {
                        $sectorQuery->where('name', 'ilike', "%{$search}%")
                            ->orWhere('salesPointName', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('creator', function ($creatorQuery) use ($search) {
                        $creatorQuery->where('name', 'ilike', "%{$search}%")
                            ->orWhere('email', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('referenceQuarantineEntry', function ($referenceQuery) use ($search) {
                        $referenceQuery->where('entryNo', 'ilike', "%{$search}%")
                            ->orWhere('sourceReference', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('items.product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    });
            });
        }

        if ($request->status) $query->where('status', $request->status);
        if ($request->companyId) $query->where('companyId', $request->companyId);
        if ($request->wastageType) $query->where('wastageType', $request->wastageType);

        $this->applyEffectiveSectorIds(
            $query,
            $this->resolveEffectiveSectorIdsFromRequest($request),
            'sectorId'
        );

        $this->applyDateRangeFilter($request, $query, 'wastageDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $wastages = $query->latest()->paginate($limit);

        $this->attachReferencedQuarantineEntries($wastages->items());

        return response()->json([
            'data' => $wastages->items(),
            'meta' => $this->paginationMeta($wastages),
        ], 200);
    }

    // Attach the name of every sector a wastage spans (sectorIds plus the primary
    // sectorId) so list/detail views can show all of them, not just the primary.
    private function attachReferencedSectors(array $wastages): void
    {
        $sectorIds = collect($wastages)
            ->flatMap(fn ($wastage) => collect($wastage->sectorIds ?? [])->push($wastage->sectorId))
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        if ($sectorIds->isEmpty()) {
            return;
        }

        $sectorsById = Sector::query()
            ->whereIn('id', $sectorIds)
            ->get(['id', 'name', 'salesPointName'])
            ->keyBy('id');

        foreach ($wastages as $wastage) {
            $ids = collect($wastage->sectorIds ?? [])->push($wastage->sectorId)
                ->filter()->map(fn ($id) => (int) $id)->unique()->values();

            // Primary sector first, then the rest in stored order.
            $wastage->setAttribute(
                'referencedSectors',
                $ids->map(fn ($id) => $sectorsById->get($id))->filter()->values()
            );
        }
    }

    // Attach every quarantine entry listed in quarantineEntryIds (not just the
    // single referenceId one) so the frontend can map each wastage item back
    // to the correct entry instead of assuming they all share one entry code.
    private function attachReferencedQuarantineEntries(array $wastages): void
    {
        $this->attachReferencedSectors($wastages);

        $allEntryIds = collect($wastages)
            ->flatMap(fn ($wastage) => $wastage->quarantineEntryIds ?? [])
            ->filter()
            ->unique()
            ->values();

        if ($allEntryIds->isEmpty()) {
            return;
        }

        $entriesById = QuarantineEntry::query()
            ->whereIn('id', $allEntryIds)
            ->select('id', 'entryNo', 'sectorId', 'sourceReference')
            ->with(['items:id,quarantineEntryId,productId,stockId,decision,decisionQty'])
            ->get()
            ->keyBy('id');

        foreach ($wastages as $wastage) {
            $entryIds = collect($wastage->quarantineEntryIds ?? []);

            $wastage->setAttribute(
                'referencedQuarantineEntries',
                $entryIds->map(fn ($id) => $entriesById->get($id))->filter()->values()
            );
        }
    }

    // Create wastage
    public function store(Request $request): JsonResponse
{
    $request->validate([
        'companyId'   => 'nullable|integer|exists:companies,id',
        'sectorId'    => 'required_without:sectorIds|nullable|exists:sectors,id',
        'sectorIds'   => 'required_without:sectorId|array|min:1',
        'sectorIds.*' => 'integer|exists:sectors,id',
        'wastageDate' => 'required|date', 
        'wastageType' => 'required|string', 
        'quarantineEntryIds' => 'nullable|array',
        'quarantineEntryIds.*' => 'integer|exists:quarantine_entries,id',
        'items' => 'nullable|array',
        'items.*.productId' => 'required|exists:products,id',
        'items.*.quantity' => 'required|numeric|min:0.0001',
        'items.*.quarantineCondition' => 'nullable|string', 
        'items.*.quarantineEntryId' => 'nullable|exists:quarantine_entries,id',
        'items.*.sectorId' => 'nullable|exists:sectors,id',
    ]);

    $sectorIds = collect($request->input('sectorIds', [$request->sectorId]))
    ->map(fn ($id) => (int) $id)->unique()->values();

    $sectorIds->each(fn ($id) => $this->assertManagedSector($id));

    $sectors = Sector::whereIn('id', $sectorIds)->get();
    $companyId = $this->resolveCompanyIdForSectors($request, $sectors);

    $wastage = $this->wastageService->create(array_merge($request->all(), [
        'companyId' => $companyId,
        'sectorId'  => $sectorIds->first(),   // primary
        'sectorIds' => $sectorIds->all(),
        'createdBy' => auth()->id(),
    ]));

    // Sync initial lines if provided in request
    if ($request->has('items') && is_array($request->items)) {
        foreach ($request->items as $itemData) {
            $this->wastageService->addItem($wastage, $itemData);
        }
    }

    return response()->json(['message' => 'Wastage created', 'data' => $wastage->load('items')], 201); 
}

    // Show wastage
    public function show(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $wastage->load(['company', 'disposal', 'items.product.unit', 'sector', 'creator', 'approvedByUser']);

        if ($wastage->referenceType === QuarantineEntry::class) {
            $wastage->load(['referenceQuarantineEntry.sector', 'referenceQuarantineEntry.items.product']);
            $this->attachReferencedQuarantineEntries([$wastage]);
        }

        // Quantity already returned per line (post-approval returns only; pre-approval returns shrink the line).
        $returned = WastageReturnItem::query()
            ->where('wastageId', $wastage->id)
            ->where('reducedLine', false)
            ->whereNotNull('wastageItemId')
            ->selectRaw('"wastageItemId", SUM("returnQty") as qty')
            ->groupBy('wastageItemId')
            ->pluck('qty', 'wastageItemId');

        foreach ($wastage->items as $item) {
            $item->setAttribute('returnedQty', (float) ($returned[$item->id] ?? 0));
        }

        return response()->json(['data' => $wastage], 200);
    }

    // // Update wastage
    // public function update(Request $request, Wastage $wastage): JsonResponse
    // {
    //     $this->assertManagedSector($wastage->sectorId);

    //     $request->validate([
    //         'sectorId' => 'sometimes|exists:sectors,id',
    //         'wastageDate' => 'sometimes|date',
    //         'wastageType' => 'sometimes|string',
    //     ]);

    //     $payload = $request->all();

    //     if ($request->filled('sectorId')) {
    //         $this->assertManagedSector($request->sectorId);
    //         $sector = Sector::findOrFail($request->sectorId);
    //         $payload['companyId'] = $this->resolveCompanyId($request, $sector, $wastage);
    //     }

    //     $wastage = $this->wastageService->update($wastage, $payload);
    //     return response()->json(['message' => 'Updated successfully', 'data' => $wastage], 200);
    // }

    public function update(Request $request, Wastage $wastage): JsonResponse
    {
        $validated = $request->validate([
            'companyId' => 'sometimes|integer|exists:companies,id',
            'sectorId' => 'sometimes|integer|exists:sectors,id',
            'wastageDate' => 'sometimes|date',
            'wastageType' => 'sometimes|string',
            'reason' => 'nullable|string',
            'description' => 'nullable|string',
            'remarks' => 'nullable|string',
            'quarantineEntryIds' => 'nullable|array',
            'quarantineEntryIds.*' => 'integer|exists:quarantine_entries,id',
        ]);

        $updatedWastage = $this->wastageService->update($wastage, $validated);

        return response()->json([
            'message' => 'Wastage record updated successfully.',
            'data' => $updatedWastage,
        ], 200);
    }

    // Delete wastage
    public function destroy(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $this->wastageService->delete($wastage);
        return response()->json(['message' => 'Deleted successfully'], 200);
    }

    // Add item
    public function addItem(Request $request, Wastage $wastage): JsonResponse
{
    $this->assertManagedSector($wastage->sectorId); 

    $request->validate([
        'productId' => 'required|exists:products,id', 
        'stockId' => 'nullable|exists:stocks,id', 
        // Sector this line draws stock from (multi-sector wastage); defaults to the primary sector.
        'sectorId' => 'nullable|exists:sectors,id', 
        'quantity' => 'required|numeric|min:0.0001', 
        'unitCost' => 'nullable|numeric|min:0', 
        'quarantineCondition' => 'nullable|string',
        // Exact origin entry for this line, set by the form when the item
        // comes from a specific quarantine decision. Without this, multi-entry
        // wastages have no reliable way to tell which entry each line came from.
        'quarantineEntryId' => 'nullable|exists:quarantine_entries,id',
    ]);

    $item = $this->wastageService->addItem($wastage, $request->all()); 

    return response()->json(['message' => 'Item added', 'data' => $item], 200); 
}

    public function updateItem(Request $request, Wastage $wastage, WastageItem $item): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $request->validate([
            'productId' => 'sometimes|exists:products,id',
            'stockId' => 'nullable|exists:stocks,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'quantity' => 'sometimes|numeric|min:0.0001',
            'unitCost' => 'nullable|numeric|min:0',
            'quarantineEntryId' => 'nullable|exists:quarantine_entries,id',
        ]);

        $item = $this->wastageService->updateItem($wastage, $item, $request->all());

        return response()->json(['message' => 'Item updated', 'data' => $item], 200);
    }

    // Remove item
    public function removeItem(Wastage $wastage, WastageItem $item): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $this->wastageService->removeItem($wastage, $item);
        return response()->json(['message' => 'Item removed'], 200);
    }

    // Submit wastage
    public function submit(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $wastage = $this->wastageService->submit($wastage);
        return response()->json(['message' => 'Submitted successfully', 'data' => $wastage], 200);
    }

    // Approve wastage
    public function approve(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $wastage = $this->wastageService->approve($wastage, auth()->id());
        return response()->json(['message' => 'Approved successfully', 'data' => $wastage], 200);
    }

    // Cancel wastage
    public function cancel(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $wastage = $this->wastageService->cancel($wastage);
        return response()->json(['message' => 'Cancelled successfully', 'data' => $wastage], 200);
    }

    // Create disposal
    public function createDisposal(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $disposal = $this->wastageService->createDisposalFromWastage($wastage, auth()->id());
        return response()->json(['message' => 'Disposal created', 'data' => $disposal], 200);
    }

    public function print(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        $wastage->load(['company', 'disposal', 'items.product.unit', 'sector', 'creator', 'approvedByUser']);

        if ($wastage->referenceType === QuarantineEntry::class) {
            $wastage->load(['referenceQuarantineEntry.sector', 'referenceQuarantineEntry.items.product']);
            $this->attachReferencedQuarantineEntries([$wastage]);
        }

        return response()->json(['data' => $wastage], 200);
    }

    // Analytics
    public function analytics(Request $request): JsonResponse
    {
        $filters = $request->only(['company_id', 'wastageType']);
        $data = $this->wastageService->getWastageAnalytics($filters);
        return response()->json(['data' => $data], 200);
    }

    // By reason
    public function byReason(Request $request): JsonResponse
    {
        $request->validate([
            'companyId' => 'required|integer',
            'fromDate' => 'required|date',
            'toDate' => 'required|date',
        ]);

        $dateRange = [$request->fromDate, $request->toDate];
        $data = $this->wastageService->getWastageByReason($request->companyId, $dateRange);

        return response()->json(['data' => $data], 200);
    }

    public function returnToStock(Request $request, Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        // Same payload as Repair/Scrap: returnDestination, mainSectorId, items[{id|wastageItemId, returnQty, ...}]
        $payload = $this->validatedStockReturnPayload($request);

        $wastage = $this->wastageService->returnToStock(
            $wastage,
            $payload,
            (int) $request->user()->id
        );

        return response()->json(['success' => true, 'data' => $wastage]);
    }

    public function returnHistory(Wastage $wastage): JsonResponse
    {
        $this->assertManagedSector($wastage->sectorId);

        return response()->json([
            'success' => true,
            'data' => $this->wastageService->getReturnHistory($wastage),
        ]);
    }

    private function resolveCompanyId(Request $request, Sector $sector, ?Wastage $existingWastage = null): int
    {
        // $referenceType = $request->input('referenceType', $existingWastage?->referenceType);
        // $referenceId = $request->input('referenceId', $existingWastage?->referenceId);

       $referenceType = $request->input('referenceType', $existingWastage?->referenceType);
$entryIds = $request->input('quarantineEntryIds', $existingWastage?->quarantineEntryIds ?? []);

if ($referenceType === QuarantineEntry::class && !empty($entryIds)) {
    $stockIds = QuarantineEntry::query()
        ->whereIn('id', $entryIds)
        ->with('items')
        ->get()
        ->flatMap(fn ($entry) => $entry->items->pluck('stockId'))
        ->filter()
        ->unique()
        ->values();

    $stockCompanyIds = Stock::query()
        ->whereIn('id', $stockIds->all())
        ->whereNotNull('companyId')
        ->pluck('companyId')
        ->unique()
        ->values();

    if ($stockCompanyIds->count() === 1) {
        return (int) $stockCompanyIds->first();
    }

    if ($stockCompanyIds->count() > 1) {
        throw ValidationException::withMessages([
            'sectorId' => ['The referenced quarantine entries span stock from multiple companies. Resolve the stock company assignment before creating wastage records.'],
        ]);
    }
}

        if ($sector->companyId) {
            return (int) $sector->companyId;
        }

        $productIds = collect($request->input('items', []))
            ->pluck('productId')
            ->filter()
            ->map(fn ($productId) => (int) $productId)
            ->merge($existingWastage?->items()->pluck('productId') ?? collect())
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
                ? 'The selected sector maps to multiple companies. Update the sector company assignment before creating wastage records.'
                : 'The selected sector is not linked to a company and no company could be resolved from the reference or current stock.'
            ],
        ]);
    }

    private function resolveCompanyIdForSectors(Request $request, $sectors): int
    {
        $sectorCompanyIds = $sectors->pluck('companyId')->filter()->unique();

        if ($request->filled('companyId')) {
            $companyId = (int) $request->companyId;
            if ($sectorCompanyIds->contains(fn ($c) => (int) $c !== $companyId)) {
                throw ValidationException::withMessages([
                    'sectorIds' => ['All selected sectors must belong to the selected company.'],
                ]);
            }
            return $companyId;
        }

        if ($sectorCompanyIds->count() === 1) return (int) $sectorCompanyIds->first();

        // fall back to the existing single-sector logic
        return $this->resolveCompanyId($request, $sectors->first());
    }
}