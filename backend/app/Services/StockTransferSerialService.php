<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\Product;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Serial allocation belongs to one transfer item, never to the aggregate Stock.serialNo string. */
class StockTransferSerialService
{
    /** Persist selected names on the existing transfer-item row. No allocation table. */
    private function namesOnItem(StockTransferItem $item): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/[,\r\n]+/', (string) ($item->serialNo ?? ''), -1, PREG_SPLIT_NO_EMPTY))));
    }

    private function otherActiveNames(int $companyId, int $productId, ?int $excludeTransferId = null): array
    {
        $rows = DB::table('stock_transfer_items as i')
            ->join('stock_transfers as t', 't.id', '=', 'i.transferId')
            ->where('t.companyId', $companyId)
            ->where('i.productId', $productId)
            ->when($excludeTransferId, fn ($q) => $q->where('t.id', '!=', $excludeTransferId))
            ->whereIn('t.status', ['draft', 'pending_approval', 'approved', 'in_transit', 'partially_received'])
            ->whereNotNull('i.serialNo')
            ->pluck('i.serialNo');
        $reserved = [];
        foreach ($rows as $csv) {
            foreach (preg_split('/[,\r\n]+/', (string) $csv, -1, PREG_SPLIT_NO_EMPTY) as $value) {
                $reserved[mb_strtolower(trim($value))] = true;
            }
        }
        return $reserved;
    }

    private function tracked(int $productId): bool
    {
        return (bool) Product::query()->whereKey($productId)->value('hasSerialTracking');
    }

    /** Source sector inventory is authoritative. Recheck item serialNo is optional legacy metadata. */
    public function optionsForSource(int $sectorId, int $productId, ?int $quarantineId = null, ?int $excludeTransferId = null): array
    {
        $sector = \App\Models\Sector::query()->findOrFail($sectorId);
        if (!$this->tracked($productId)) {
            return ['tracked' => false, 'serials' => [], 'manualAllowed' => false];
        }

        if ($quarantineId) {
            $entry = \App\Models\QuarantineEntry::query()
                ->whereKey($quarantineId)
                ->where('companyId', (int) $sector->companyId)
                ->firstOrFail();
            if (!in_array($sectorId, [(int) $entry->sectorId, (int) $entry->quarantineSectorId], true)) {
                throw ValidationException::withMessages([
                    'fromSectorId' => ['Quarantine entry is not linked to this source sector.'],
                ]);
            }
        }

        // Do not require quarantine_items.serialNo or inventory_serials.stockId:
        // legacy serials often have both values NULL.
        $reserved = $this->otherActiveNames((int) $sector->companyId, $productId, $excludeTransferId);
        $serials = InventorySerial::query()
            ->where('companyId', (int) $sector->companyId)
            ->where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->orderBy('serial_no')
            ->limit(1000)
            ->get(['id', 'serial_no', 'status', 'sectorId', 'stockId', 'holderType', 'holderId']);

        $rows = $serials->map(function ($serial) use ($sectorId, $reserved) {
            $statusOK = $serial->status === 'in_stock';
            $holderOK = $serial->holderType === 'sector'
                && (int) $serial->holderId === $sectorId;
            $alreadyReserved = isset($reserved[mb_strtolower(trim($serial->serial_no))]);
            return [
                'id' => $serial->id,
                'serial_no' => $serial->serial_no,
                'status' => $serial->status,
                'eligible' => $statusOK && $holderOK && !$alreadyReserved,
                'reason' => $alreadyReserved ? 'Reserved in another transfer'
                    : (!$statusOK ? "Already used ({$serial->status})"
                        : (!$holderOK ? 'Assigned to another holder' : null)),
            ];
        })->all();

        return [
            'tracked' => true,
            'serials' => $rows,
            // A user can register genuinely new, unique serials when an older
            // recheck line has no serialNo provenance. Never create duplicates.
            'manualAllowed' => true,
        ];
    }

    public function eligible(StockTransfer $transfer, int $productId): array
    {
        return $this->optionsForSource((int) $transfer->fromSectorId, $productId,
            $transfer->quarantineId ? (int) $transfer->quarantineId : null);
    }

    public function selected(StockTransfer $transfer): array
    {
        return $transfer->items()->get(['id', 'serialNo'])->mapWithKeys(
            fn ($item) => [$item->id => $this->namesOnItem($item)]
        )->all();
    }

    /** Called after existing syncItems completes, while transfer is still editable. */
    public function sync(StockTransfer $transfer, array $lines): void
    {
        if (!in_array($transfer->status, ['draft', 'pending_approval', 'approved'], true)) {
            throw ValidationException::withMessages(['status' => ['Serial selections cannot be changed after dispatch.']]);
        }
        DB::transaction(function () use ($transfer, $lines) {
            $transfer = StockTransfer::query()->lockForUpdate()->findOrFail($transfer->id);
            $items = $transfer->items()->get();
            // Serialize reservations of the same product across concurrent transfers.
            foreach ($items->pluck('productId')->unique()->sort()->values() as $productId) {
                Product::query()->whereKey($productId)->lockForUpdate()->firstOrFail();
            }
            $seen = [];
            $providedIds = [];
            foreach ($lines as $line) {
                $item = $items->firstWhere('id', (int) $line['itemId']);
                if (!$item) throw ValidationException::withMessages(['items' => ['Transfer item does not belong to this transfer.']]);
                $providedIds[] = $item->id;
                $tracked = $this->tracked((int) $item->productId);
                $serials = array_values(array_unique(array_map('trim', $line['serialNumbers'] ?? [])));
                if (!$tracked && $serials) throw ValidationException::withMessages(['items' => ['Untracked product cannot receive serial numbers.']]);
                if (!$serials) {
                    if ($tracked) {
                        $label = Product::query()->whereKey($item->productId)->value('productName') ?? "Product {$item->productId}";
                        throw ValidationException::withMessages(['items' => ["{$label} is serial-tracked: select or enter one serial number per unit."]]);
                    }
                    DB::table('stock_transfer_items')->where('id', $item->id)->update(['serialNo' => null]);
                    continue;
                }
                $manualAllowed = $tracked
                    ? (bool) ($this->optionsForSource(
                        (int) $transfer->fromSectorId,
                        (int) $item->productId,
                        $transfer->quarantineId ? (int) $transfer->quarantineId : null,
                        (int) $transfer->id,
                    )['manualAllowed'] ?? false)
                    : false;
                if ($tracked) {
                    $qty = (float) $item->requestedQty;
                    if ($serials && (abs($qty - round($qty)) > 0.0001 || count($serials) !== (int) round($qty))) {
                        throw ValidationException::withMessages(['items' => ["Product {$item->productId}: choose exactly one unique serial per transfer unit."]]);
                    }
                }
                foreach ($serials as $name) {
                    if ($name === '' || mb_strlen($name) > 191) throw ValidationException::withMessages(['items' => ['Invalid serial number.']]);
                    $key = mb_strtolower($name);
                    if (isset($seen[$key])) throw ValidationException::withMessages(['items' => ["Serial {$name} is repeated in transfer lines."]]);
                    $seen[$key] = true;
                    $master = InventorySerial::withTrashed()->where('companyId', $transfer->companyId)
                        ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])->first();
                    // For recheck transfers, the source sector's current master
                    // status/holder decides eligibility. A blank quarantine_items.serialNo
                    // must not block serials or force untracked quantity-only transfers.
                    if (!$master && !$manualAllowed) {
                        throw ValidationException::withMessages(['items' => ["New serial {$name} is not permitted."]]);
                    }
                    if ($master) {
                        if ($master->trashed()) {
                            throw ValidationException::withMessages(['items' => ["Serial {$name} is archived and cannot be reused."]]);
                        }
                        if ((int) $master->productId !== (int) $item->productId
                            || (int) $master->sectorId !== (int) $transfer->fromSectorId
                            || $master->status !== 'in_stock'
                            || $master->holderType !== 'sector'
                            || (int) $master->holderId !== (int) $transfer->fromSectorId) {
                            throw ValidationException::withMessages(['items' => ["Serial {$name} is not eligible in the source sector."]]);
                        }
                    }
                    if (isset($this->otherActiveNames((int) $transfer->companyId, (int) $item->productId, (int) $transfer->id)[mb_strtolower($name)])) {
                        throw ValidationException::withMessages(['items' => ["Serial {$name} is already reserved for another transfer."]]);
                    }
                }
                DB::table('stock_transfer_items')->where('id', $item->id)
                    ->update(['serialNo' => implode(', ', $serials)]);
            }
            // Save must enumerate every line: do not leave outdated reservations behind.
            if (count(array_unique($providedIds)) !== $items->count()) {
                throw ValidationException::withMessages(['items' => ['Serial selection payload must include every transfer item.']]);
            }
        });
    }

    /** Every serial-tracked line needs exactly one serial per requested unit (call from submit()). */
    public function assertItemsHaveSerials(StockTransfer $transfer): void
    {
        $problems = [];
        foreach ($transfer->items()->get() as $item) {
            if (!$this->tracked((int) $item->productId)) continue;
            $units = (int) round((float) $item->requestedQty);
            if ($units <= 0) continue;
            $given = count($this->namesOnItem($item));
            if ($given !== $units) {
                $name = Product::query()->whereKey($item->productId)->value('productName') ?? "Product {$item->productId}";
                $problems[] = "{$name}: {$units} serial number(s) required, {$given} given";
            }
        }
        if ($problems) {
            throw ValidationException::withMessages(['items' => [
                'Serial numbers are required for serial-tracked products. ' . implode('; ', $problems) . '.',
            ]]);
        }
    }

    public function dispatch(StockTransfer $transfer, int $userId): void
    {
        foreach ($transfer->items as $item) {
            if (!$this->tracked((int) $item->productId)) continue;
            $targetCompany = \App\Models\Sector::query()->whereKey($transfer->toSectorId)->value('companyId');
            if ((int) $targetCompany !== (int) $transfer->companyId) {
                throw ValidationException::withMessages(['toSectorId' => [
                    'Serial-tracked transfers across different companies require an explicit ownership-transfer workflow.',
                ]]);
            }
            $names = collect($this->namesOnItem($item));
            if ($names->isEmpty()) {
                throw ValidationException::withMessages(['items' => [
                    "Product {$item->productId} is serial-tracked: serial numbers are required before dispatch.",
                ]]);
            }
            $qty = (float) $item->dispatchedQty;
            if (abs($qty - round($qty)) > 0.0001 || $names->count() !== (int) round($qty)) {
                throw ValidationException::withMessages(['items' => ["Tracked product {$item->productId} requires exactly {$qty} serial numbers before dispatch."]]);
            }
            foreach ($names as $name) {
                $serial = InventorySerial::withTrashed()->where('companyId', $transfer->companyId)
                    ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])->lockForUpdate()->first();
                if ($serial && $serial->trashed()) {
                    throw ValidationException::withMessages(['items' => ["Serial {$name} was archived and cannot be reused."]]);
                }
                $legStockId = null;
                foreach (($item->sourceBreakdown ?? []) as $leg) {
                    $legNames = array_map('trim', explode(',', (string) ($leg['serialNo'] ?? '')));
                    if (in_array(mb_strtolower($name), array_map('mb_strtolower', $legNames), true)) {
                        $legStockId = $leg['stockId'] ?? null;
                        break;
                    }
                }
                if (!$serial) {
                    // Manual number: register exactly once when physical dispatch is committed.
                    $serial = InventorySerial::create([
                        'companyId' => $transfer->companyId, 'productId' => $item->productId,
                        'serial_no' => $name, 'sectorId' => $transfer->fromSectorId,
                        'stockId' => $legStockId ?? $item->stockId, 'status' => 'in_stock',
                        'holderType' => 'sector', 'holderId' => $transfer->fromSectorId,
                        'isSoftGen' => false, 'created_by' => $userId, 'updated_by' => $userId,
                    ]);
                }
                if ((int) $serial->productId !== (int) $item->productId ||
                    (int) $serial->sectorId !== (int) $transfer->fromSectorId ||
                    $serial->status !== 'in_stock' ||
                    $serial->holderType !== 'sector' ||
                    (int) $serial->holderId !== (int) $transfer->fromSectorId) {
                    throw ValidationException::withMessages(['items' => ["Serial {$name} is no longer eligible for dispatch."]]);
                }
                app(InventorySerialTransactionService::class)->apply($serial, [
                    'status' => 'in_transfer', 'holderType' => null, 'holderId' => null,
                ], 'transfer_out', 'stock_transfer', (int) $transfer->id,
                    ['remarks' => "Dispatched on {$transfer->transferNo}"], $userId);
            }
        }
    }

    public function receive(StockTransfer $transfer, int $userId): void
    {
        foreach ($transfer->items as $item) {
            if (!$this->tracked((int) $item->productId)) continue;
            if (!$this->namesOnItem($item)) continue; // no serials supplied at dispatch
            $received = (float) $item->receivedQty;
            if (abs($received - round($received)) > 0.0001) {
                throw ValidationException::withMessages(['itemsReceived' => ['Serial-tracked quantities must be whole units.']]);
            }
            $ordered = [];
            foreach (($item->sourceBreakdown ?? []) as $leg) {
                foreach (explode(',', (string) ($leg['serialNo'] ?? '')) as $name) {
                    $name = trim($name);
                    if ($name === '') continue;
                    $ordered[] = ['name' => $name, 'leg' => $leg];
                }
            }
            if (count($ordered) < (int) round($received)) {
                throw ValidationException::withMessages(['itemsReceived' => ['Source serial breakdown does not contain enough serials for receipt.']]);
            }
            foreach (array_slice($ordered, 0, (int) round($received)) as $allocation) {
                $name = $allocation['name'];
                $serial = InventorySerial::query()->where('companyId', $transfer->companyId)
                    ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])->lockForUpdate()->firstOrFail();
                if ($serial->status === 'in_stock' && (int) $serial->sectorId === (int) $transfer->toSectorId) continue;
                if ($serial->status !== 'in_transfer') {
                    throw ValidationException::withMessages(['itemsReceived' => ["Serial {$name} has an unexpected status."]]);
                }
                // Never reconcile a different transfer's in-transit serial.
                $dispatchedHere = \App\Models\InventorySerialTransaction::query()
                    ->where('serialId', $serial->id)
                    ->where('transactionType', 'transfer_out')
                    ->where('referenceType', 'stock_transfer')
                    ->where('referenceId', $transfer->id)
                    ->exists();
                if (!$dispatchedHere) {
                    throw ValidationException::withMessages(['itemsReceived' => [
                        "Serial {$name} has no dispatch history for transfer {$transfer->transferNo}.",
                    ]]);
                }

                // StockLedger.sourceKey identifies which destination stock row was credited.
                $legStockId = $allocation['leg']['stockId'] ?? null;
                $legPrefix = sprintf('stock_transfer:%d:item:%d:receive:leg:%s',
                    $transfer->id, $item->id, $legStockId ?? 'x');
                $destinationStockId = \App\Models\StockLedger::query()
                    ->where(function ($q) use ($legPrefix) {
                        $q->where('sourceKey', $legPrefix)
                          ->orWhere('sourceKey', 'like', $legPrefix . ':%');
                    })
                    ->orderByDesc('id')->value('stockId');
                if (!$destinationStockId) {
                    throw ValidationException::withMessages(['itemsReceived' => [
                        "Destination stock link missing for serial {$name}; check StockLedger posting.",
                    ]]);
                }
                app(InventorySerialTransactionService::class)->apply($serial, [
                    'status' => 'in_stock', 'sectorId' => $transfer->toSectorId,
                    'stockId' => $destinationStockId,
                    'holderType' => 'sector', 'holderId' => $transfer->toSectorId,
                ], 'transfer_receive', 'stock_transfer', (int) $transfer->id,
                    ['remarks' => "Received on {$transfer->transferNo}"], $userId);
            }
        }
    }

    /**
     * Called by StockReceiveService::approve(), NOT StockTransferService::receive().
     * Uses the actual stock_receive:<receiveId>:detail:<detailId>:approve[:leg:N]
     * stock ledger keys. No serial allocation table and no new master rows.
     * This is executed inside the same DB transaction as stock receipt posting.
     */
    public function receiveFromStockReceive(\App\Models\StockReceive $receive, int $userId): void
    {
        $receive->loadMissing('details', 'transfer.items');
        $transfer = $receive->transfer;
        if (!$transfer) {
            throw ValidationException::withMessages(['transferId' => ['Transfer not found for stock receive.']]);
        }
        $detailsByItem = [];
        foreach ($receive->details as $detail) {
            if ((float) $detail->receiveQty <= 0 || !$this->tracked((int) $detail->productId)) continue;
            // A tracked transfer receipt must resolve to the exact dispatch line.
            $item = $detail->transferItemId
                ? $transfer->items->firstWhere('id', (int) $detail->transferItemId)
                : null;
            if (!$item) {
                $matches = $transfer->items->where('productId', (int) $detail->productId);
                if ($matches->count() === 1) $item = $matches->first();
            }
            if (!$item || (int) $item->productId !== (int) $detail->productId) {
                throw ValidationException::withMessages(['details' => [
                    "Receive detail {$detail->id}: transferItemId is required when a serial-tracked product has multiple transfer lines.",
                ]]);
            }
            if (!$this->namesOnItem($item)) continue; // quantity-only transfer has no serial lifecycle to receive
            if (abs((float) $detail->receiveQty - round((float) $detail->receiveQty)) > 0.0001) {
                throw ValidationException::withMessages(['details' => ["Receive detail {$detail->id}: serial quantity must be a whole number."]]);
            }
            $detailsByItem[(int) $item->id][] = $detail;
        }

        foreach ($detailsByItem as $itemId => $details) {
            $item = $transfer->items->firstWhere('id', $itemId);
            $ordered = [];
            foreach (($item->sourceBreakdown ?? []) as $legIndex => $leg) {
                foreach (preg_split('/[,\r\n]+/', (string) ($leg['serialNo'] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $name) {
                    $name = trim($name);
                    if ($name !== '') $ordered[] = ['name' => $name, 'legIndex' => $legIndex];
                }
            }
            // The receivedQty was ALREADY updated by syncTransferReceiveQuantities().
            $delta = array_sum(array_map(fn ($d) => (float) $d->receiveQty, $details));
            $start = (float) $item->receivedQty - $delta;
            if ($start < -0.0001 || abs($start - round($start)) > 0.0001
                || (int) round($start + $delta) > count($ordered)) {
                throw ValidationException::withMessages(['details' => [
                    "Transfer item {$itemId}: selected dispatch serials do not match received quantities.",
                ]]);
            }
            $offset = (int) round($start);
            foreach ($details as $detail) {
                $count = (int) round((float) $detail->receiveQty);
                $slice = array_slice($ordered, $offset, $count);
                $offset += $count;
                $baseKey = "stock_receive:{$receive->id}:detail:{$detail->id}:approve";
                // Query only stock actually credited by THIS receive detail.
                $posts = \App\Models\StockLedger::query()
                    ->where(function ($q) use ($baseKey) {
                        $q->where('sourceKey', $baseKey)
                          ->orWhere('sourceKey', 'like', $baseKey . ':leg:%');
                    })
                    ->get(['sourceKey', 'stockId']);
                $stocks = [];
                foreach ($posts as $p) {
                    if ($p->stockId) $stocks[(string) $p->sourceKey] = (int) $p->stockId;
                }
                if (!$stocks) {
                    throw ValidationException::withMessages(['details' => [
                        "Receive detail {$detail->id}: destination stock ledger was not posted.",
                    ]]);
                }
                foreach ($slice as $selection) {
                    $name = $selection['name'];
                    $serial = InventorySerial::query()
                        ->where('companyId', (int) $transfer->companyId)
                        ->where('productId', (int) $item->productId)
                        ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])
                        ->lockForUpdate()->first();
                    if (!$serial) {
                        throw ValidationException::withMessages(['details' => ["Dispatch serial {$name} no longer exists."]]);
                    }
                    $hasDispatch = \App\Models\InventorySerialTransaction::query()
                        ->where('serialId', $serial->id)
                        ->where('transactionType', 'transfer_out')
                        ->where('referenceType', 'stock_transfer')
                        ->where('referenceId', $transfer->id)->exists();
                    if (!$hasDispatch) {
                        throw ValidationException::withMessages(['details' => [
                            "Serial {$name} does not belong to dispatch {$transfer->transferNo}.",
                        ]]);
                    }
                    // A sourceBreakdown leg may post separately; fallback is safe
                    // only if there is precisely one destination stock row.
                    $legKey = $baseKey . ':leg:' . $selection['legIndex'];
                    $destinationStockId = $stocks[$legKey] ??
                        (count(array_unique(array_values($stocks))) === 1 ? reset($stocks) : null);
                    if (!$destinationStockId) {
                        throw ValidationException::withMessages(['details' => [
                            "Serial {$name}: destination batch cannot be identified unambiguously.",
                        ]]);
                    }
                    $alreadyReceivedHere = $serial->status === 'in_stock'
                        && (int) $serial->sectorId === (int) $transfer->toSectorId;
                    if ($alreadyReceivedHere) {
                        $hasReceive = \App\Models\InventorySerialTransaction::query()
                            ->where('serialId', $serial->id)
                            ->where('transactionType', 'transfer_receive')
                            ->where('referenceType', 'stock_transfer')
                            ->where('referenceId', $transfer->id)->exists();
                        if (!$hasReceive) throw ValidationException::withMessages(['details' => [
                            "Serial {$name} is already in destination stock without this transfer's receipt history.",
                        ]]);
                        continue;
                    }
                    if ($serial->status !== 'in_transfer') {
                        throw ValidationException::withMessages(['details' => [
                            "Serial {$name} has status {$serial->status}, expected in_transfer.",
                        ]]);
                    }
                    app(InventorySerialTransactionService::class)->apply($serial, [
                        'status' => 'in_stock',
                        'sectorId' => (int) $transfer->toSectorId,
                        'stockId' => $destinationStockId,
                        'holderType' => 'sector',
                        'holderId' => (int) $transfer->toSectorId,
                    ], 'transfer_receive', 'stock_transfer', (int) $transfer->id, [
                        'remarks' => "Received via {$receive->invoiceNo} / {$transfer->transferNo}",
                    ], $userId);
                }
            }
        }
    }

    /**
     * Fail the stock-receive transaction if any of its received serials were
     * left in transit. Does not create or change serial records.
     */
    public function assertReceivedSerials(StockTransfer $transfer): void
    {
        $transfer->load('items');
        foreach ($transfer->items as $item) {
            if (!$this->tracked((int) $item->productId)) continue;
            if (!$this->namesOnItem($item)) continue; // no serials were supplied for this transfer line
            $received = (float) $item->receivedQty;
            if (abs($received - round($received)) > 0.0001) {
                throw ValidationException::withMessages(['itemsReceived' => [
                    "Transfer item {$item->id}: serial quantities must be whole numbers.",
                ]]);
            }
            $names = [];
            foreach (($item->sourceBreakdown ?? []) as $leg) {
                foreach (preg_split('/[,\r\n]+/', (string) ($leg['serialNo'] ?? ''), -1, PREG_SPLIT_NO_EMPTY) as $name) {
                    $names[] = trim($name);
                }
            }
            $count = (int) round($received);
            if (count($names) < $count) {
                throw ValidationException::withMessages(['itemsReceived' => [
                    "Transfer item {$item->id}: not enough dispatched serial numbers in sourceBreakdown.",
                ]]);
            }
            foreach (array_slice($names, 0, $count) as $name) {
                $serial = InventorySerial::query()
                    ->where('companyId', (int) $transfer->companyId)
                    ->where('productId', (int) $item->productId)
                    ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])->first();
                if (!$serial || $serial->status !== 'in_stock'
                    || (int) $serial->sectorId !== (int) $transfer->toSectorId
                    || $serial->holderType !== 'sector'
                    || (int) $serial->holderId !== (int) $transfer->toSectorId) {
                    throw ValidationException::withMessages(['itemsReceived' => [
                        "Serial {$name} has not reached destination sector {$transfer->toSectorId}; cannot confirm receipt.",
                    ]]);
                }
            }
        }
    }

    public function cancelAfterDispatch(StockTransfer $transfer, ?int $userId): void
    {
        if ($transfer->quarantineId) {
            throw ValidationException::withMessages(['status' => [
                'Cancellation of a dispatched quarantine-sourced transfer requires quarantine-pool restoration; do not cancel with the regular available-stock reversal.',
            ]]);
        }
        foreach ($transfer->items as $item) {
            $names = $this->namesOnItem($item);
            foreach ($names as $name) {
                $serial = InventorySerial::query()->where('companyId', $transfer->companyId)
                    ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])->lockForUpdate()->first();
                if (!$serial || $serial->status !== 'in_transfer') continue;
                $originalStockId = null;
                foreach (($item->sourceBreakdown ?? []) as $leg) {
                    $legNames = array_map('trim', explode(',', (string) ($leg['serialNo'] ?? '')));
                    if (in_array(mb_strtolower($name), array_map('mb_strtolower', $legNames), true)) {
                        $originalStockId = $leg['stockId'] ?? null;
                        break;
                    }
                }
                $returnPrefix = sprintf('stock_transfer:%d:item:%d:cancel:leg:%s',
                    $transfer->id, $item->id, $originalStockId ?? 'x');
                $restoredStockId = \App\Models\StockLedger::query()
                    ->where(function ($q) use ($returnPrefix) {
                        $q->where('sourceKey', $returnPrefix)
                          ->orWhere('sourceKey', 'like', $returnPrefix . ':%');
                    })->orderByDesc('id')->value('stockId');
                app(InventorySerialTransactionService::class)->apply($serial, [
                    'status' => 'in_stock', 'sectorId' => $transfer->fromSectorId,
                    'stockId' => $restoredStockId ?? $originalStockId,
                    'holderType' => 'sector', 'holderId' => $transfer->fromSectorId,
                ], 'return', 'stock_transfer', (int) $transfer->id,
                    ['remarks' => "Transfer {$transfer->transferNo} cancelled after dispatch"], $userId);
            }
        }
    }
}