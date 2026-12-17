<?php

namespace App\Services;

use App\Models\Disposal;
use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use App\Models\Product;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\RepairOrder;
use App\Models\ScrapSale;
use App\Models\Wastage;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Uses ONLY existing inventory_serials, inventory_serials_transactions, and document rows.
 * Refuses ambiguous/partial serialized actions rather than guessing which unit was sold.
 * Call inside the stock/business workflow transaction.
 */
class QuarantineSerialFlowService
{
    public function __construct(private InventorySerialTransactionService $ledger) {}

    private function tracked(int $productId): bool
    {
        // The ERP's authoritative camelCase flag, not has_serial_tracking.
        return filter_var(Product::query()->whereKey($productId)->value('hasSerialTracking'), FILTER_VALIDATE_BOOLEAN);
    }

    private function names(?string $serialNo): array
    {
        return collect(explode(',', (string) $serialNo))
            ->map(fn ($s) => trim($s))->filter()
            ->unique(fn ($s) => mb_strtolower($s))->values()->all();
    }

    private function assertWholeUnits(float $quantity, int $serialCount, string $context): void
    {
        if (abs($quantity - round($quantity)) > 0.00001 || $serialCount !== (int) round($quantity)) {
            throw ValidationException::withMessages([
                'serialNo' => ["{$context}: {$quantity} units cannot be mapped to {$serialCount} exact serials. For partial outcomes select the precise serial numbers before finalization."],
            ]);
        }
    }

    /** @return array<int, InventorySerial> locked master rows, each existing exactly once */
    private function resolve( int $companyId, int $productId, array $names): array
    {
        $found = [];
        foreach ($names as $number) {
            $serial = InventorySerial::query()
                ->where('companyId', $companyId)->where('productId', $productId)
                ->whereRaw('LOWER("serial_no") = LOWER(?)', [$number])
                ->lockForUpdate()->first();
            if (!$serial) {
                throw ValidationException::withMessages(['serialNo' => ["Serial {$number} not found in inventory_serials; automatic creation is forbidden."]]);
            }
            if (isset($found[$serial->id])) {
                throw ValidationException::withMessages(['serialNo' => ["Repeated serial {$number} across document lines."]]);
            }
            $found[$serial->id] = $serial;
        }
        return $found;
    }

    private function scrapQuarantineLine(array $entryIds, int $productId, ?string $batchNo, ?string $remarks): QuarantineItem
    {
        $entryIds = array_values(array_unique(array_filter(array_map('intval', $entryIds))));
        if (!$entryIds) {
            throw ValidationException::withMessages(['serialNo' => ['Link the scrap sale to a quarantine entry.']]);
        }

        $query = QuarantineItem::query()
            ->whereIn('quarantineEntryId', $entryIds)
            ->where('productId', $productId)
            ->whereNotNull('serialNo')->where('serialNo', '!=', '');
        if ($batchNo !== null && trim($batchNo) !== '') {
            $query->where('batchNo', $batchNo);
        }

        // Optional, explicit marker carried by the EXISTING scrap_sale_items.remarks.
        // Example: "From QRN-261100117 [QI:1234]".
        // Never allow a free-form product match to override the exact source.
        if (preg_match('/\[QI:(\d+)\]/i', (string) $remarks, $match)) {
            $line = (clone $query)->whereKey((int) $match[1])->first();
            if (!$line) {
                throw ValidationException::withMessages(['serialNo' => [
                    "Quarantine item #{$match[1]} is not linked to this sale line, product, batch and source entry."
                ]]);
            }
            if ($line->decision !== 'scrap') {
                throw ValidationException::withMessages(['serialNo' => [
                    "Quarantine item #{$line->id} decision is {$line->decision}; it is not authorized for scrap delivery."
                ]]);
            }
            return $line;
        }

        $candidates = (clone $query)->where('decision', 'scrap')->get();
        if ($candidates->count() !== 1) {
            $ids = $candidates->pluck('id')->implode(', ');
            throw ValidationException::withMessages(['serialNo' => [
                "Product {$productId} has {$candidates->count()} SCRAP-decision serial line(s)"
                . ($ids ? " (quarantine items: {$ids})" : '')
                . '. Link the exact quarantine item [QI:id] in the scrap-sale line remarks; '
                . 'repair, return-to-stock and wastage lines cannot be assumed to be sold.'
            ]]);
        }
        return $candidates->first();
    }

    private function uniqueQuarantineLine(array $entryIds, int $productId, ?string $batchNo): QuarantineItem
    {
        $entryIds = array_values(array_unique(array_filter(array_map('intval', $entryIds))));
        if (!$entryIds) {
            throw ValidationException::withMessages(['serialNo' => ['Serial-tracked item must reference its source quarantine document.']]);
        }
        $candidate = QuarantineItem::query()->whereIn('quarantineEntryId', $entryIds)
            ->where('productId', $productId)->whereNotNull('serialNo')
            ->where('serialNo', '!=', '');
        if ($batchNo !== null && trim($batchNo) !== '') {
            $candidate->where('batchNo', $batchNo);
        }
        $items = $candidate->get();
        if ($items->count() !== 1) {
            throw ValidationException::withMessages(['serialNo' => [
                "Product {$productId} matches {$items->count()} quarantine serial line(s). Select an exact quarantine item/serial set; do not infer by product alone."
            ]]);
        }
        return $items->first();
    }

    private function move(int $companyId, int $productId, array $names, string $newStatus,
                          string $transactionType, string $referenceType, int $referenceId,
                          ?int $userId, bool $inactive = false): void
    {
        $serials = $this->resolve($companyId, $productId, $names);
        foreach ($serials as $serial) {
            if (in_array($serial->status, [InventorySerial::STATUS_SCRAPPED, InventorySerial::STATUS_DISPOSED, InventorySerial::STATUS_LOST], true)) {
                throw ValidationException::withMessages(['serialNo' => ["Serial {$serial->serial_no} already inactive; cannot finalize twice."]]);
            }
            if (!in_array($serial->status, [InventorySerial::STATUS_QUARANTINE, InventorySerial::STATUS_UNDER_REPAIR], true)) {
                throw ValidationException::withMessages(['serialNo' => ["Serial {$serial->serial_no} is {$serial->status}, not in quarantine/repair."]]);
            }
            $state = ['status' => $newStatus];
            if ($inactive) {
                $state['holderType'] = null;
                $state['holderId'] = null;
                $state['custodyAssignmentId'] = null;
            }
            $this->ledger->apply($serial, $state, $transactionType, $referenceType, $referenceId,
                ['remarks' => ($inactive ? 'Physically sold/disposed; serial permanently inactive' : 'Serial moved to next lifecycle stage')], $userId);
        }
    }

    public function repairStarted(RepairOrder $order): void
    {
        foreach ($order->items as $item) {
            if (!$this->tracked((int) $item->productId)) continue;
            $numbers = $this->names($item->serialNo);
            $this->assertWholeUnits((float) $item->quantity, count($numbers), "Repair item {$item->id}");
            $this->move((int) $order->companyId, (int) $item->productId, $numbers,
                InventorySerial::STATUS_UNDER_REPAIR, InventorySerialTransaction::TYPE_REPAIR_SENT,
                InventorySerialTransaction::REFERENCE_REPAIR, (int) $order->id, null);
        }
    }


    /** When the ENTIRE repair item failed, put the serial back into quarantine. */
    public function repairFailed(RepairOrder $order): void
    {
        foreach ($order->items as $item) {
            if (!$this->tracked((int) $item->productId) || (float) $item->failedQty <= 0) continue;
            $names = $this->names($item->serialNo);
            $this->assertWholeUnits((float) $item->quantity, count($names), "Repair failure item {$item->id}");
            if ((float) $item->repairedQty > 0) {
                throw ValidationException::withMessages(['serialNo' => ["Repair item {$item->id} has mixed repaired/failed units. Specify exactly which serials failed before completing repair."]]);
            }
            $this->move((int) $order->companyId, (int) $item->productId, $names,
                InventorySerial::STATUS_QUARANTINE, InventorySerialTransaction::TYPE_REPAIR_RECEIVED,
                InventorySerialTransaction::REFERENCE_REPAIR, (int) $order->id, null);
        }
    }

    /** Complete return of all repaired serials to their destination sector. */
    public function repairReturned(RepairOrder $order, $item, int $sectorId, int $userId, float $returnQty): void
    {
        if (!$this->tracked((int) $item->productId)) return;
        $names = $this->names($item->serialNo);
        $this->assertWholeUnits((float) $item->quantity, count($names), "Repair return item {$item->id}");
        if ((float) $item->failedQty > 0 || abs($returnQty - (float) $item->quantity) > 0.00001) {
            throw ValidationException::withMessages(['serialNo' => ["Repair item {$item->id}: partial return requires exact selected serial numbers. Cannot auto-assign every serial to stock."]]);
        }
        $serials = $this->resolve((int) $order->companyId, (int) $item->productId, $names);
        foreach ($serials as $serial) {
            if ($serial->status !== InventorySerial::STATUS_UNDER_REPAIR) {
                throw ValidationException::withMessages(['serialNo' => ["Serial {$serial->serial_no} cannot be returned from repair while {$serial->status}."]]);
            }
            $this->ledger->apply($serial, [
                'status' => InventorySerial::STATUS_IN_STOCK,
                'sectorId' => $sectorId,
                'stockId' => null, // never leave old quarantine stock ID on a newly available serial
                'holderType' => 'sector',
                'holderId' => $sectorId,
                'custodyAssignmentId' => null,
            ], InventorySerialTransaction::TYPE_REPAIR_RECEIVED,
                InventorySerialTransaction::REFERENCE_REPAIR, (int) $order->id,
                ['remarks' => 'Fully repaired; returned to sector stock (stock allocation pending)'], $userId);
        }
    }

    /**
     * Failed repair items produce draft scrap sales. These sales inherit the
     * quarantine entry for stock accounting, but the EXACT serial provenance
     * is the repair-order item, not its original quarantine decision.
     */
    private function repairSourceSerials(ScrapSale $sale, $saleItem): ?array
    {
        $remarks = (string) ($saleItem->remarks ?? '');
        $description = (string) ($sale->description ?? '');
        $hasMarker = preg_match('/\[RPI:(\d+)\]/i', $remarks, $marker) === 1;
        $isAutoRepair = preg_match('/Auto-created from repair order\s+(RPR-[A-Za-z0-9-]+)/i', $description, $match) === 1;

        if (!$hasMarker && !$isAutoRepair) return null;
        $repairOrder = null;
        if ($isAutoRepair) {
            $repairOrder = RepairOrder::query()
                ->where('companyId', $sale->companyId)
                ->where('repairNo', $match[1])->first();
            if (!$repairOrder) throw ValidationException::withMessages([
                'serialNo' => ["Repair order {$match[1]} not found for sale {$sale->id}."],
            ]);
            $linked = $sale->quarantineEntryIds ?? [];
            if (is_string($linked)) $linked = json_decode($linked, true) ?: [];
            if ($sale->quarantineEntryId) $linked[] = $sale->quarantineEntryId;
            if (!$repairOrder->quarantineEntryId || !in_array((int) $repairOrder->quarantineEntryId, array_map('intval', (array)$linked), true)) {
                throw ValidationException::withMessages(['serialNo' => ['Repair and Scrap Sale quarantine references do not match.']]);
            }
        }
        if ($hasMarker) {
            $query = \App\Models\RepairOrderItem::query()->whereKey((int) $marker[1]);
            if ($repairOrder) $query->where('repairOrderId', $repairOrder->id);
            $repairItem = $query->first();
            if (!$repairItem) throw ValidationException::withMessages(['serialNo'=> ['Repair item marker does not match the source repair order.']]);
            if (!$repairOrder) {
                $repairOrder = RepairOrder::query()->whereKey($repairItem->repairOrderId)
                    ->where('companyId', $sale->companyId)->first();
                if (!$repairOrder || !$repairOrder->quarantineEntryId || !in_array((int)$repairOrder->quarantineEntryId, array_map('intval', $linked = (function () use ($sale) { $ids = $sale->quarantineEntryIds ?? []; if (is_string($ids)) $ids = json_decode($ids, true) ?: []; if ($sale->quarantineEntryId) $ids[] = $sale->quarantineEntryId; return (array)$ids; })()), true)) {
                    throw ValidationException::withMessages(['serialNo'=> ['Repair line is not linked to this sale quarantine source.']]);
                }
            }
        } else {
            // Backward-compatible lookup for already auto-created draft sale lines.
            // Allow ONLY a unique, full-quantity repair outcome match.
            $candidates = $repairOrder->items()
                ->where('productId', $saleItem->productId)
                ->where('failedDisposition', 'scrap_sale')
                ->where('failedQty', '>', 0)->get()
                ->filter(fn ($i) => (string)($i->batchNo ?? '') === (string)($saleItem->batchNo ?? '')
                    && abs((float)$i->failedQty - (float)$saleItem->quantity) < 0.00001);
            if ($candidates->count() !== 1) throw ValidationException::withMessages(['serialNo' => [
                "Repair {$repairOrder->repairNo}: {$candidates->count()} exact failed-repair lines match product {$saleItem->productId}. Add an explicit [RPI:id] source to the draft sale item; do not infer from product alone."
            ]]);
            $repairItem = $candidates->first();
        }
        if ((int)$repairItem->productId !== (int)$saleItem->productId
            || $repairItem->failedDisposition !== 'scrap_sale'
            || (float)$repairItem->repairedQty > 0
            || abs((float)$repairItem->failedQty - (float)$saleItem->quantity) > 0.00001
            || (string)($repairItem->batchNo ?? '') !== (string)($saleItem->batchNo ?? '')) {
            throw ValidationException::withMessages(['serialNo' => ['Sale quantity/product/batch must match an entirely failed repair line designated for Scrap Sale. Partial outcomes need exact per-serial selection.']]);
        }
        $names = $this->names($repairItem->serialNo);
        $this->assertWholeUnits((float)$saleItem->quantity, count($names), "Failed repair item {$repairItem->id}");
        return $names;
    }

    /** Mark delivered scrap as inactive only after exact serial provenance is established. */
    public function scrapDelivered(ScrapSale $sale): void
    {
        $linked = $sale->quarantineEntryIds ?? [];
        if (is_string($linked)) $linked = json_decode($linked, true) ?: [];
        if (!is_array($linked)) $linked = [];
        if ($sale->quarantineEntryId) $linked[] = $sale->quarantineEntryId;
        $seen = [];
        foreach ($sale->items as $item) {
            if (!$this->tracked((int)$item->productId)) continue;
            $names = $this->repairSourceSerials($sale, $item);
            if ($names === null) {
                // Direct quarantine SCRAP decisions remain a separate supported source.
                $ids = $linked;
                if (preg_match('/QRN-[0-9]+/i', (string)$item->remarks, $m)) {
                    $q = QuarantineEntry::query()->where('companyId', $sale->companyId)
                        ->where('entryNo', $m[0])->first();
                    if (!$q || !in_array((int)$q->id, array_map('intval', $linked), true)) {
                        throw ValidationException::withMessages(['serialNo' => ["Quarantine reference {$m[0]} is not linked to this sale."]]);
                    }
                    $ids = [$q->id];
                }
                $qi = $this->scrapQuarantineLine($ids, (int)$item->productId, $item->batchNo, $item->remarks);
                $names = $this->names($qi->serialNo);
                $this->assertWholeUnits((float)$item->quantity, count($names), "Scrap sale item {$item->id}");
            }
            foreach ($names as $name) {
                $key = mb_strtolower($name);
                if (isset($seen[$key])) throw ValidationException::withMessages(['serialNo'=>["Serial {$name} repeated across sale lines."]]);
                $seen[$key] = true;
            }
            $this->move((int)$sale->companyId, (int)$item->productId, $names,
                InventorySerial::STATUS_SCRAPPED, InventorySerialTransaction::TYPE_DISPOSED,
                'scrap_sale', (int)$sale->id, null, true);
        }
    }

    /**
     * Resolve ONE disposal's physical serials via the existing wastage item.
     * An item may split into repair, return-to-stock and wastage lines.
     * Only the WASTAGE decision can be used for direct-quarantine disposal.
     * Repair-created wastage is resolved from its failed repair item instead.
     * When the source is ambiguous or partial, require an explicit line marker;
     * do not guess by product alone.
     */
    private function disposalSourceSerials(Disposal $disposal, $disposalItem, $wastage, $wastageItem): array
    {
        $qty = (float) $disposalItem->quantity;
        $remarks = (string) ($wastageItem->remarks ?? '');
        $description = (string) ($wastage->description ?? '');

        // A repair-generated wastage uses its FAILED repair item, NOT
        // the quarantine decision (which legitimately remains 'repair').
        $isRepairSource = preg_match('/Auto-created from repair order\s+(RPR-[A-Za-z0-9-]+)/i', $description, $m) === 1;
        $hasRepairItem = preg_match('/\[RPI:(\d+)\]/i', $remarks, $repairMarker) === 1;
        if ($isRepairSource || $hasRepairItem) {
            $repairQuery = RepairOrder::query()->where('companyId', $disposal->companyId);
            if ($isRepairSource) $repairQuery->where('repairNo', $m[1]);
            $order = $isRepairSource ? $repairQuery->first() : null;
            if ($isRepairSource && (!$order || (int)$order->quarantineEntryId !== (int)$wastageItem->quarantineEntryId)) {
                throw ValidationException::withMessages(['serialNo' => ["Wastage item {$wastageItem->id}: repair order/quarantine reference mismatch."]]);
            }
            if ($hasRepairItem) {
                $query = \App\Models\RepairOrderItem::query()->whereKey((int)$repairMarker[1]);
                if ($order) $query->where('repairOrderId', $order->id);
                $ri = $query->first();
                if (!$ri) throw ValidationException::withMessages(['serialNo' => ['Invalid [RPI:id] repair item on wastage line.']]);
                if (!$order) $order = RepairOrder::query()->whereKey($ri->repairOrderId)
                    ->where('companyId', $disposal->companyId)->first();
                if (!$order || (int)$order->quarantineEntryId !== (int)$wastageItem->quarantineEntryId) {
                    throw ValidationException::withMessages(['serialNo' => ['Repair item does not belong to this wastage source.']]);
                }
            } else {
                if (!$order) throw ValidationException::withMessages(['serialNo' => ['Missing repair order for failed wastage.']]);
                $matches = $order->items()->where('productId', $disposalItem->productId)
                    ->where('failedQty', '>', 0)->get()->filter(fn($i) =>
                        in_array($i->failedDisposition, [null, 'wastage'], true)
                        && (string)($i->batchNo ?? '') === (string)($wastageItem->batchNo ?? '')
                        && abs((float)$i->failedQty - (float)$wastageItem->quantity) < 0.00001);
                if ($matches->count() !== 1) throw ValidationException::withMessages(['serialNo' => [
                    "Wastage item {$wastageItem->id} matches {$matches->count()} failed repair items. Save exact [RPI:id] in its remarks."
                ]]);
                $ri = $matches->first();
            }
            if ((int)$ri->productId !== (int)$disposalItem->productId ||
                abs((float)$ri->failedQty - $qty) > 0.00001 || (float)$ri->repairedQty > 0) {
                throw ValidationException::withMessages(['serialNo' => [
                    "Disposal item {$disposalItem->id}: mixed/partial repair outcomes require exact serial selection."
                ]]);
            }
            $names = $this->names($ri->serialNo);
            $this->assertWholeUnits($qty, count($names), "Repair-generated disposal item {$disposalItem->id}");
            return $names;
        }

        // Direct Quarantine -> Wastage -> Disposal: narrow by the ACTUAL
        // decision, rather than all serial lines for the same product.
        $ids = [];
        if (!empty($wastageItem->quarantineEntryId)) $ids[] = (int)$wastageItem->quarantineEntryId;
        if (!$ids) {
            $ids = $wastage->quarantineEntryIds ?? [];
            if (is_string($ids)) $ids = json_decode($ids, true) ?: [];
            if (!$ids && (string)$wastage->referenceType === QuarantineEntry::class) $ids = [$wastage->referenceId];
        }
        $ids = array_values(array_unique(array_filter(array_map('intval', (array)$ids))));
        if (!$ids) throw ValidationException::withMessages(['serialNo' => [
            "Wastage item {$wastageItem->id} has no quarantine source reference."
        ]]);
        $query = QuarantineItem::query()->whereIn('quarantineEntryId', $ids)
            ->where('productId', $disposalItem->productId)
            ->where('decision', 'wastage')
            ->whereNotNull('serialNo')->where('serialNo', '!=', '');
        if (!empty($wastageItem->batchNo)) $query->where('batchNo', $wastageItem->batchNo);
        if (preg_match('/\[QI:(\d+)\]/i', $remarks, $mark)) {
            $query->whereKey((int)$mark[1]);
        }
        $candidates = $query->get()->filter(fn($qi) =>
            abs((float)($qi->decisionQty ?: $qi->quantity) - (float)$wastageItem->quantity) < 0.00001);
        if ($candidates->count() !== 1) throw ValidationException::withMessages(['serialNo' => [
            "Wastage item {$wastageItem->id}: {$candidates->count()} exact WASTAGE-decision serial line(s) "
            . "for product {$disposalItem->productId}. Specify [QI:id] in wastage item remarks "
            . 'or select exact serial numbers; repair and stock-return decisions are excluded.'
        ]]);
        $qi = $candidates->first();
        $names = $this->names($qi->serialNo);
        $this->assertWholeUnits($qty, count($names), "Disposal item {$disposalItem->id}");
        return $names;
    }

    /** Wastage approval is intermediate; completed physical disposal is terminal. */
    public function disposalCompleted(Disposal $disposal, int $userId): void
    {
        $seen = [];
        if (!$disposal->wastageId) {
            foreach ($disposal->items as $item) {
                if ($this->tracked((int)$item->productId)) throw ValidationException::withMessages([
                    'serialNo' => ["Disposal item {$item->id} must link to its exact source Wastage item."]
                ]);
            }
            return;
        }
        $wastage = Wastage::query()->whereKey($disposal->wastageId)
            ->where('companyId', $disposal->companyId)->firstOrFail();
        foreach ($disposal->items as $item) {
            if (!$this->tracked((int)$item->productId)) continue;
            $wastageItem = $item->wastageItemId ? DB::table('wastage_items')
                ->where('id', $item->wastageItemId)->where('wastageId', $wastage->id)->first() : null;
            if (!$wastageItem || (int)$wastageItem->productId !== (int)$item->productId) {
                throw ValidationException::withMessages(['serialNo' => [
                    "Disposal item {$item->id} must link to a matching wastage line."
                ]]);
            }
            $names = $this->disposalSourceSerials($disposal, $item, $wastage, $wastageItem);
            foreach ($names as $name) {
                $key = (int)$item->productId . ':' . mb_strtolower($name);
                if (isset($seen[$key])) throw ValidationException::withMessages(['serialNo' => [
                    "Serial {$name} is repeated across disposal items."
                ]]);
                $seen[$key] = true;
            }
            $this->move((int)$disposal->companyId, (int)$item->productId, $names,
                InventorySerial::STATUS_DISPOSED, InventorySerialTransaction::TYPE_DISPOSED,
                'disposal', (int)$disposal->id, $userId, true);
        }
    }
}
