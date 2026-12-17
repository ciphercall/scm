<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\ValidatesStockReturnDestination;
use App\Http\Controllers\Controller;
use App\Models\QuarantineEntry;
use App\Models\RepairOrder;
use App\Models\RepairOrderItem;
use App\Models\RepairOrderMaterial;
use App\Models\Sector;
use App\Services\RepairOrderService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;


class RepairOrderController extends Controller
{
    use ValidatesStockReturnDestination;
    use SectorFilter;

    private const ORDER_COLUMNS = [
        'id', 'repairNo', 'companyId', 'quarantineEntryId', 'repairDate', 'repairType',
        'repairVendorId', 'description', 'totalItems', 'totalQty', 'estimatedCost', 'actualCost', 'materialCost',
        'estimatedDays', 'expectedCompletionDate', 'actualCompletionDate', 'status', 'returnSectorId',
        'remarks', 'approvedBy', 'approvedAt', 'completedBy', 'completedAt', 'createdBy',
        'created_at', 'updated_at', 'deleted_at',
    ];

    public function __construct(private RepairOrderService $service) {}

    /* ---------- list ---------- */

    public function index(Request $request): JsonResponse
    {
        $query = RepairOrder::query()
            ->select(self::ORDER_COLUMNS)
            ->with([
                'company:id,nameEn',
                'quarantineEntry:id,entryNo,sectorId,quarantineSectorId',
                'quarantineEntry.sector:id,name',
                'quarantineEntry.quarantineSector:id,name',
                'repairVendor:id,vendor_code,display_name,legal_name',
                'returnSector:id,name',
                'creator:id,name',
                'approver:id,name',
                'completer:id,name',
                'items.product',
                'items.unit',
                'materials.product',
                'materials.unit',
                'materials.sector:id,name',
            ])
            ->withCount('items')
            ->orderByDesc('created_at');

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('repairNo', 'ilike', "%{$search}%")
                  ->orWhere('description', 'ilike', "%{$search}%")
                  ->orWhere('repairType', 'ilike', "%{$search}%")
                  ->orWhere('status', 'ilike', "%{$search}%")
                  ->orWhereHas('quarantineEntry', fn ($quarantineQuery) => $quarantineQuery->where('entryNo', 'ilike', "%{$search}%"))
                  ->orWhereHas('repairVendor', function ($vendorQuery) use ($search) {
                      $vendorQuery->where('vendor_code', 'ilike', "%{$search}%")
                          ->orWhere('display_name', 'ilike', "%{$search}%")
                          ->orWhere('legal_name', 'ilike', "%{$search}%");
                  })
                  ->orWhereHas('returnSector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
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
        if ($statuses = $request->input('statuses')) {
    $query->whereIn('status', array_filter(explode(',', $statuses)));
}

        if ($companyId = $request->input('companyId')) {
            $query->where('companyId', $companyId);
        }

        if ($repairType = $request->input('repairType')) {
            $query->where('repairType', $repairType);
        }

        if ($request->filled('vendorId')) {
            $query->where('repairVendorId', $request->input('vendorId'));
        }

        if ($sectorId = $request->input('sectorId')) {
    $query->where(function ($q) use ($sectorId) {
        $q->where('returnSectorId', $sectorId)
          ->orWhereHas('quarantineEntry', function ($inner) use ($sectorId) {
              $inner->where('sectorId', $sectorId)
                    ->orWhere('quarantineSectorId', $sectorId);
          });
    });
}


        $this->applyDateRangeFilter($request, $query, 'repairDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        $managed = $this->resolveManagedSectorIds();
        if ($managed !== null) {
            if (count($managed) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->where(function ($outer) use ($managed) {
                    $outer->whereIn('returnSectorId', $managed)
                        ->orWhereHas('quarantineEntry', function ($inner) use ($managed) {
                            $inner->where(function ($touch) use ($managed) {
                                $touch->whereIn('sectorId', $managed)
                                    ->orWhereIn('quarantineSectorId', $managed);
                            });
                        });
                });
            }
        }

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $data  = $query->paginate($limit);

        return response()->json([
            'data' => $data->items(),
            'meta'  => $this->paginationMeta($data),
        ]);
    }

    /* ---------- show ---------- */

    public function show(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $repairOrder->load([
            'company', 'quarantineEntry.sector', 'quarantineEntry.quarantineSector', 'repairVendor', 'returnSector',
            'items.product', 'items.unit','items.quarantineItem',
            'materials.product', 'materials.unit',
            'returnItems.returnSector', 'returnItems.repairOrderItem.product',
            'approver', 'completer', 'creator',
        ]);

        $this->service->attachReleasedQty($repairOrder);

        return response()->json($repairOrder);
    }

    /* ---------- CRUD ---------- */

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'companyId'          => 'required|exists:companies,id',
            'repairDate'         => 'nullable|date',
            'repairType'         => 'required|in:internal,external',
            'repairVendorId'     => 'nullable|exists:vendors,id',
            'returnSectorId'     => 'nullable|exists:sectors,id',
            'estimatedDays'      => 'nullable|numeric|gte:0',
            'items'              => 'required|array|min:1',
            'items.*.productId'  => 'required|exists:products,id',
            'items.*.quantity'   => 'required|numeric|gt:0',
            'materials'              => 'nullable|array',
            'materials.*.productId'  => 'required|exists:products,id',
            'materials.*.quantity'   => 'required|numeric|gt:0',
            'materials.*.sectorId'   => 'nullable|exists:sectors,id',
        ]);

        $this->assertQuarantinePickerAccess((int) $request->input('quarantineEntryId'));
        if ($request->filled('returnSectorId')) {
            $this->assertManagedSector($request->returnSectorId);
        }
        foreach ((array) $request->input('materials', []) as $materialRow) {
            if (!empty($materialRow['sectorId'])) {
                $this->assertManagedSector($materialRow['sectorId']);
            }
        }

        $order = $this->service->create(array_merge(
            $request->all(),
            ['createdBy' => auth()->id()],
        ));

        return response()->json($order, 201);
    }

    public function createFromQuarantine(Request $request, QuarantineEntry $quarantine): JsonResponse
    {
        $request->validate([
            'repairType'         => 'required|in:internal,external',
            'repairVendorId'     => 'nullable|exists:vendors,id',
            'returnSectorId'     => 'nullable|exists:sectors,id',
            'estimatedDays'      => 'nullable|numeric|gte:0',
        ]);

        $request->validate([
            'items'                     => 'nullable|array',
            'items.*.quarantineItemId'  => 'required_with:items|integer',
            'items.*.quantity'          => 'required_with:items|numeric|gt:0',
        ]);

        $this->assertDocumentTouchesManagedSectors([
            $quarantine->sectorId,
            $quarantine->quarantineSectorId,
        ]);
        if ($request->filled('returnSectorId')) {
            $this->assertManagedSector($request->returnSectorId);
        }

        $order = $this->service->createFromQuarantine($quarantine, array_merge(
            $request->all(),
            ['createdBy' => auth()->id()],
        ));

        return response()->json($order, 201);
    }

    public function update(Request $request, RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $request->validate([
            'repairDate'         => 'nullable|date',
            'repairType'         => 'sometimes|in:internal,external',
            'repairVendorId'     => 'nullable|exists:vendors,id',
            'returnSectorId'     => 'nullable|exists:sectors,id',
            'estimatedDays'      => 'nullable|numeric|gte:0',
        ]);

        if ($request->filled('returnSectorId')) {
            $this->assertManagedSector($request->returnSectorId);
        }

        $order = $this->service->update($repairOrder, $request->all());

        return response()->json($order);
    }

    public function destroy(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $this->service->delete($repairOrder);

        return response()->json(['message' => 'Deleted.']);
    }

    /* ---------- item management ---------- */

    public function addItem(Request $request, RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $request->validate([
            'productId' => 'required|exists:products,id',
            'quantity'  => 'required|numeric|gt:0',
        ]);

        $item = $this->service->addItem($repairOrder, $request->all());

        return response()->json($item, 201);
    }

    public function updateItem(Request $request, RepairOrder $repairOrder, RepairOrderItem $item): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $request->validate([
            'productId'           => 'sometimes|exists:products,id',
            'quantity'            => 'sometimes|numeric|gt:0',
            'estimatedRepairCost' => 'nullable|numeric|gte:0',
        ]);

        $updated = $this->service->updateItem($repairOrder, $item, $request->all());

        return response()->json($updated);
    }

    public function removeItem(RepairOrder $repairOrder, RepairOrderItem $item): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $this->service->removeItem($repairOrder, $item);

        return response()->json(['message' => 'Item removed.']);
    }

    /* ---------- workflow ---------- */

    public function submit(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $order = $this->service->submit($repairOrder);

        return response()->json($order);
    }

    public function approve(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $order = $this->service->approve($repairOrder, auth()->id());

        return response()->json($order);
    }

    public function startRepair(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $order = $this->service->startRepair($repairOrder);

        return response()->json($order);
    }

    public function complete(Request $request, RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $order = $this->service->complete(
            $repairOrder,
            auth()->id(),
            $request->input('itemOutcomes', []),
        );

        return response()->json($order);
    }

    public function returnToStock(Request $request, RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $payload = $this->validatedStockReturnPayload($request);

        $order = $this->service->returnToStock(
            $repairOrder,
            $payload,
            (int) auth()->id()
        );

        return response()->json($order);
    }

    public function releaseRepaired(Request $request, RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $payload = $this->validatedStockReturnPayload($request);

        $order = $this->service->releaseRepaired(
            $repairOrder,
            $payload,
            (int) auth()->id()
        );

        return response()->json($order);
    }

    public function returnHistory(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        return response()->json([
            'success' => true,
            'data' => $this->service->getReturnHistory($repairOrder),
        ]);
    }

    public function cancel(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $order = $this->service->cancel($repairOrder);

        return response()->json($order);
    }

    /* ---------- partial repairs ---------- */

    public function repairableQuarantineIds(Request $request): JsonResponse
    {
        $excludeOrderId = $request->filled('excludeOrderId') ? (int) $request->input('excludeOrderId') : null;

        return response()->json(['ids' => $this->service->repairableQuarantineEntryIds($excludeOrderId)]);
    }

    public function repairableItems(Request $request, QuarantineEntry $quarantine): JsonResponse
    {
        $this->assertDocumentTouchesManagedSectors([
            $quarantine->sectorId,
            $quarantine->quarantineSectorId,
        ]);

        $excludeOrderId = $request->filled('excludeOrderId') ? (int) $request->input('excludeOrderId') : null;

        return response()->json($this->service->repairableItems($quarantine, $excludeOrderId));
    }

    /* ---------- materials ---------- */

    /**
     * GET repair-orders/material-stock?quarantineEntryId=1|repairOrderId=2&productIds=3,4
     */
    public function materialStock(Request $request): JsonResponse
    {
        $request->validate([
            'quarantineEntryId' => 'nullable|integer',
            'repairOrderId'     => 'nullable|integer',
            'productIds'        => 'nullable|string',
            'sectorId'          => 'nullable|integer',
        ]);

        $sectorOverride = $request->filled('sectorId') ? (int) $request->input('sectorId') : null;
        if ($sectorOverride) {
            $this->assertManagedSector($sectorOverride);
        }

        $productIds = array_filter(array_map('intval', explode(',', (string) $request->input('productIds', ''))));

        if ($request->filled('repairOrderId')) {
            $order = RepairOrder::query()->findOrFail((int) $request->input('repairOrderId'));
            $this->assertRepairOrderSectorAccess($order);

            if ($sectorOverride) {
                return response()->json($this->service->materialStockSnapshot(
                    (int) $order->companyId, $sectorOverride, $productIds, (int) $order->id
                ));
            }

            return response()->json($this->service->materialStockForOrder($order, $productIds));
        }

        if ($request->filled('quarantineEntryId')) {
            $entryId = (int) $request->input('quarantineEntryId');
            $this->assertQuarantinePickerAccess($entryId);
            $entry = QuarantineEntry::query()->findOrFail($entryId);

            if ($sectorOverride) {
                return response()->json($this->service->materialStockSnapshot(
                    (int) $entry->companyId, $sectorOverride, $productIds
                ));
            }

            return response()->json($this->service->materialStockForEntry($entry, $productIds));
        }

        return response()->json(['sectorId' => null, 'sectorName' => null, 'items' => []]);
    }

    /**
     * GET repair-orders/material-sectors: sectors the user may issue repair materials from.
     * Register this route BEFORE the repair-orders/{repairOrder} routes.
     */
    public function materialSectors(): JsonResponse
    {
        $managed = $this->resolveManagedSectorIds();

        $sectors = Sector::query()
            ->when($managed !== null, fn ($q) => $q->whereIn('id', $managed))
            ->orderBy('name')
            ->get(['id', 'name']);

        return response()->json(['data' => $sectors]);
    }

    public function addMaterial(Request $request, RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $data = $request->validate([
            'repairOrderItemId' => 'nullable|exists:repair_order_items,id',
            'productId'         => 'required|exists:products,id',
            'quantity'          => 'required|numeric|gt:0',
            'uomId'             => 'nullable|integer',
            'uom'               => 'nullable|string|max:50',
            'conversionFactor'  => 'nullable|numeric|gt:0',
            'unitCost'          => 'nullable|numeric|gte:0',
            'batchNo'           => 'nullable|string|max:255',
            'serialNo'          => 'nullable|string|max:255',
            'purpose'           => 'nullable|string|max:255',
            'sectorId'          => 'nullable|exists:sectors,id',
            'remarks'           => 'nullable|string',
        ]);

        if (!empty($data['sectorId'])) {
            $this->assertManagedSector($data['sectorId']);
        }

        return response()->json($this->service->addMaterial($repairOrder, $data), 201);
    }

    public function updateMaterial(Request $request, RepairOrder $repairOrder, RepairOrderMaterial $material): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $data = $request->validate([
            'repairOrderItemId' => 'nullable|exists:repair_order_items,id',
            'productId'         => 'sometimes|exists:products,id',
            'quantity'          => 'sometimes|numeric|gt:0',
            'uomId'             => 'nullable|integer',
            'uom'               => 'nullable|string|max:50',
            'conversionFactor'  => 'nullable|numeric|gt:0',
            'unitCost'          => 'nullable|numeric|gte:0',
            'batchNo'           => 'nullable|string|max:255',
            'serialNo'          => 'nullable|string|max:255',
            'purpose'           => 'nullable|string|max:255',
            'sectorId'          => 'nullable|exists:sectors,id',
            'remarks'           => 'nullable|string',
        ]);

        if (!empty($data['sectorId'])) {
            $this->assertManagedSector($data['sectorId']);
        }

        return response()->json($this->service->updateMaterial($repairOrder, $material, $data));
    }

    public function removeMaterial(RepairOrder $repairOrder, RepairOrderMaterial $material): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $this->service->removeMaterial($repairOrder, $material);

        return response()->json(['message' => 'Material removed.']);
    }

    public function print(RepairOrder $repairOrder): JsonResponse
    {
        $this->assertRepairOrderSectorAccess($repairOrder);

        $repairOrder->load(['company', 'quarantineEntry', 'items.product', 'materials.product', 'creator', 'approver']);

        return response()->json($repairOrder);
    }

    private function assertRepairOrderSectorAccess(RepairOrder $repairOrder): void
    {
        $entry = $repairOrder->relationLoaded('quarantineEntry')
            ? $repairOrder->quarantineEntry
            : $repairOrder->quarantineEntry()->first(['id', 'sectorId', 'quarantineSectorId']);

        $this->assertDocumentTouchesManagedSectors([
            $repairOrder->returnSectorId,
            $entry?->sectorId,
            $entry?->quarantineSectorId,
        ]);
    }

    private function assertQuarantinePickerAccess(?int $quarantineEntryId): void
    {
        if (! $quarantineEntryId) {
            return;
        }

        $entry = QuarantineEntry::query()->find($quarantineEntryId, ['id', 'sectorId', 'quarantineSectorId']);

        $this->assertDocumentTouchesManagedSectors([
            $entry?->sectorId,
            $entry?->quarantineSectorId,
        ]);
    }
}