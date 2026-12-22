<?php

namespace App\Services;

use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\RepairOrder;
use App\Models\RepairOrderItem;
use App\Models\RepairOrderMaterial;
use App\Models\RepairReturnItem;
use App\Models\ScrapSale;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\Wastage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class RepairOrderService
{
    public function __construct(
        protected StockPoolService $stockPoolService,
        protected StockReturnDestinationService $returnDestinationService
    ) {
    }
    /**
     * Create a repair order from quarantine items decided as "repair".
     */
    public function create(array $data): RepairOrder
    {
        return DB::transaction(function () use ($data) {
            $items = $data['items'] ?? [];

            $this->ensureExternalVendorPresent(
                $data['repairType'] ?? 'internal',
                $data['repairVendorId'] ?? null,
            );

            if (count($items) === 0) {
                throw ValidationException::withMessages([
                    'items' => ['At least one item is required.'],
                ]);
            }

            if (!empty($data['quarantineEntryId'])) {
                $this->assertRepairLimit((int) $data['quarantineEntryId']);
            }

            $this->assertWithinRemaining($items);

            $order = RepairOrder::query()->create([
                'repairNo'               => RepairOrder::generateRepairNo(),
                'companyId'              => $data['companyId'],
                'quarantineEntryId'      => $data['quarantineEntryId'] ?? null,
                'repairDate'             => $data['repairDate'] ?? now()->toDateString(),
                'repairType'             => $data['repairType'] ?? 'internal',
                'repairVendorId'         => $data['repairVendorId'] ?? null,
                'description'            => $data['description'] ?? null,
                'estimatedDays'          => $data['estimatedDays'] ?? null,
                'expectedCompletionDate' => $data['expectedCompletionDate'] ?? null,
                'returnSectorId'         => $data['returnSectorId'] ?? null,
                'remarks'                => $data['remarks'] ?? null,
                'status'                 => 'draft',
                'createdBy'              => $data['createdBy'],
            ]);

            foreach ($items as $itemData) {
                $quantity = (float) ($itemData['quantity'] ?? 0);

                if ($quantity <= 0) {
                    throw ValidationException::withMessages([
                        'quantity' => ['Each repair item must have a quantity greater than zero.'],
                    ]);
                }

                $order->items()->create([
                    'quarantineItemId'    => $itemData['quarantineItemId'] ?? null,
                    'productId'           => $itemData['productId'],
                    'quantity'            => $quantity,
                    'uomId'               => app(UomResolverService::class)->resolveUomId(
                        $itemData['uomId'] ?? null,
                        $itemData['uom'] ?? null,
                        (int) $itemData['productId'],
                        (int) $order->companyId
                    ),
                    'conversionFactor'    => (float) ($itemData['conversionFactor'] ?? 1),
                    'baseQuantity'        => (float) (($itemData['quantity'] ?? 0) * (float) ($itemData['conversionFactor'] ?? 1)),
                    'unitCost'            => $itemData['unitCost'] ?? 0,
                    'estimatedRepairCost' => $itemData['estimatedRepairCost'] ?? 0,
                    'batchNo'             => $itemData['batchNo'] ?? null,
                    'serialNo'            => $itemData['serialNo'] ?? null,
                    'remarks'             => $itemData['remarks'] ?? null,
                ]);

                // Per-serial registry: serials named on a repair line.
                if (!empty($itemData['serialNo'])) {
                    app(ProductSerialService::class)->register((int) $itemData['productId'], (string) $itemData['serialNo'], [
                        'companyId' => $order->companyId,
                        'sectorId' => $order->returnSectorId,
                        'batchNo' => $itemData['batchNo'] ?? null,
                        'status' => \App\Models\ProductSerial::STATUS_IN_REPAIR,
                    ]);
                }
            }

            foreach (($data['materials'] ?? []) as $materialData) {
                $this->createMaterial($order, $materialData);
            }

            $order->calculateTotals();

            return $order->fresh(['items.product', 'materials.product', 'quarantineEntry', 'company']);
        });
    }

    /**
     * Create a repair order from a quarantine entry — picks items decided as "repair".
     */
    public function createFromQuarantine(QuarantineEntry $entry, array $data): RepairOrder
    {
        // Optional explicit selection: [['quarantineItemId' => 1, 'quantity' => 2], ...]
        $requested = collect($data['items'] ?? [])->keyBy(fn ($row) => (int) ($row['quarantineItemId'] ?? 0));

        $items = [];

        foreach ($entry->items()->where('decision', 'repair')->get() as $qi) {
            $factor    = (float) ($qi->conversionFactor ?: 1);
            $remaining = $this->remainingRepairBaseQty((int) $qi->id) / $factor;

            if ($remaining <= 0.0001) {
                continue;
            }

            $qty = $requested->isNotEmpty()
                ? (float) ($requested->get((int) $qi->id)['quantity'] ?? 0)
                : $remaining;

            if ($qty <= 0) {
                continue;
            }

            $items[] = [
                'quarantineItemId'    => $qi->id,
                'productId'           => $qi->productId,
                'quantity'            => $qty,
                'uomId'               => $qi->uomId,
                'conversionFactor'    => $factor,
                'unitCost'            => (float) $qi->unitCost,
                'estimatedRepairCost' => 0,
                'batchNo'             => $qi->batchNo,
                'serialNo'            => $qi->serialNo,
            ];
        }

        if (empty($items)) {
            throw ValidationException::withMessages([
                'quarantine' => ['No repairable quantity is left on this quarantine entry.'],
            ]);
        }

        return $this->create(array_merge($data, [
            'companyId'         => $entry->companyId,
            'quarantineEntryId' => $entry->id,
            'items'             => $items,
        ]));
    }

    /**
     * Quarantine entries that can still take a (new) repair order:
     * fewer than MAX_REPAIRS active repair orders AND at least one repair line with quantity left.
     * Entries whose lines are all already on repair orders are not returned.
     *
     * @return int[]
     */
    public function repairableQuarantineEntryIds(?int $excludeOrderId = null): array
    {
        $entryFk = (new QuarantineEntry())->items()->getForeignKeyName();

         $lines = QuarantineItem::query()
            ->where('decision', 'repair')
            ->whereNotIn($entryFk, QuarantineEntry::query()->where('status', 'cancelled')->select('id'))
            ->get(['id', $entryFk, 'decisionQty', 'conversionFactor']);

        if ($lines->isEmpty()) {
            return [];
        }

        $used = RepairOrderItem::query()
            ->whereNotNull('quarantineItemId')
            ->whereHas('repairOrder', function ($q) use ($excludeOrderId) {
                $q->where('status', '!=', 'cancelled')
                    ->when($excludeOrderId, fn ($inner) => $inner->where('id', '!=', $excludeOrderId));
            })
            ->selectRaw('"quarantineItemId", SUM("baseQuantity") as qty')
            ->groupBy('quarantineItemId')
            ->pluck('qty', 'quarantineItemId');

        $activeCounts = RepairOrder::query()
            ->whereNotNull('quarantineEntryId')
            ->where('status', '!=', 'cancelled')
            ->when($excludeOrderId, fn ($q) => $q->where('id', '!=', $excludeOrderId))
            ->selectRaw('"quarantineEntryId", COUNT(*) as cnt')
            ->groupBy('quarantineEntryId')
            ->pluck('cnt', 'quarantineEntryId');

        $ids = [];

        foreach ($lines->groupBy($entryFk) as $entryId => $entryLines) {
            if ((int) ($activeCounts[$entryId] ?? 0) >= self::MAX_REPAIRS_PER_QUARANTINE) {
                continue;
            }

            $hasRemaining = $entryLines->contains(function ($qi) use ($used) {
                $planned = (float) $qi->decisionQty * (float) ($qi->conversionFactor ?: 1);

                return $planned - (float) ($used[$qi->id] ?? 0) > 0.0001;
            });

            if ($hasRemaining) {
                $ids[] = (int) $entryId;
            }
        }

        return $ids;
    }

    /**
     * Per-line remaining repairable quantity for the order picker.
     */
    public function repairableItems(QuarantineEntry $entry, ?int $excludeOrderId = null): array
    {
        $activeCount = RepairOrder::query()
            ->where('quarantineEntryId', $entry->id)
            ->where('status', '!=', 'cancelled')
            ->when($excludeOrderId, fn ($q) => $q->where('id', '!=', $excludeOrderId))
            ->count();

        $lines = $entry->items()->where('decision', 'repair')->get()->map(function ($qi) use ($excludeOrderId) {
            $factor        = (float) ($qi->conversionFactor ?: 1);
            $remainingBase = $this->remainingRepairBaseQty((int) $qi->id, $excludeOrderId);

            return [
                'quarantineItemId' => $qi->id,
                'productId'        => $qi->productId,
                'decisionQty'      => (float) $qi->decisionQty,
                'conversionFactor' => $factor,
                'remainingBase'    => round($remainingBase, 4),
                'remainingQty'     => round($remainingBase / $factor, 4),
            ];
        })->values()->all();

        return [
            'activeRepairCount' => $activeCount,
            'maxRepairs'        => self::MAX_REPAIRS_PER_QUARANTINE,
            'canCreate'         => $activeCount < self::MAX_REPAIRS_PER_QUARANTINE
                && collect($lines)->contains(fn ($line) => $line['remainingQty'] > 0.0001),
            'items'             => $lines,
        ];
    }

    public function update(RepairOrder $order, array $data): RepairOrder
    {
        $this->ensureDraft($order, 'Only draft repair orders can be updated.');

        $this->ensureExternalVendorPresent(
            $data['repairType'] ?? $order->repairType,
            $data['repairVendorId'] ?? $order->repairVendorId,
        );

        $order->update(collect($data)->only([
            'companyId', 'quarantineEntryId', 'repairDate', 'repairType', 'repairVendorId', 'description',
            'estimatedDays', 'expectedCompletionDate', 'returnSectorId', 'remarks',
        ])->all());

        return $order->fresh(['items.product', 'items.quarantineItem', 'quarantineEntry.sector', 'company']);
    }

    public function delete(RepairOrder $order): bool
    {
        $this->ensureDraft($order, 'Only draft repair orders can be deleted.');

        $order->materials()->delete();

        return $order->delete();
    }

    /* ---------- item management ---------- */

    public function addItem(RepairOrder $order, array $data): RepairOrderItem
    {
        $this->ensureDraft($order, 'Items can only be added to draft repair orders.');

        $quantity = (float) ($data['quantity'] ?? 0);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        $this->assertWithinRemaining([[
            'quarantineItemId' => $data['quarantineItemId'] ?? null,
            'quantity'         => $quantity,
            'conversionFactor' => $data['conversionFactor'] ?? 1,
        ]]);

        $item = $order->items()->create([
            'quarantineItemId'    => $data['quarantineItemId'] ?? null,
            'productId'           => $data['productId'],
            'quantity'            => $quantity,
            'uomId'               => app(UomResolverService::class)->resolveUomId(
                $data['uomId'] ?? null,
                $data['uom'] ?? null,
                (int) $data['productId'],
                (int) $order->companyId
            ),
            'conversionFactor'    => (float) ($data['conversionFactor'] ?? 1),
            'baseQuantity'        => (float) (($data['quantity'] ?? 0) * (float) ($data['conversionFactor'] ?? 1)),
            'unitCost'            => $data['unitCost'] ?? 0,
            'estimatedRepairCost' => $data['estimatedRepairCost'] ?? 0,
            'batchNo'             => $data['batchNo'] ?? null,
            'serialNo'            => $data['serialNo'] ?? null,
            'remarks'             => $data['remarks'] ?? null,
        ]);

        // Per-serial registry: serials named on a repair line.
        if (!empty($data['serialNo'])) {
            app(ProductSerialService::class)->register((int) $data['productId'], (string) $data['serialNo'], [
                'companyId' => $order->companyId,
                'sectorId' => $order->returnSectorId,
                'batchNo' => $data['batchNo'] ?? null,
                'status' => \App\Models\ProductSerial::STATUS_IN_REPAIR,
            ]);
        }

        $order->calculateTotals();

        return $item->fresh('product');
    }

    public function updateItem(RepairOrder $order, RepairOrderItem $item, array $data): RepairOrderItem
    {
        $this->ensureDraft($order, 'Items can only be updated on draft repair orders.');

        if ((int) $item->repairOrderId !== (int) $order->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this repair order.'],
            ]);
        }

        $quantity = (float) ($data['quantity'] ?? $item->quantity);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        $this->assertWithinRemaining([[
            'quarantineItemId' => $data['quarantineItemId'] ?? $item->quarantineItemId,
            'quantity'         => $quantity,
            'conversionFactor' => $data['conversionFactor'] ?? $item->conversionFactor ?? 1,
        ]], (int) $item->id);

        $item->update([
            'quarantineItemId'    => $data['quarantineItemId'] ?? $item->quarantineItemId,
            'productId'           => $data['productId'] ?? $item->productId,
            'quantity'            => $quantity,
            'uomId'               => app(UomResolverService::class)->resolveUomId(
                $data['uomId'] ?? null,
                $data['uom'] ?? null,
                (int) ($data['productId'] ?? $item->productId),
                (int) $order->companyId
            ) ?? $item->uomId,
            'conversionFactor'    => (float) ($data['conversionFactor'] ?? $item->conversionFactor ?? 1),
            'baseQuantity'        => (float) (($data['quantity'] ?? $item->quantity ?? 0) * (float) ($data['conversionFactor'] ?? $item->conversionFactor ?? 1)),
            'unitCost'            => $data['unitCost'] ?? $item->unitCost,
            'estimatedRepairCost' => $data['estimatedRepairCost'] ?? $item->estimatedRepairCost,
            'batchNo'             => $data['batchNo'] ?? $item->batchNo,
            'serialNo'            => $data['serialNo'] ?? $item->serialNo,
            'remarks'             => $data['remarks'] ?? $item->remarks,
        ]);

        $order->calculateTotals();

        return $item->fresh(['product', 'quarantineItem']);
    }

    public function removeItem(RepairOrder $order, RepairOrderItem $item): bool
    {
        $this->ensureDraft($order, 'Items can only be removed from draft repair orders.');

        if ((int) $item->repairOrderId !== (int) $order->id) {
            throw ValidationException::withMessages([
                'item' => ['The item does not belong to this repair order.'],
            ]);
        }

        $deleted = $item->delete();

        if ($deleted) {
            $order->calculateTotals();
        }

        return $deleted;
    }

    /* ---------- partial-repair helpers ---------- */

    public const MAX_REPAIRS_PER_QUARANTINE = 3;

    private function assertRepairLimit(int $entryId): void
    {
        // Serialise concurrent creates for the same quarantine entry.
        QuarantineEntry::query()->whereKey($entryId)->lockForUpdate()->first(['id']);

        $count = RepairOrder::query()
            ->where('quarantineEntryId', $entryId)
            ->where('status', '!=', 'cancelled')
            ->count();

        if ($count >= self::MAX_REPAIRS_PER_QUARANTINE) {
            throw ValidationException::withMessages([
                'quarantineEntryId' => ['A quarantine entry can have at most ' . self::MAX_REPAIRS_PER_QUARANTINE . ' active repair orders.'],
            ]);
        }
    }

    /**
     * Quantity (base units) of a quarantine line that is still free to be put on a repair order.
     * Cancelled and deleted repair orders release their quantity.
     */
    private function remainingRepairBaseQty(int $quarantineItemId, ?int $excludeOrderId = null, ?int $excludeItemId = null): float
    {
        $qi = QuarantineItem::query()->find($quarantineItemId);

        if (!$qi || $qi->decision !== 'repair') {
            return 0.0;
        }

        $planned = (float) $qi->decisionQty * (float) ($qi->conversionFactor ?: 1);

        $used = (float) RepairOrderItem::query()
            ->where('quarantineItemId', $quarantineItemId)
            ->when($excludeItemId, fn ($q) => $q->where('id', '!=', $excludeItemId))
            ->whereHas('repairOrder', function ($q) use ($excludeOrderId) {
                $q->where('status', '!=', 'cancelled')
                    ->when($excludeOrderId, fn ($inner) => $inner->where('id', '!=', $excludeOrderId));
            })
            ->sum('baseQuantity');

        return max(0.0, $planned - $used);
    }

    private function assertWithinRemaining(array $items, ?int $excludeItemId = null): void
    {
        $requested = [];

        foreach ($items as $row) {
            $qid = (int) ($row['quarantineItemId'] ?? 0);

            if (!$qid) {
                continue;
            }

            $requested[$qid] = ($requested[$qid] ?? 0.0)
                + ((float) ($row['quantity'] ?? 0) * (float) (($row['conversionFactor'] ?? 1) ?: 1));
        }

        foreach ($requested as $qid => $requestedBase) {
            $remaining = $this->remainingRepairBaseQty($qid, null, $excludeItemId);

            if ($requestedBase > $remaining + 0.0001) {
                throw ValidationException::withMessages([
                    'items' => ["Only {$remaining} (base units) is left to repair on quarantine line #{$qid}; {$requestedBase} requested."],
                ]);
            }
        }
    }

    /* ---------- materials ---------- */

    private const MATERIAL_EDITABLE_STATUSES = ['draft', 'approved', 'in_repair'];

    /**
     * Sector the repair materials are issued from: the quarantine sector of the source entry.
     */
    public function materialSourceSectorId(RepairOrder $order): ?int
    {
        $order->loadMissing('quarantineEntry');
        $entry = $order->quarantineEntry;

        $sectorId = (int) ($entry?->quarantineSectorId ?: $entry?->sectorId ?: $order->returnSectorId);

        return $sectorId ?: null;
    }

    /**
     * Stock position per product in the material source sector (available pool),
     * minus what other open repair orders have already reserved.
     * Quantities are in base units.
     */
    public function materialStockSnapshot(int $companyId, ?int $sectorId, array $productIds, ?int $excludeOrderId = null): array
    {
        $productIds = array_values(array_unique(array_filter(array_map('intval', $productIds))));

        $sector = $sectorId ? Sector::query()->find($sectorId) : null;

        $result = [
            'sectorId'   => $sectorId,
            'sectorName' => $sector?->name ?? $sector?->salesPointName,
            'items'      => [],
        ];

        if (!$sectorId || empty($productIds)) {
            return $result;
        }

        $inStock = Stock::query()
            ->where('companyId', $companyId)
            ->where('sectorId', $sectorId)
            ->where('stockPool', Stock::POOL_AVAILABLE) // VERIFY constant name
            ->whereIn('productId', $productIds)
            ->selectRaw('"productId", SUM("availableQty") as qty')
            ->groupBy('productId')
            ->pluck('qty', 'productId');

        $reserved = RepairOrderMaterial::query()
            ->where('status', 'reserved')
            ->where('sectorId', $sectorId)
            ->whereIn('productId', $productIds)
            ->when($excludeOrderId, fn ($q) => $q->where('repairOrderId', '!=', $excludeOrderId))
            ->selectRaw('"productId", SUM("baseQuantity") as qty')
            ->groupBy('productId')
            ->pluck('qty', 'productId');

        foreach ($productIds as $productId) {
            $available = (float) ($inStock[$productId] ?? 0);
            $held      = (float) ($reserved[$productId] ?? 0);

            $result['items'][] = [
                'productId'    => $productId,
                'availableQty' => round($available, 4),
                'reservedQty'  => round($held, 4),
                'freeQty'      => round(max(0.0, $available - $held), 4),
            ];
        }

        return $result;
    }

    public function materialStockForEntry(QuarantineEntry $entry, array $productIds, ?int $excludeOrderId = null): array
    {
        $sectorId = (int) ($entry->quarantineSectorId ?: $entry->sectorId) ?: null;

        return $this->materialStockSnapshot((int) $entry->companyId, $sectorId, $productIds, $excludeOrderId);
    }

    public function materialStockForOrder(RepairOrder $order, array $productIds): array
    {
        return $this->materialStockSnapshot(
            (int) $order->companyId,
            $this->materialSourceSectorId($order),
            $productIds,
            (int) $order->id
        );
    }

    public function addMaterial(RepairOrder $order, array $data): RepairOrderMaterial
    {
        return DB::transaction(function () use ($order, $data) {
            $this->ensureMaterialsEditable($order);

            $material = $this->createMaterial($order, $data);
            $order->calculateTotals();

            return $material->fresh(['product', 'unit']);
        });
    }

    public function updateMaterial(RepairOrder $order, RepairOrderMaterial $material, array $data): RepairOrderMaterial
    {
        return DB::transaction(function () use ($order, $material, $data) {
            $this->ensureMaterialsEditable($order);
            $this->ensureMaterialBelongsAndOpen($order, $material);

            $quantity  = (float) ($data['quantity'] ?? $material->quantity);
            $productId = (int) ($data['productId'] ?? $material->productId);
            $factor    = (float) (($data['conversionFactor'] ?? $material->conversionFactor) ?: 1);

            if ($quantity <= 0) {
                throw ValidationException::withMessages([
                    'quantity' => ['Material quantity must be greater than zero.'],
                ]);
            }

            if (!empty($data['repairOrderItemId']) && !$order->items()->whereKey($data['repairOrderItemId'])->exists()) {
                throw ValidationException::withMessages([
                    'repairOrderItemId' => ['The selected repair item does not belong to this repair order.'],
                ]);
            }

            $batchNo  = array_key_exists('batchNo', $data) ? $data['batchNo'] : $material->batchNo;
            $sectorId = !empty($data['sectorId']) ? (int) $data['sectorId'] : (int) $material->sectorId;

            $this->assertMaterialStockAvailable(
                $order,
                $productId,
                $sectorId,
                round($quantity * $factor, 4),
                $batchNo,
                (int) $material->id
            );

            $material->update([
                'repairOrderItemId' => array_key_exists('repairOrderItemId', $data) ? ($data['repairOrderItemId'] ?: null) : $material->repairOrderItemId,
                'productId'         => $productId,
                'sectorId'          => $sectorId,
                'quantity'          => $quantity,
                'uomId'             => app(UomResolverService::class)->resolveUomId(
                    $data['uomId'] ?? null,
                    $data['uom'] ?? null,
                    $productId,
                    (int) $order->companyId
                ) ?? $material->uomId,
                'conversionFactor'  => $factor,
                'unitCost'          => $data['unitCost'] ?? $material->unitCost,
                'batchNo'           => $batchNo,
                'serialNo'          => array_key_exists('serialNo', $data) ? $data['serialNo'] : $material->serialNo,
                'purpose'           => array_key_exists('purpose', $data) ? $data['purpose'] : $material->purpose,
                'remarks'           => array_key_exists('remarks', $data) ? $data['remarks'] : $material->remarks,
            ]);

            $order->calculateTotals();

            return $material->fresh(['product', 'unit']);
        });
    }

    public function removeMaterial(RepairOrder $order, RepairOrderMaterial $material): bool
    {
        return DB::transaction(function () use ($order, $material) {
            $this->ensureMaterialsEditable($order);
            $this->ensureMaterialBelongsAndOpen($order, $material);

            $deleted = (bool) $material->delete();
            $order->calculateTotals();

            return $deleted;
        });
    }

    private function createMaterial(RepairOrder $order, array $data): RepairOrderMaterial
    {
        $quantity = (float) ($data['quantity'] ?? 0);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'materials' => ['Material quantity must be greater than zero.'],
            ]);
        }

        if (!empty($data['repairOrderItemId']) && !$order->items()->whereKey($data['repairOrderItemId'])->exists()) {
            throw ValidationException::withMessages([
                'materials' => ['The selected repair item does not belong to this repair order.'],
            ]);
        }

        // Caller may pick the stock sector; otherwise fall back to the quarantine sector.
        $sectorId = !empty($data['sectorId'])
            ? (int) $data['sectorId']
            : $this->materialSourceSectorId($order);

        if (!$sectorId) {
            throw ValidationException::withMessages([
                'materials' => ['A quarantine sector is required to issue repair materials.'],
            ]);
        }

        $productId = (int) $data['productId'];
        $factor    = (float) (($data['conversionFactor'] ?? 1) ?: 1);
        $baseQty   = round($quantity * $factor, 4);

        $this->assertMaterialStockAvailable($order, $productId, $sectorId, $baseQty, $data['batchNo'] ?? null);

        return $order->materials()->create([
            'repairOrderItemId' => $data['repairOrderItemId'] ?? null,
            'productId'         => $productId,
            'quantity'          => $quantity,
            'uomId'             => app(UomResolverService::class)->resolveUomId(
                $data['uomId'] ?? null,
                $data['uom'] ?? null,
                $productId,
                (int) $order->companyId
            ),
            'conversionFactor'  => $factor,
            'baseQuantity'      => $baseQty,
            'unitCost'          => (float) ($data['unitCost'] ?? 0),
            'batchNo'           => $data['batchNo'] ?? null,
            'serialNo'          => $data['serialNo'] ?? null,
            'sectorId'          => $sectorId,
            'purpose'           => $data['purpose'] ?? null,
            'remarks'           => $data['remarks'] ?? null,
            'status'            => 'reserved',
        ]);
    }

    private function ensureMaterialsEditable(RepairOrder $order): void
    {
        if (!in_array($order->status, self::MATERIAL_EDITABLE_STATUSES, true)) {
            throw ValidationException::withMessages([
                'status' => ['Materials can only be changed while the repair order is draft, approved, or in repair.'],
            ]);
        }
    }

    private function ensureMaterialBelongsAndOpen(RepairOrder $order, RepairOrderMaterial $material): void
    {
        if ((int) $material->repairOrderId !== (int) $order->id) {
            throw ValidationException::withMessages([
                'material' => ['The material does not belong to this repair order.'],
            ]);
        }

        if ($material->status !== 'reserved') {
            throw ValidationException::withMessages([
                'material' => ['Only reserved materials can be changed.'],
            ]);
        }
    }

    /**
     * Stock in the quarantine sector minus what other open repair orders already reserved.
     */
    private function assertMaterialStockAvailable(
        RepairOrder $order,
        int $productId,
        int $sectorId,
        float $baseQty,
        ?string $batchNo = null,
        ?int $excludeMaterialId = null
    ): void {
        $inStock = (float) Stock::query()
            ->where('companyId', $order->companyId)
            ->where('sectorId', $sectorId)
            ->where('productId', $productId)
            ->where('stockPool', Stock::POOL_AVAILABLE) // VERIFY constant name
            ->when($batchNo, fn ($q) => $q->where('batchNo', $batchNo))
            ->sum('availableQty');

        $reserved = (float) RepairOrderMaterial::query()
            ->where('status', 'reserved')
            ->where('sectorId', $sectorId)
            ->where('productId', $productId)
            ->when($excludeMaterialId, fn ($q) => $q->where('id', '!=', $excludeMaterialId))
            ->sum('baseQuantity');

        if ($baseQty > ($inStock - $reserved) + 0.0001) {
            $free = max(0.0, $inStock - $reserved);

            throw ValidationException::withMessages([
                'materials' => ["Not enough stock in the selected sector for this material (free: {$free}, needed: {$baseQty})."],
            ]);
        }
    }

    /**
     * Called from complete(): every reserved material is deducted from the quarantine sector
     * and marked consumed, inside the same transaction as the outcome recording.
     */
    private function consumeMaterials(RepairOrder $order): void
    {
        $materials = $order->materials()->where('status', 'reserved')->with('product')->get();

        foreach ($materials as $material) {
            $sectorId = (int) ($material->sectorId ?: $this->materialSourceSectorId($order));

            $this->deductMaterialStock($order, $material, $sectorId);
            $material->update(['status' => 'consumed']);
        }
    }

    /**
     * NOTE: replace the body with the same deduction call your Stock Issue module uses if it
     * touches more than `availableQty` (e.g. a total/on-hand column).
     */
    private function deductMaterialStock(RepairOrder $order, RepairOrderMaterial $material, int $sectorId): void
    {
        $needed = (float) $material->baseQuantity;

        $rows = Stock::query()
            ->where('companyId', $order->companyId)
            ->where('sectorId', $sectorId)
            ->where('productId', $material->productId)
            ->where('stockPool', Stock::POOL_AVAILABLE) // VERIFY constant name
            ->where('availableQty', '>', 0)
            ->when($material->batchNo, fn ($q) => $q->where('batchNo', $material->batchNo))
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        if ((float) $rows->sum('availableQty') + 0.0001 < $needed) {
            $name = $material->product?->productName ?? "#{$material->productId}";

            throw ValidationException::withMessages([
                'materials' => ["Not enough stock in the selected sector to consume material {$name}."],
            ]);
        }

        $factor       = (float) ($material->conversionFactor ?: 1);
        $baseUnitCost = (float) $material->unitCost / $factor;

        foreach ($rows as $stock) {
            if ($needed <= 0.00001) {
                break;
            }

            $take = min($needed, (float) $stock->availableQty);

            $stock->decrement('availableQty', $take);

            StockLedger::record([
                'referenceNo'     => $order->repairNo,
                'transactionType' => 'issue', // existing allowed ledger type (same one StockLedgerService counts as issued); documentType marks it as a repair order
                'productId'       => $material->productId,
                'sectorId'        => $sectorId,
                'companyId'       => $order->companyId,
                'stockId'         => $stock->id,
                'transactionDate' => now()->toDateString(),
                'inQty'           => 0,
                'outQty'          => $take,
                'unitCost'        => $baseUnitCost > 0 ? $baseUnitCost : (float) ($stock->unitCost ?? 0),
                'documentType'    => RepairOrder::class,
                'documentId'      => $order->id,
            ]);

            $needed -= $take;
        }
    }

    /* ---------- workflow actions ---------- */

    public function submit(RepairOrder $order): RepairOrder
    {
        $this->ensureDraft($order, 'Only draft repair orders can be submitted.');

        if ($order->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one item before submitting.'],
            ]);
        }

        $order->submit();

        return $order->fresh(['items.product']);
    }

    public function approve(RepairOrder $order, int $userId): RepairOrder
    {
        if ($order->status !== 'pending_approval') {
            throw ValidationException::withMessages([
                'status' => ['Only pending-approval orders can be approved.'],
            ]);
        }

        $order->approve($userId);

        return $order->fresh(['items.product']);
    }

    // public function startRepair(RepairOrder $order): RepairOrder
    // {
    //     if ($order->status !== 'approved') {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only approved orders can start repair.'],
    //         ]);
    //     }

    //     return DB::transaction(function () use ($order) {
    //         $sourceSectorId = (int) ($order->quarantineEntry?->sectorId ?? $order->returnSectorId);

    //         foreach ($order->items as $item) {
    //             $quarantineStock = Stock::query()
    //                 ->where('companyId', $order->companyId)
    //                 ->when($sourceSectorId, fn ($query) => $query->where('sectorId', $sourceSectorId))
    //                 ->where('productId', $item->productId)
    //                 ->where('stockPool', Stock::POOL_QUARANTINE)
    //                 ->where('availableQty', '>', 0)
    //                 ->lockForUpdate()
    //                 ->first();

    //             if ($quarantineStock) {
    //                 $this->stockPoolService->transferPool(
    //                     $quarantineStock,
    //                     (float) $item->quantity,
    //                     Stock::POOL_IN_REPAIR,
    //                     $quarantineStock->stockCondition ?? Stock::CONDITION_GOOD,
    //                     [
    //                         'referenceNo' => $order->repairNo,
    //                         'documentType' => RepairOrder::class,
    //                         'documentId' => $order->id,
    //                     ]
    //                 );
    //             }
    //         }

    //         $order->startRepair();

    //         return $order->fresh(['items.product']);
    //     });
    // }


    public function startRepair(RepairOrder $order): RepairOrder
    {
        if ($order->status !== 'approved') {
            throw ValidationException::withMessages([
                'status' => ['Only approved orders can start repair.'],
            ]);
        }

        return DB::transaction(function () use ($order) {
            $order->loadMissing('quarantineEntry', 'items.quarantineItem');
            $entry = $order->quarantineEntry;

            // Do not infer a different source sector when the document is linked
            // to quarantine. Stock's physical sector must be verified.
            $sourceSectorId = (int) ($entry?->sectorId ?? $order->returnSectorId);
            if (!$sourceSectorId) {
                throw ValidationException::withMessages([
                    'sectorId' => ['The repair source sector cannot be resolved.'],
                ]);
            }

            foreach ($order->items as $item) {
                $needed = (float) ($item->baseQuantity ?: $item->quantity * ($item->conversionFactor ?: 1));
                if ($needed <= 0) {
                    throw ValidationException::withMessages([
                        'items' => ["Invalid repair quantity for product #{$item->productId}."],
                    ]);
                }

                // Multiple stock rows can exist for the same product/batch/pool.
                // The former first() implementation picked one row (e.g. qty 1)
                // and attempted to transfer the full requested quantity (e.g. 2).
               $query = Stock::query()
                    ->where('sectorId', $sourceSectorId)
                    ->where('productId', $item->productId)
                    ->where('stockPool', Stock::POOL_QUARANTINE)
                    ->where('availableQty', '>', 0);

                // Preferred batch/lot drains first; any other batch (or no batch) covers the rest.
                $batch = trim((string) ($item->batchNo ?: $item->quarantineItem?->batchNo ?: ''));
                $lot   = trim((string) ($item->quarantineItem?->lotNo ?: ''));

                if ($batch !== '') {
                    $query->orderByRaw('CASE WHEN "batchNo" = ? THEN 0 ELSE 1 END', [$batch]);
                }
                if ($lot !== '') {
                    $query->orderByRaw('CASE WHEN "lotNo" = ? THEN 0 ELSE 1 END', [$lot]);
                }

                $rows = $query->orderBy('id')->lockForUpdate()->get();
                $available = (float) $rows->sum(fn ($stock) => (float) $stock->availableQty);

                if ($available + 0.0001 < $needed) {
                    throw ValidationException::withMessages([
                        'items' => [sprintf(
                            'Repair quarantine stock is insufficient for product #%d, batch %s, sector #%d: available %.4f, required %.4f. The Current Stock Recheck total may include a different pool, sector, or other batches.',
                            (int) $item->productId,
                            $batch ?: '(any)',
                            $sourceSectorId,
                            $available,
                            $needed
                        )],
                    ]);
                }

                $remaining = $needed;
                foreach ($rows as $stock) {
                    if ($remaining <= 0.0001) {
                        break;
                    }
                    $take = min($remaining, (float) $stock->availableQty);
                    if ($take <= 0) {
                        continue;
                    }
                    $this->stockPoolService->transferPool(
                        $stock,
                        $take,
                        Stock::POOL_IN_REPAIR,
                        $stock->stockCondition ?? Stock::CONDITION_GOOD,
                        [
                            'referenceNo' => $order->repairNo,
                            'documentType' => RepairOrder::class,
                            'documentId' => $order->id,
                            'transactionTypeOut' => 'quarantine_out',
                            'transactionTypeIn' => 'repair_in',
                        ]
                    );
                    $remaining -= $take;
                }
            }

            $order->startRepair();
            return $order->fresh(['items.product']);
        });
    }

    /**
     * Record repair outcomes on each item and mark the order as completed.
     */
    public function complete(RepairOrder $order, int $userId, array $itemOutcomes = []): RepairOrder
    {
        if ($order->status !== 'in_repair') {
            throw ValidationException::withMessages([
                'status' => ['Only in-repair orders can be completed.'],
            ]);
        }

        return DB::transaction(function () use ($order, $userId, $itemOutcomes) {
            $items = $order->items()->get()->keyBy('id');

            if ($items->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => ['Add at least one repair item before completing the order.'],
                ]);
            }

            $outcomesByItemId = collect($itemOutcomes)
                ->filter(fn ($outcome) => isset($outcome['id']))
                ->keyBy(fn ($outcome) => (int) $outcome['id']);

            if ($outcomesByItemId->count() !== $items->count()) {
                throw ValidationException::withMessages([
                    'itemOutcomes' => ['Record repaired and failed quantities for every repair item before completing the order.'],
                ]);
            }

            foreach ($items as $itemId => $item) {
                $outcome = $outcomesByItemId->get((int) $itemId);

                if (!$outcome) {
                    throw ValidationException::withMessages([
                        'itemOutcomes' => ["Repair outcome is missing for item {$itemId}."],
                    ]);
                }

                $repairedQty = (float) ($outcome['repairedQty'] ?? 0);
                $failedQty = (float) ($outcome['failedQty'] ?? 0);
                // Actual cost defaults to estimated repair cost + this line's material cost
                // when the client did not send one.
                $actualRepairCost = isset($outcome['actualRepairCost']) && $outcome['actualRepairCost'] !== ''
                    ? (float) $outcome['actualRepairCost']
                    : round(
                        (float) $item->estimatedRepairCost
                        + (float) $order->materials()
                            ->where('repairOrderItemId', $item->id)
                            ->whereIn('status', ['reserved', 'consumed'])
                            ->sum('totalCost'),
                        4
                    );

                if ($repairedQty < 0 || $failedQty < 0) {
                    throw ValidationException::withMessages([
                        'itemOutcomes' => ["Repair outcome quantities for item {$itemId} must be zero or greater."],
                    ]);
                }

                if ($actualRepairCost < 0) {
                    throw ValidationException::withMessages([
                        'itemOutcomes' => ["Actual repair cost for item {$itemId} must be zero or greater."],
                    ]);
                }

                // Units already sent back to stock while the order was in repair are part of the repaired total.
                $alreadyReleased = $this->releasedQty($item);

                if ($repairedQty + 0.0001 < $alreadyReleased) {
                    throw ValidationException::withMessages([
                        'itemOutcomes' => ["Item {$itemId}: repaired quantity cannot be lower than the {$alreadyReleased} unit(s) already sent back to stock."],
                    ]);
                }

                if (abs(($repairedQty + $failedQty) - (float) $item->quantity) > 0.0001) {
                    throw ValidationException::withMessages([
                        'itemOutcomes' => ["Repair outcome quantities for item {$itemId} must exactly match the queued quantity."],
                    ]);
                }

                $requestedOutcome = $outcome['repairOutcome'] ?? null;

                if (in_array($requestedOutcome, ['scrap_sale', 'wastage'], true) && $repairedQty > 0) {
                    throw ValidationException::withMessages([
                        'itemOutcomes' => ["Item {$itemId}: Scrap Sale / Wastage apply to the whole line, so repaired quantity must be zero. Use Partially Repaired instead."],
                    ]);
                }

                // Where the failed units go. A whole-line Scrap Sale / Wastage outcome decides it;
                // for a partial repair the user picks (default wastage).
                $failedDisposition = null;

                if ($failedQty > 0) {
                    $failedDisposition = in_array($requestedOutcome, ['scrap_sale', 'wastage'], true)
                        ? $requestedOutcome
                        : ($outcome['failedDisposition'] ?? 'wastage');

                    if (!in_array($failedDisposition, ['scrap_sale', 'wastage', 'return_to_sector'], true)) {
                        throw ValidationException::withMessages([
                            'itemOutcomes' => ["Invalid action for failed quantity on item {$itemId}."],
                        ]);
                    }
                }

                $item->markRepaired(
                    $repairedQty,
                    $failedQty,
                    $actualRepairCost,
                    $outcome['repairNotes'] ?? null,
                    $failedDisposition,
                );
            }

            $this->consumeMaterials($order);

            $order->calculateTotals();
            $order->complete($userId);

            // Unrepairable units: pull them out of the in-repair pool and raise a draft wastage.
            $wastage   = $this->createDraftWastageForFailedItems($order, $userId);
            $scrapSale = $this->createDraftScrapSaleForFailedItems($order, $userId);
            $this->returnFailedToQuarantine($order);

            $fresh = $order->fresh(['items.product']);

            if ($wastage) {
                $fresh->setAttribute('autoWastage', [
                    'id'        => $wastage->id,
                    'wastageNo' => $wastage->wastageNo,
                ]);
            }

            if ($scrapSale) {
                $fresh->setAttribute('autoScrapSale', [
                    'id'     => $scrapSale->id,
                    'saleNo' => $scrapSale->saleNo,
                ]);
            }

            // PCNS: the outbox row commits with the completion.
            $eventKey = \App\Pcns\Events::key('repair_order.completed');
            if (\App\Pcns\Outbox::enabled($eventKey)) {
                $record = \App\Pcns\Events::repairOrder($order->id);
                if ($record) {
                    \App\Pcns\Outbox::emit($eventKey, $record);
                }
            }

            return $fresh;
        });
    }

    /**
     * Failed (unrepairable) quantities from a completed repair become a DRAFT wastage.
     *
     * 1. Failed units are moved IN_REPAIR -> QUARANTINE (mirror of startRepair), because
     *    WastageService only deducts quarantine-sourced wastage from the quarantine pool.
     * 2. One draft wastage per repair order is created against the source quarantine entry,
     *    with one line per item that has failedQty > 0.
     *
     * Nothing is deducted here; stock only leaves when the wastage is submitted and approved.
     * Runs inside complete()'s transaction, so any failure rolls the whole completion back.
     */
    private function createDraftWastageForFailedItems(RepairOrder $order, int $userId): ?Wastage
    {
        // Only lines whose failed units go to wastage (legacy rows with no disposition count as wastage).
        $failedItems = $order->items()
            ->where('failedQty', '>', 0)
            ->where(function ($q) {
                $q->whereNull('failedDisposition')->orWhere('failedDisposition', 'wastage');
            })
            ->get();

        if ($failedItems->isEmpty()) {
            return null;
        }

        $order->loadMissing('quarantineEntry');
        $entry    = $order->quarantineEntry;
        $sectorId = (int) ($entry?->sectorId ?? $order->returnSectorId);

        // Quarantine-sourced wastage needs the entry + its sector. Manual repair orders
        // without a quarantine entry cannot be auto-routed.
        if (!$entry || !$sectorId) {
            Log::warning('Repair order has failed items but no quarantine entry; draft wastage not created.', [
                'repairOrderId' => $order->id,
            ]);

            return null;
        }

        foreach ($failedItems as $item) {
            $repairStock = Stock::query()
                ->where('companyId', $order->companyId)
                ->where('sectorId', $sectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_IN_REPAIR)
                ->where('availableQty', '>', 0)
                ->lockForUpdate()
                ->first();

            // If startRepair never moved this line, the units are still in quarantine already.
            if ($repairStock) {
                $this->stockPoolService->transferPool(
                    $repairStock,
                    min((float) $item->failedQty, (float) $repairStock->availableQty),
                    Stock::POOL_QUARANTINE,
                    $repairStock->stockCondition ?? Stock::CONDITION_GOOD,
                    [
                        'referenceNo'  => $order->repairNo,
                        'documentType' => RepairOrder::class,
                        'documentId'   => $order->id,
                    ]
                );
            }
        }

        $wastageService = app(WastageService::class);

        $wastage = $wastageService->create([
            'companyId'          => $order->companyId,
            'sectorId'           => $sectorId,
            'wastageDate'        => now()->toDateString(),
            'wastageType'        => 'other',
            'reason'             => 'Unrepairable after repair',
            'description'        => "Auto-created from repair order {$order->repairNo}: units recorded as unrepairable.",
            'referenceType'      => QuarantineEntry::class,
            'referenceId'        => $entry->id,
            'quarantineEntryIds' => [$entry->id],
            'status'             => 'draft',
            'createdBy'          => $userId,
        ]);

        foreach ($failedItems as $item) {
            $wastageService->addItem($wastage, [
                'productId'         => $item->productId,
                'quantity'          => (float) $item->failedQty,
                'conversionFactor'  => (float) ($item->conversionFactor ?: 1),
                'unitCost'          => (float) $item->unitCost,
                'batchNo'           => $item->batchNo,
                'quarantineEntryId' => $entry->id,
                'remarks'           => $item->repairNotes ?: "Unrepairable (repair order {$order->repairNo})",
            ]);
        }

        return $wastage->fresh('items');
    }

    /**
     * Lines whose outcome is "Scrap Sale" become a DRAFT scrap sale against the source quarantine entry.
     * Units are moved IN_REPAIR -> QUARANTINE first (same as the wastage route); nothing is sold
     * until the operator sets the buyer and price on the draft and confirms it.
     */
    private function createDraftScrapSaleForFailedItems(RepairOrder $order, int $userId): ?ScrapSale
    {
        $scrapItems = $order->items()
            ->where('failedQty', '>', 0)
            ->where('failedDisposition', 'scrap_sale')
            ->get();

        if ($scrapItems->isEmpty()) {
            return null;
        }

        $order->loadMissing('quarantineEntry');
        $entry    = $order->quarantineEntry;
        $sectorId = (int) ($entry?->sectorId ?? $order->returnSectorId);

        if (!$entry || !$sectorId) {
            Log::warning('Repair order has scrap-sale items but no quarantine entry; draft scrap sale not created.', [
                'repairOrderId' => $order->id,
            ]);

            return null;
        }

        foreach ($scrapItems as $item) {
            $repairStock = Stock::query()
                ->where('companyId', $order->companyId)
                ->where('sectorId', $sectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_IN_REPAIR)
                ->where('availableQty', '>', 0)
                ->lockForUpdate()
                ->first();

            if ($repairStock) {
                $this->stockPoolService->transferPool(
                    $repairStock,
                    min((float) $item->failedQty, (float) $repairStock->availableQty),
                    Stock::POOL_QUARANTINE,
                    $repairStock->stockCondition ?? Stock::CONDITION_GOOD,
                    [
                        'referenceNo'  => $order->repairNo,
                        'documentType' => RepairOrder::class,
                        'documentId'   => $order->id,
                    ]
                );
            }
        }

        return app(ScrapSaleService::class)->create([
            'companyId'          => $order->companyId,
            'saleDate'           => now()->toDateString(),
            'quarantineEntryIds' => [$entry->id],
            'buyerName'          => 'To be assigned', // ScrapSaleService requires a buyer; operator replaces it on the draft
            'saleTotalAmount'    => 0,
            'description'        => "Auto-created from repair order {$order->repairNo}: unrepairable units for scrap sale.",
            'createdBy'          => $userId,
            'items'              => $scrapItems->map(fn ($item) => [
                'productId'        => $item->productId,
                'quantity'         => (float) $item->failedQty,
                'uomId'            => $item->uomId,
                'conversionFactor' => (float) ($item->conversionFactor ?: 1),
                'unitPrice'        => 0,
                'batchNo'          => $item->batchNo,
                'remarks'          => $item->repairNotes ?: "Unrepairable (repair order {$order->repairNo})",
            ])->all(),
        ]);
    }

    /**
     * Failed units the user chose to "return to sector": moved IN_REPAIR -> QUARANTINE again,
     * with no wastage or scrap sale raised, so they can be re-decided from the quarantine entry.
     */
    private function returnFailedToQuarantine(RepairOrder $order): void
    {
        $items = $order->items()
            ->where('failedQty', '>', 0)
            ->where('failedDisposition', 'return_to_sector')
            ->get();

        if ($items->isEmpty()) {
            return;
        }

        $order->loadMissing('quarantineEntry');
        $sectorId = (int) ($order->quarantineEntry?->sectorId ?? $order->returnSectorId);

        if (!$sectorId) {
            Log::warning('Repair order has return-to-sector items but no source sector.', ['repairOrderId' => $order->id]);

            return;
        }

        foreach ($items as $item) {
            $repairStock = Stock::query()
                ->where('companyId', $order->companyId)
                ->where('sectorId', $sectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_IN_REPAIR)
                ->where('availableQty', '>', 0)
                ->lockForUpdate()
                ->first();

            if ($repairStock) {
                $this->stockPoolService->transferPool(
                    $repairStock,
                    min((float) $item->failedQty, (float) $repairStock->availableQty),
                    Stock::POOL_QUARANTINE,
                    $repairStock->stockCondition ?? Stock::CONDITION_GOOD,
                    [
                        'referenceNo'  => $order->repairNo,
                        'documentType' => RepairOrder::class,
                        'documentId'   => $order->id,
                    ]
                );
            }
        }
    }

    /**
     * Return successfully repaired items back to inventory.
     *
     * @param  array<string, mixed>  $payload
     */
    // public function returnToStock(RepairOrder $order, array $payload, int $userId): RepairOrder
    // {
    //     if ($order->status !== 'completed') {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only completed repair orders can return items to stock.'],
    //         ]);
    //     }

    //     $order->loadMissing(['items', 'quarantineEntry']);

    //     $sourceSectorId = (int) ($order->quarantineEntry?->sectorId ?? $order->returnSectorId);

    //     if (!$sourceSectorId) {
    //         throw ValidationException::withMessages([
    //             'returnSectorId' => ['A source sector must be available to resolve the return destination.'],
    //         ]);
    //     }

    //     $defaults = [
    //         'returnDestination' => $payload['returnDestination'] ?? StockReturnDestinationService::DESTINATION_SOURCE_SECTOR,
    //         'mainSectorId' => $payload['mainSectorId'] ?? null,
    //     ];

    //     $linePayloads = collect($payload['items'] ?? [])->keyBy(fn ($line) => (int) ($line['id'] ?? 0));

    //     return DB::transaction(function () use ($order, $sourceSectorId, $defaults, $linePayloads, $userId) {
    //         foreach ($order->items as $item) {
    //             $line = $linePayloads->get((int) $item->id, []);
    //             $repairedQty = (float) ($line['returnQty'] ?? $item->repairedQty);

    //             if ($repairedQty <= 0) {
    //                 continue;
    //             }

    //             if ($repairedQty > (float) $item->repairedQty) {
    //                 throw ValidationException::withMessages([
    //                     'returnQty' => ["Invalid return quantity for repair item #{$item->id}."],
    //                 ]);
    //             }

    //           $resolved = $this->returnDestinationService->resolveLineDestination(
    //                 $sourceSectorId,
    //                 $defaults,
    //                 $line
    //             );

    //             $returnSectorId = $resolved['returnSectorId'];


    //             $repairStock = Stock::query()
    //                 ->where('companyId', $order->companyId)
    //                 ->where('sectorId', $sourceSectorId)
    //                 ->where('productId', $item->productId)
    //                 ->where('stockPool', Stock::POOL_IN_REPAIR)
    //                 ->where('availableQty', '>', 0)
    //                 ->lockForUpdate()
    //                 ->first();

    //             $ledgerMeta = [
    //                 'referenceNo' => $order->repairNo,
    //                 'documentType' => RepairOrder::class,
    //                 'documentId' => $order->id,
    //             ];

    //             if ($repairStock) {
    //                 $this->returnDestinationService->releaseFromPoolToAvailable(
    //                     $repairStock,
    //                     $repairedQty,
    //                     $returnSectorId,
    //                     Stock::CONDITION_GOOD,
    //                     $ledgerMeta
    //                 );
    //             } else {
    //                 $destStock = $this->stockPoolService->addToAvailablePool([
    //                     'productId' => $item->productId,
    //                     'sectorId' => $returnSectorId,
    //                     'companyId' => $order->companyId,
    //                     'quantity' => $repairedQty,
    //                     'unitCost' => (float) $item->unitCost,
    //                     'batchNo' => $item->batchNo,
    //                     'stockCondition' => Stock::CONDITION_GOOD,
    //                 ]);

    //                 StockLedger::record([
    //                     'referenceNo' => $order->repairNo,
    //                     'transactionType' => 'return_in',
    //                     'productId' => $item->productId,
    //                     'sectorId' => $returnSectorId,
    //                     'companyId' => $order->companyId,
    //                     'stockId' => $destStock->id,
    //                     'transactionDate' => now()->toDateString(),
    //                     'inQty' => $repairedQty,
    //                     'outQty' => 0,
    //                     'unitCost' => (float) $item->unitCost,
    //                     'documentType' => RepairOrder::class,
    //                     'documentId' => $order->id,
    //                 ]);
    //             }

    //             RepairReturnItem::query()->create([
    //                 'repairOrderId' => $order->id,
    //                 'repairOrderItemId' => $item->id,
    //                 'returnQty' => $repairedQty,
    //                 'returnSectorId' => $returnSectorId,
    //                 'returnDestination' => $resolved['returnDestination'],
    //                 'stockCondition' => Stock::CONDITION_GOOD,
    //                 'returnedBy' => $userId,
    //                 'returnedAt' => now(),
    //                 'remarks' => $line['remarks'] ?? null,
    //             ]);
    //         }
    //         $resolvedDefault = $this->returnDestinationService->resolveLineDestination(
    //             $sourceSectorId,
    //             $defaults
    //         );

    //         $order->update(['returnSectorId' => $resolvedDefault['returnSectorId']]);
    //         $order->markReturnedToStock();

    //         return $order->fresh(['items.product', 'returnSector', 'returnItems.returnSector', 'returnItems.repairOrderItem.product']);
    //     });
    // }


    /**
     * Units of a repair line already sent back to stock (in the line's own UOM).
     */
    private function releasedQty(RepairOrderItem $item): float
    {
        return (float) RepairReturnItem::query()
            ->where('repairOrderItemId', $item->id)
            ->sum('returnQty');
    }

    /**
     * Adds a `releasedQty` attribute to every item so the UI can show what was already sent back.
     */
    public function attachReleasedQty(RepairOrder $order): RepairOrder
    {
        $released = RepairReturnItem::query()
            ->where('repairOrderId', $order->id)
            ->selectRaw('"repairOrderItemId", SUM("returnQty") as qty')
            ->groupBy('repairOrderItemId')
            ->pluck('qty', 'repairOrderItemId');

        foreach ($order->items as $item) {
            $item->setAttribute('releasedQty', (float) ($released[$item->id] ?? 0));
        }

        return $order;
    }

    /**
     * Moves repaired units of one line out of the IN_REPAIR pool into available stock
     * and records the return. Shared by releaseRepaired() and returnToStock().
     */
    private function postRepairedUnits(
        RepairOrder $order,
        RepairOrderItem $item,
        float $qty,
        array $line,
        array $defaults,
        int $sourceSectorId,
        int $userId
    ): void {
        $factor = (float) ($item->conversionFactor ?: 1);
        if ($factor <= 0) {
            $factor = 1;
        }

        $baseQty      = $qty * $factor;
        $baseUnitCost = (float) $item->unitCost / $factor;

        $resolved       = $this->returnDestinationService->resolveLineDestination($sourceSectorId, $defaults, $line);
        $returnSectorId = $resolved['returnSectorId'];

        $ledgerMeta = [
            'referenceNo'        => $order->repairNo,
            'documentType'       => RepairOrder::class,
            'documentId'         => $order->id,
            'transactionTypeOut' => 'repair_out',
            'transactionTypeIn'  => 'return_in',
        ];

        $rows = Stock::query()
            ->where('companyId', $order->companyId)
            ->where('sectorId', $sourceSectorId)
            ->where('productId', $item->productId)
            ->where('stockPool', Stock::POOL_IN_REPAIR)
            ->where('availableQty', '>', 0)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        if ($rows->isNotEmpty()) {
            $remaining = $baseQty;

            foreach ($rows as $stock) {
                if ($remaining <= 0.0001) {
                    break;
                }

                $take = min($remaining, (float) $stock->availableQty);

                $this->returnDestinationService->releaseFromPoolToAvailable(
                    $stock,
                    $take,
                    $returnSectorId,
                    Stock::CONDITION_GOOD,
                    $ledgerMeta
                );

                $remaining -= $take;
            }

            if ($remaining > 0.0001) {
                throw ValidationException::withMessages([
                    'returnQty' => ["Not enough in-repair stock to send back for repair item #{$item->id}."],
                ]);
            }
        } else {
            $destStock = $this->stockPoolService->addToAvailablePool([
                'productId'      => $item->productId,
                'sectorId'       => $returnSectorId,
                'companyId'      => $order->companyId,
                'quantity'       => $baseQty,
                'unitCost'       => $baseUnitCost,
                'batchNo'        => $item->batchNo,
                'stockCondition' => Stock::CONDITION_GOOD,
                'uomId'          => $item->product?->unitId ?? null,
            ]);

            StockLedger::record([
                'referenceNo'     => $order->repairNo,
                'transactionType' => 'return_in',
                'productId'       => $item->productId,
                'sectorId'        => $returnSectorId,
                'companyId'       => $order->companyId,
                'stockId'         => $destStock->id,
                'transactionDate' => now()->toDateString(),
                'inQty'           => $baseQty,
                'outQty'          => 0,
                'unitCost'        => $baseUnitCost,
                'documentType'    => RepairOrder::class,
                'documentId'      => $order->id,
            ]);
        }

        RepairReturnItem::query()->create([
            'repairOrderId'     => $order->id,
            'repairOrderItemId' => $item->id,
            'returnQty'         => $qty,
            'baseReturnQty'     => $baseQty,
            'returnSectorId'    => $returnSectorId,
            'returnDestination' => $resolved['returnDestination'],
            'stockCondition'    => Stock::CONDITION_GOOD,
            'returnedBy'        => $userId,
            'returnedAt'        => now(),
            'remarks'           => $line['remarks'] ?? null,
        ]);
    }

    /**
     * Send already-repaired units back to stock while the order is still IN REPAIR.
     * The remaining units stay in the IN_REPAIR pool and the order stays open.
     *
     * @param  array<string, mixed>  $payload
     */
    public function releaseRepaired(RepairOrder $order, array $payload, int $userId): RepairOrder
    {
        if ($order->status !== 'in_repair') {
            throw ValidationException::withMessages([
                'status' => ['Repaired units can only be sent back early while the order is in repair.'],
            ]);
        }

        $order->loadMissing(['items.product', 'quarantineEntry']);
        $sourceSectorId = (int) ($order->quarantineEntry?->sectorId ?? $order->returnSectorId);

        if (!$sourceSectorId) {
            throw ValidationException::withMessages([
                'returnSectorId' => ['A source sector must be available to resolve the return destination.'],
            ]);
        }

        $defaults = [
            'returnDestination' => $payload['returnDestination'] ?? StockReturnDestinationService::DESTINATION_SOURCE_SECTOR,
            'mainSectorId'      => $payload['mainSectorId'] ?? null,
        ];

        $linePayloads = collect($payload['items'] ?? [])->keyBy(fn ($line) => (int) ($line['id'] ?? 0));

        return DB::transaction(function () use ($order, $sourceSectorId, $defaults, $linePayloads, $userId) {
            $posted = false;

            foreach ($order->items as $item) {
                $line = $linePayloads->get((int) $item->id);
                $qty  = (float) ($line['returnQty'] ?? 0);

                if (!$line || $qty <= 0) {
                    continue;
                }

                $open = (float) $item->quantity - $this->releasedQty($item);

                if ($qty > $open + 0.0001) {
                    throw ValidationException::withMessages([
                        'returnQty' => ["Only {$open} unit(s) are still in repair for item #{$item->id}."],
                    ]);
                }

                $this->postRepairedUnits($order, $item, $qty, $line, $defaults, $sourceSectorId, $userId);

                // While the order is in repair, repairedQty tracks the units already sent back.
                $item->update(['repairedQty' => $this->releasedQty($item)]);

                $posted = true;
            }

            if (!$posted) {
                throw ValidationException::withMessages([
                    'items' => ['Enter a quantity for at least one item.'],
                ]);
            }

            return $this->attachReleasedQty($order->fresh([
                'items.product', 'returnSector', 'returnItems.returnSector', 'returnItems.repairOrderItem.product',
            ]));
        });
    }

    /**
     * Return successfully repaired items back to inventory (after the order is completed).
     * Units already sent back through releaseRepaired() are not returned twice.
     *
     * @param  array<string, mixed>  $payload
     */
    public function returnToStock(RepairOrder $order, array $payload, int $userId): RepairOrder
    {
        if ($order->status !== 'completed') {
            throw ValidationException::withMessages([
                'status' => ['Only completed repair orders can return items to stock.'],
            ]);
        }

        $order->loadMissing(['items.product', 'quarantineEntry']);
        $sourceSectorId = (int) ($order->quarantineEntry?->sectorId ?? $order->returnSectorId);

        if (!$sourceSectorId) {
            throw ValidationException::withMessages([
                'returnSectorId' => ['A source sector must be available to resolve the return destination.'],
            ]);
        }

        $defaults = [
            'returnDestination' => $payload['returnDestination'] ?? StockReturnDestinationService::DESTINATION_SOURCE_SECTOR,
            'mainSectorId'      => $payload['mainSectorId'] ?? null,
        ];

        $linePayloads = collect($payload['items'] ?? [])->keyBy(fn ($line) => (int) ($line['id'] ?? 0));

        return DB::transaction(function () use ($order, $sourceSectorId, $defaults, $linePayloads, $userId) {
            foreach ($order->items as $item) {
                $line        = $linePayloads->get((int) $item->id, []);
                $returnable  = max(0.0, (float) $item->repairedQty - $this->releasedQty($item));
                $repairedQty = (float) ($line['returnQty'] ?? $returnable);

                if ($repairedQty <= 0) {
                    continue;
                }

                if ($repairedQty > $returnable + 0.0001) {
                    throw ValidationException::withMessages([
                        'returnQty' => ["Invalid return quantity for repair item #{$item->id}."],
                    ]);
                }

                $this->postRepairedUnits($order, $item, $repairedQty, $line, $defaults, $sourceSectorId, $userId);
            }

            $resolvedDefault = $this->returnDestinationService->resolveLineDestination(
                $sourceSectorId,
                $defaults
            );

            $order->update(['returnSectorId' => $resolvedDefault['returnSectorId']]);
            $order->markReturnedToStock();

            return $order->fresh(['items.product', 'returnSector', 'returnItems.returnSector', 'returnItems.repairOrderItem.product']);
        });
    }

    public function getReturnHistory(RepairOrder $order)
    {
        return RepairReturnItem::query()
            ->where('repairOrderId', $order->id)
            ->with(['repairOrderItem.product', 'returnSector', 'returnedByUser'])
            ->orderByDesc('returnedAt')
            ->get();
    }

    public function cancel(RepairOrder $order): RepairOrder
    {
        if (in_array($order->status, ['returned_to_stock', 'cancelled'], true)) {
            throw ValidationException::withMessages([
                'status' => ['This order cannot be cancelled.'],
            ]);
        }

        if ($order->materials()->where('status', 'consumed')->exists()) {
            throw ValidationException::withMessages([
                'status' => ['Materials on this repair order were already consumed from stock, so it cannot be cancelled.'],
            ]);
        }

        if (RepairReturnItem::query()->where('repairOrderId', $order->id)->exists()) {
            throw ValidationException::withMessages([
                'status' => ['Some repaired units were already returned to stock, so this order cannot be cancelled.'],
            ]);
        }

        $order->materials()->where('status', 'reserved')->update(['status' => 'cancelled']);
        $order->cancel();
        $order->calculateTotals();

        return $order->fresh(['items.product']);
    }

    /* ---------- private helpers ---------- */

    private function ensureDraft(RepairOrder $order, string $message): void
    {
        if ($order->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }

    private function ensureExternalVendorPresent(?string $repairType, mixed $repairVendorId): void
    {
        if (($repairType ?? 'internal') === 'external' && empty($repairVendorId)) {
            throw ValidationException::withMessages([
                'repairVendorId' => ['External repair orders require a vendor or workshop.'],
            ]);
        }
    }
}