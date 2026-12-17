<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DispatchTransferRequest;
use App\Http\Requests\ReceiveTransferRequest;
use App\Http\Requests\RejectRequest;
use App\Http\Requests\StoreTransferItemRequest;
use App\Http\Requests\StoreTransferRequest;
use App\Http\Requests\UpdateTransferRequest;
use App\Http\Resources\StockTransferResource;
use App\Models\Sector;
use App\Models\ProductRequest;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use App\Services\StockTransferService;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;


class StockTransferController extends Controller
{
    use SectorFilter;

    private const TRANSFER_COLUMNS = [
        'id', 'transferNo', 'companyId', 'fromSectorId', 'toSectorId', 'transferDate',
        'loadBy',
    'labourBill',
    'labourGroupId',
    'transportType',
    'accountHeadId',
    'requestId',
    'quarantineId',
        'expectedArrivalDate', 'actualArrivalDate', 'totalItems', 'totalQty', 'totalValue',
        'transferType', 'transferReason', 'remarks', 'status', 'requestedBy', 'approvedBy',
        'approvedAt', 'dispatchedBy', 'dispatchedAt', 'vehicleNo', 'driverName', 'receivedBy',
        'receivedAt', 'createdBy', 'created_at', 'updated_at', 'deleted_at',
    ];

    protected $service;

    public function __construct(StockTransferService $service)
    {
        $this->service = $service;
    }

    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);
        $query = StockTransfer::query()
            ->select(self::TRANSFER_COLUMNS)
           ->with([
                'fromSector:id,name,companyId',
                'toSector:id,name,companyId',
                'company:id,nameEn',
                 'requester:id,name',
                'creator:id,name',      // add this
                'approver:id,name',
                'productRequest:id,requestNo',
                'items.product',
                'items.requestItem',
                'items.unit', 
                'quarantine', 
                'items.quarantineItem',
                // 'loader:id,name',
                // 'labourGroup:id,name',
                // 'accountHead:id,name',
            ]);
        $this->applyAccessibleCompanyScope($query, $companyId);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        // Receive pages ask for everything still receivable in one call —
        // filtering on the same status set the receive service validates
        // against (see StockTransfer::RECEIVABLE_STATUSES).
        if ($request->boolean('receivable')) {
            $query->whereIn('status', StockTransfer::RECEIVABLE_STATUSES);

            // Hide transfers that already have an unapproved receive.
            // Approved ('received') receives don't block, so partially
            // received transfers stay continuable.
            $query->whereNotExists(function ($sub) use ($request) {
                $sub->select(DB::raw(1))
                    ->from('stock_receives')
                    ->whereColumn('stock_receives.transferId', 'stock_transfers.id')
                    ->whereNull('stock_receives.deleted_at')
                    ->whereIn('stock_receives.status', ['draft', 'pending'])
                    // edit mode: don't hide the transfer of the receive being edited
                    ->when($request->filled('excludeReceiveId'), fn ($q) =>
                        $q->where('stock_receives.id', '!=', (int) $request->input('excludeReceiveId')));
            });
        }

        $this->applyBidirectionalSectorFilters(
            $query,
            $request,
            'fromSectorId',
            'toSectorId',
            'fromSectorId',
            'toSectorId',
            true,
            false
        );

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            
      

            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('transferNo', 'ilike', "%{$search}%")
                    ->orWhere('transferType', 'ilike', "%{$search}%")
                    ->orWhere('transferReason', 'ilike', "%{$search}%")
                    ->orWhere('status', 'ilike', "%{$search}%")
                    ->orWhereHas('fromSector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
                    ->orWhereHas('toSector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
                    ->orWhereHas('company', fn ($companyQuery) => $companyQuery->where('nameEn', 'ilike', "%{$search}%"))
                    ->orWhereHas('requester', fn ($userQuery) => $userQuery->where('name', 'ilike', "%{$search}%"));
            });
        }
              if ($request->filled('loadBy')) {
                $query->where('loadBy', (int) $request->input('loadBy'));
            }

        $this->applyDateRangeFilter($request, $query, 'transferDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        // return response()->json(
        //     $query->latest()->paginate($this->resolvePaginationLimit($request, 100, 100))
        // );

        return StockTransferResource::collection(
    $query->latest()->paginate(
        $this->resolvePaginationLimit($request, 100, 100)
    )
);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreTransferRequest $request)
    {
        $payload = $this->guardTransferPayload($request, $request->validated());
        $this->assertTransferWriteSectors($payload);

        $transfer = $this->service->create($payload);

        return response()->json(['message' => 'Transfer created', 'data' => $transfer], 201);
    }

    /**
     * Display the specified resource.
     */
    public function show(Request $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        return response()->json($stockTransfer->load([
    'items.product',
    'items.requestItem',
     'items.unit', 
    'fromSector',
    'toSector',
    'company',

    'requester',
    'approver',
    'dispatcher',
    'receiver',
    'creator',

    // 'loader',
    // 'labourGroup',
    // 'accountHead',
    'productRequest',
    'quarantine',
    'items.quarantineItem',
]));
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateTransferRequest $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $payload = $this->guardTransferPayload($request, $request->validated(), $stockTransfer);
        $this->assertTransferWriteSectors($payload, $stockTransfer);

        $transfer = $this->service->update($stockTransfer, $payload);

        return response()->json(['message' => 'Transfer updated', 'data' => $transfer]);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Request $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $this->service->delete($stockTransfer);

        return response()->json(['message' => 'Transfer deleted']);
    }

    public function addItem(StoreTransferItemRequest $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $payload = $request->validated();

        $item = $this->service->addItem($stockTransfer, $payload);

        return response()->json(['message' => 'Item added', 'data' => $item]);
    }

    public function updateItem(Request $request, StockTransfer $stockTransfer, StockTransferItem $item)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));
        $this->ensureTransferItemMatch($stockTransfer, $item);

        $payload = $request->validate([
            'requestItemId' => 'nullable|exists:product_request_items,id',
            'quarantineItemId' => 'nullable|exists:quarantine_items,id',
            'productId' => 'sometimes|required|exists:products,id',
            'requestedQty' => 'sometimes|required|numeric|min:0.0001',
            'uom' => 'nullable|string',
            'transferFor' => 'nullable|string|max:100|in:production,maintenance,project,sales,other',
        ]);

        $updatedItem = $this->service->updateItem($item, $payload);

        return response()->json(['message' => 'Item updated', 'data' => $updatedItem]);
    }

    public function removeItem(Request $request, StockTransfer $stockTransfer, StockTransferItem $item)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));
        $this->ensureTransferItemMatch($stockTransfer, $item);

        $this->service->removeItem($item);

        return response()->json(['message' => 'Item removed']);
    }

    public function submit(Request $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $this->service->submit($stockTransfer);

        return response()->json(['message' => 'Transfer submitted for approval']);
    }

    public function approve(Request $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $this->service->approve($stockTransfer, auth()->id());

        return response()->json(['message' => 'Transfer approved']);
    }

    // public function reject(RejectRequest $request, StockTransfer $stockTransfer)
    // {
    //     $this->ensureCompanyMatch($stockTransfer->companyId, $this->resolveCompanyId($request));

    //     $this->service->reject($stockTransfer, $request->reason);

    //     return response()->json(['message' => 'Transfer rejected']);
    // }

    public function dispatch(DispatchTransferRequest $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $this->service->dispatch($stockTransfer, auth()->id(), $request->validated());

        return response()->json(['message' => 'Inventory dispatched and in-transit']);
    }

    public function receive(ReceiveTransferRequest $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferDestinationAccess($stockTransfer, $this->resolveCompanyId($request));

        $this->service->receive($stockTransfer, auth()->id(), $request->itemsReceived);

        return response()->json(['message' => 'Inventory received at destination']);
    }

    public function complete(Request $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        $this->service->complete($stockTransfer);

        return response()->json(['message' => 'Transfer completed']);
    }

    // public function cancel(Request $request, StockTransfer $stockTransfer)
    // {
    //     $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

    //     $this->service->cancel($stockTransfer);

    //     return response()->json(['message' => 'Transfer cancelled']);
    // }

    public function cancel(Request $request, StockTransfer $stockTransfer)
        {
            $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

            if (in_array($stockTransfer->status, StockTransferService::CANCELLABLE_AFTER_DISPATCH, true)) {
                $user = $request->user();

                // hasRolePermission() already returns true for superadmin.
                abort_unless(
                    $user?->hasRolePermission('stock-transfer.cancel-after-dispatch'),
                    403,
                    'You do not have permission to cancel a transfer after dispatch.'
                );

                if (! (bool) ($user->isSuperAdmin ?? false)) {
                    $this->assertManagedSector($stockTransfer->fromSectorId);
                }
            }

            $this->service->cancel($stockTransfer, auth()->id());

            return response()->json(['message' => 'Transfer cancelled']);
        }

        
    public function pending(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);
        [$sectorId, $touchingSectorIds] = $this->resolveTransferReportSectorScope($request);

        return response()->json($this->service->getPendingTransfers($sectorId, $companyId, $touchingSectorIds));
    }

    public function inTransit(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);
        [$sectorId, $touchingSectorIds] = $this->resolveTransferReportSectorScope($request);

        return response()->json($this->service->getInTransit($sectorId, $companyId, $touchingSectorIds));
    }

    public function history(Request $request)
    {
        $companyId = $this->resolveCompanyId($request);
        $filters = $request->all();
        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);

        if ($effective !== null) {
            $filters['touchingSectorIds'] = $effective;
        }

        return response()->json($this->service->getTransferHistory($filters, $companyId));
    }

    public function print(Request $request, StockTransfer $stockTransfer)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));

        return response()->json(['print_url' => route('transfers.pdf', $stockTransfer->id)]);
    }

    private function guardTransferPayload(Request $request, array $payload, ?StockTransfer $stockTransfer = null): array
    {
        $requestedCompanyId = isset($payload['companyId']) ? (int) $payload['companyId'] : null;
        $currentCompanyId = $this->resolveCompanyId($request);
        $effectiveCompanyId = $requestedCompanyId ?? ($stockTransfer && is_numeric($stockTransfer->companyId) ? (int) $stockTransfer->companyId : $currentCompanyId);

        $this->ensureCompanyMatch($effectiveCompanyId, $currentCompanyId);

        if ($stockTransfer !== null) {
            $this->ensureCompanyMatch($stockTransfer->companyId, $effectiveCompanyId);
        }

        Sector::query()->findOrFail((int) $payload['toSectorId']);

        return $payload;
    }

    private function applyAccessibleCompanyScope($query, ?int $companyId): void
    {
        if ($companyId === null) {
            return;
        }

        $query->where(function ($scopeQuery) use ($companyId) {
            $scopeQuery
                ->where('companyId', $companyId)
                ->orWhereHas('fromSector', fn ($sectorQuery) => $sectorQuery->where('companyId', $companyId))
                ->orWhereHas('toSector', fn ($sectorQuery) => $sectorQuery->where('companyId', $companyId));
        });
    }

    /**
     * @return array{0: int|null, 1: array<int>|null}
     */
    private function resolveTransferReportSectorScope(Request $request): array
    {
        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);

        if ($request->filled('sectorId')) {
            if ($effective !== null && count($effective) === 0) {
                return [-1, []];
            }

            $sectorId = $effective !== null
                ? (int) $effective[0]
                : (int) $request->input('sectorId');

            return [$sectorId, null];
        }

        return [null, $effective];
    }

    // private function assertTransferWriteSectors(array $payload, ?StockTransfer $existing = null): void
    // {
    //     $requestId = $payload['requestId'] ?? $existing?->requestId;
    //     $quarantineId = $payload['quarantineId'] ?? $existing?->quarantineId;
    //     $fromSectorId = $payload['fromSectorId'] ?? $existing?->fromSectorId;
    //     $toSectorId = $payload['toSectorId'] ?? $existing?->toSectorId;

    //     if (! empty($requestId)) {
    //         $this->assertManagedSector($toSectorId);

    //         return;
    //     }

    //     if (! empty($quarantineId)) {
    //         $this->assertManagedSector($fromSectorId);

    //         return;
    //     }

    //     $this->assertManagedSector($fromSectorId);
    // }

    private function assertTransferWriteSectors(array $payload, ?StockTransfer $existing = null): void
{
    $requestId    = $payload['requestId'] ?? $existing?->requestId;
    $fromSectorId = $payload['fromSectorId'] ?? $existing?->fromSectorId;
    $toSectorId   = $payload['toSectorId'] ?? $existing?->toSectorId;

    // The source must always be one of the user's sectors.
    $this->assertManagedSector($fromSectorId);

    // Request-linked transfers may go to any sector.
    if (! empty($requestId)) {
        return;
    }

    // Direct transfers (no request, no quarantine/recheck) may go to any
    // sector for users holding the direct-transfer permission.
    $quarantineId = $payload['quarantineId'] ?? $existing?->quarantineId;
    $isDirect = empty($quarantineId);
    $user = request()->user();

    if ($isDirect && $user?->hasRolePermission('stock_transfer_direct.read')) {
        return;
    }

    // Everyone else, and recheck transfers, must stay inside the user's sectors.
    $this->assertManagedSector($toSectorId);
}

    private function ensureTransferAccessible(StockTransfer $stockTransfer, ?int $companyId): void
    {
        $this->assertDocumentTouchesManagedSectors([
            $stockTransfer->fromSectorId,
            $stockTransfer->toSectorId,
        ]);

        if ($companyId === null) {
            return;
        }

        $stockTransfer->loadMissing('fromSector', 'toSector');

        $sourceCompanyId = is_numeric($stockTransfer->fromSector?->companyId)
            ? (int) $stockTransfer->fromSector->companyId
            : (is_numeric($stockTransfer->companyId) ? (int) $stockTransfer->companyId : null);
        $destinationCompanyId = is_numeric($stockTransfer->toSector?->companyId)
            ? (int) $stockTransfer->toSector->companyId
            : null;

        abort_if($sourceCompanyId !== $companyId && $destinationCompanyId !== $companyId, 404);
    }

    private function ensureTransferDestinationAccess(StockTransfer $stockTransfer, ?int $companyId): void
    {
        $this->assertManagedSector($stockTransfer->toSectorId);

        if ($companyId === null) {
            return;
        }

        $stockTransfer->loadMissing('toSector');
        $destinationCompanyId = is_numeric($stockTransfer->toSector?->companyId)
            ? (int) $stockTransfer->toSector->companyId
            : null;

        abort_if($destinationCompanyId === null || $destinationCompanyId !== $companyId, 404);
    }

    private function ensureTransferItemMatch(StockTransfer $stockTransfer, StockTransferItem $item): void
    {
        abort_if((int) $item->transferId !== (int) $stockTransfer->id, 400, 'Transfer item mismatch.');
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

    public function sourceSerialOptions(Request $request, \App\Services\StockTransferSerialService $serials)
    {
        $v = $request->validate([
            'fromSectorId' => 'required|integer|exists:sectors,id',
            'productId' => 'required|integer|exists:products,id',
            'quarantineId' => 'nullable|integer|exists:quarantine_entries,id',
            'quarantineItemId' => 'nullable|integer|exists:quarantine_items,id',
            'excludeTransferId' => 'nullable|integer|exists:stock_transfers,id',
        ]);
        $this->assertManagedSector($v['fromSectorId']);
        $sector = Sector::query()->findOrFail($v['fromSectorId']);
        $this->ensureCompanyMatch($sector->companyId, $this->resolveCompanyId($request));
        if (!empty($v['excludeTransferId'])) {
            $editing = StockTransfer::query()->findOrFail($v['excludeTransferId']);
            $this->ensureTransferAccessible($editing, $this->resolveCompanyId($request));
            abort_if((int) $editing->fromSectorId !== (int) $v['fromSectorId'], 422);
        }
        $result = $serials->optionsForSource(
            (int) $v['fromSectorId'], (int) $v['productId'],
            isset($v['quarantineId']) ? (int) $v['quarantineId'] : null,
            isset($v['excludeTransferId']) ? (int) $v['excludeTransferId'] : null,
        );

        // Sector-based eligibility is handled centrally by StockTransferSerialService.
        // Legacy quarantine item serialNo may be blank; do not filter those out.
        return response()->json(['data' => $result]);
    }

    public function serialOptions(Request $request, StockTransfer $stockTransfer, \App\Services\StockTransferSerialService $serials)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));
        $this->assertManagedSector($stockTransfer->fromSectorId);
        $v = $request->validate(['productId' => 'required|integer|exists:products,id']);
        return response()->json(['data' => $serials->eligible($stockTransfer, (int) $v['productId'])]);
    }

    public function serialSelections(Request $request, StockTransfer $stockTransfer, \App\Services\StockTransferSerialService $serials)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));
        return response()->json(['data' => $serials->selected($stockTransfer)]);
    }

    public function syncSerialSelections(Request $request, StockTransfer $stockTransfer, \App\Services\StockTransferSerialService $serials)
    {
        $this->ensureTransferAccessible($stockTransfer, $this->resolveCompanyId($request));
        $this->assertManagedSector($stockTransfer->fromSectorId);
        $v = $request->validate([
            'lines' => 'required|array',
            'lines.*.itemId' => 'required|integer',
            'lines.*.serialNumbers' => 'sometimes|array',
            'lines.*.serialNumbers.*' => 'string|max:191',
        ]);
        $serials->sync($stockTransfer, $v['lines']);
        return response()->json(['message' => 'Serial selections saved.']);
    }

public function reservedStock(Request $request)
{
    $v = $request->validate([
        'fromSectorId'      => ['required', 'integer'],
        'productIds'        => ['nullable', 'array'],
        'productIds.*'      => ['integer'],
        'excludeTransferId' => ['nullable', 'integer'],
    ]);

    $reserved = $this->service->getReservedDetailsBySector(
        (int) $v['fromSectorId'],
        $v['productIds'] ?? null,
        $v['excludeTransferId'] ?? null
    );

    $data = [];
    foreach ($reserved as $productId => $row) {
        $data[] = [
            'productId'   => (int) $productId,
            'reservedQty' => (float) $row['qty'],
            'transfers'   => $row['transfers'],
        ];
    }

    return response()->json(['data' => $data]);
}

public function previousTransfers(Request $request)
{
    $validated = $request->validate([
        'fromSectorId'      => ['required', 'integer'],   // NEW
        'toSectorId'        => ['required', 'integer'],
        'productIds'        => ['required', 'array', 'min:1'],
        'productIds.*'      => ['integer'],
        'excludeTransferId' => ['nullable', 'integer'],
    ]);

    $data = $this->service->getPreviousTransfersToSector(
        (int) $validated['fromSectorId'],             // NEW
        (int) $validated['toSectorId'],
        $validated['productIds'],
        $this->resolveCompanyId($request),
        $validated['excludeTransferId'] ?? null
    );

    return response()->json(['data' => $data]);
}
}