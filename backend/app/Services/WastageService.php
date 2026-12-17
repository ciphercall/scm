<?php

namespace App\Services;

use App\Models\Disposal;
use App\Models\QuarantineEntry;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\Wastage;
use App\Models\WastageItem;
use App\Models\WastageReturnItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WastageService
{
    public function __construct(
        protected StockPoolService $stockPoolService,
        protected StockReturnDestinationService $returnDestinationService
    ) {
    }
    public function create(array $data): Wastage
    {
        return DB::transaction(function () use ($data) {
            $data['wastageNo'] = $this->generateWastageNo();
            $data['status'] = $data['status'] ?? 'draft';

            return Wastage::query()->create($data)->load('items');
        });
    }

    // public function update(Wastage $wastage, array $data): Wastage
    // {
    //     $this->ensureDraft($wastage, 'Only draft wastage records can be updated.');

    //     $wastage->update($data);

    //     return $wastage->fresh('items');
    // }

    public function update(Wastage $wastage, array $data): Wastage
{
    $this->ensureDraft($wastage, 'Only draft wastage records can be updated.');

    return DB::transaction(function () use ($wastage, $data) {
        // Automatically sync referenceType if quarantineEntryIds are present
        if (!empty($data['quarantineEntryIds']) && is_array($data['quarantineEntryIds'])) {
            $data['referenceType'] = QuarantineEntry::class;
            $data['referenceId'] = $data['quarantineEntryIds'][0] ?? $wastage->referenceId;
        }

        $wastage->update($data);

        // Re-resolve stock on existing items if reference changed to quarantine
        if ($this->isQuarantineSourced($wastage)) {
            foreach ($wastage->items as $item) {
                $stock = $this->resolveStock($wastage, [
                    'productId' => $item->productId,
                    'batchNo' => $item->batchNo,
                    'stockId' => $item->stockId,
                ]);

                if ((int) $item->stockId !== (int) $stock->id) {
                    $item->update(['stockId' => $stock->id]);
                }
            }
        }

        $wastage->calculateTotals();

        return $wastage->fresh(['items.product', 'referenceQuarantineEntry']);
    });
}

    public function delete(Wastage $wastage): bool
    {
        $this->ensureDraft($wastage, 'Only draft wastage records can be deleted.');

        return $wastage->delete();
    }

    // items
// public function addItem(Wastage $wastage, array $data): WastageItem
//     {
//         $this->ensureDraft($wastage, 'Items can only be added while the wastage record is in draft.');

//         $stock = $this->resolveStock($wastage, $data);
//         $quantity = (float) ($data['quantity'] ?? 0);
//         $conversionFactor = (float) ($data['conversionFactor'] ?? 1);
//         $baseQuantity = $quantity * $conversionFactor;


//         if ($quantity <= 0) {
//             throw ValidationException::withMessages([
//                 'quantity' => ['Wastage quantity must be greater than zero.'],
//             ]);
//         }

        
//     if ($stock->getAvailableQty() < $baseQuantity) {
//         throw ValidationException::withMessages([
//             'quantity' => [$this->exceedsStockMessage($wastage)],
//         ]);
//     }

//     $item = $wastage->items()->create([
//             'productId' => $data['productId'],
//             'stockId' => $stock->id,
//             'quantity' => $quantity,
//             'uom' => $data['uom'] ?? $stock->uom,
//             'unitCost' => $data['unitCost'] ?? $stock->unitCost ?? 0,
//             'totalCost' => $quantity * (float) ($data['unitCost'] ?? $stock->unitCost ?? 0),
//             'batchNo' => $data['batchNo'] ?? null,
//             'lotNo' => $data['lotNo'] ?? null,
//             'expiryDate' => $data['expiryDate'] ?? null,
//             'condition' => $data['condition'] ?? null,
//             'quarantineCondition' => $data['quarantineCondition'] ?? null,
//             'quarantineEntryId' => $data['quarantineEntryId'] ?? null, 
//             'remarks' => $data['remarks'] ?? null,
//         ]);

//         $wastage->calculateTotals();

//         return $item->fresh(['product', 'stock']);
//     }


public function addItem(Wastage $wastage, array $data): WastageItem
{
    $this->ensureDraft($wastage, 'Items can only be added while the wastage record is in draft.');

    $quantity = (float) ($data['quantity'] ?? 0);
    $conversionFactor = (float) ($data['conversionFactor'] ?? 1) ?: 1.0;
    $baseQuantity = $quantity * $conversionFactor;

    if ($quantity <= 0) {
        throw ValidationException::withMessages([
            'quantity' => ['Wastage quantity must be greater than zero.'],
        ]);
    }

    // Quarantine-sourced: allocate across every quarantine batch row (multi-batch safe).
    if ($this->isQuarantineSourced($wastage)) {
        $allocations = $this->allocateQuarantineStocks($wastage, $data, $baseQuantity);
        $first = null;

        foreach ($allocations as [$stock, $takeBase]) {
            $lineQty  = $takeBase / $conversionFactor;
            $unitCost = (float) ($data['unitCost'] ?? $stock->unitCost ?? 0);

            $item = $wastage->items()->create([
                'productId'           => $data['productId'],
                'stockId'             => $stock->id,
                'quantity'            => $lineQty,
                'uom'                 => $data['uom'] ?? $stock->uom,
                'unitCost'            => $unitCost,
                'totalCost'           => $lineQty * $unitCost,
                'batchNo'             => $stock->batchNo ?: ($data['batchNo'] ?? null),
                'lotNo'               => $data['lotNo'] ?? null,
                'expiryDate'          => $data['expiryDate'] ?? null,
                'condition'           => $data['condition'] ?? null,
                'quarantineCondition' => $data['quarantineCondition'] ?? null,
                'quarantineEntryId'   => $data['quarantineEntryId'] ?? null,
                // The sector the units were actually taken from, not the wastage's primary sector.
                'sectorId'            => $stock->sectorId,
                'remarks'             => $data['remarks'] ?? null,
            ]);

            $first ??= $item;
        }

        $wastage->calculateTotals();

        return $first->fresh(['product', 'stock']);
    }

    // Non-quarantine wastage: unchanged single-row behaviour.
    $stock = $this->resolveStock($wastage, $data);

    if ($stock->getAvailableQty() < $baseQuantity) {
        throw ValidationException::withMessages([
            'quantity' => [$this->exceedsStockMessage($wastage)],
        ]);
    }

    $item = $wastage->items()->create([
        'productId'           => $data['productId'],
        'stockId'             => $stock->id,
        'quantity'            => $quantity,
        'uom'                 => $data['uom'] ?? $stock->uom,
        'unitCost'            => $data['unitCost'] ?? $stock->unitCost ?? 0,
        'totalCost'           => $quantity * (float) ($data['unitCost'] ?? $stock->unitCost ?? 0),
        'batchNo'             => $data['batchNo'] ?? null,
        'lotNo'               => $data['lotNo'] ?? null,
        'expiryDate'          => $data['expiryDate'] ?? null,
        'condition'           => $data['condition'] ?? null,
        'quarantineCondition' => $data['quarantineCondition'] ?? null,
        'quarantineEntryId'   => $data['quarantineEntryId'] ?? null,
        'sectorId'            => $data['sectorId'] ?? $wastage->sectorId,
        'remarks'             => $data['remarks'] ?? null,
    ]);

    $wastage->calculateTotals();

    return $item->fresh(['product', 'stock']);
}


    public function removeItem(Wastage $wastage, WastageItem $item): bool
    {
        if ((int) $item->wastageId !== (int) $wastage->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this wastage record.'],
            ]);
        }

        $this->ensureDraft($wastage, 'Items can only be removed while the wastage record is in draft.');

        $deleted = $item->delete();

        if ($deleted) {
            $wastage->calculateTotals();
        }

        return $deleted;
    }

    public function updateItem(Wastage $wastage, WastageItem $item, array $data): WastageItem
    {
        $this->ensureDraft($wastage, 'Items can only be updated while the wastage record is in draft.');

        if ((int) $item->wastageId !== (int) $wastage->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this wastage record.'],
            ]);
        }

        $stock = $this->resolveStock($wastage, array_merge($item->toArray(), $data));
        $quantity = (float) ($data['quantity'] ?? $item->quantity);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Wastage quantity must be greater than zero.'],
            ]);
        }

        if ($this->onHandQty($stock) < $quantity) {
            throw ValidationException::withMessages([
                'quantity' => [$this->exceedsStockMessage($wastage)],
            ]);
        }

        $unitCost = (float) ($data['unitCost'] ?? $item->unitCost ?? $stock->unitCost ?? 0);

        $item->update([
            'productId' => $data['productId'] ?? $item->productId, 
            'stockId' => $stock->id, 
            'quantity' => $quantity, 
            'uom' => $data['uom'] ?? $item->uom, 
            'unitCost' => $unitCost, 
            'totalCost' => $quantity * $unitCost, 
            'batchNo' => $data['batchNo'] ?? $item->batchNo, 
            'lotNo' => $data['lotNo'] ?? $item->lotNo, 
            'expiryDate' => $data['expiryDate'] ?? $item->expiryDate, 
            'condition' => $data['condition'] ?? $item->condition, 
            'quarantineCondition' => $data['quarantineCondition'] ?? $item->quarantineCondition,
            'quarantineEntryId' => $data['quarantineEntryId'] ?? $item->quarantineEntryId, // <-- ADD THIS LINE
            'sectorId' => $stock->sectorId,
            'remarks' => $data['remarks'] ?? $item->remarks, 
        ]);

        $wastage->calculateTotals();

        return $item->fresh(['product', 'stock']);
    }

    // Action
    
    public function submit(Wastage $wastage): Wastage
    {
        $this->ensureDraft($wastage, 'Only draft wastage records can be submitted.');

        if ($wastage->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one item before submitting wastage.'],
            ]);
        }

        $wastage->submit();

        return $wastage->fresh('items');
    }

    // public function approve(Wastage $wastage, int $userId): Wastage
    // {
    //     if ($wastage->status !== 'pending_approval') {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only pending approval wastage records can be approved.'],
    //         ]);
    //     }

    //     DB::transaction(function () use ($wastage, $userId) {
    //         $this->deductStock($wastage->fresh('items.stock'));
    //         $wastage->approve($userId);
    //     });

    //     return $wastage->fresh(['items.product', 'items.stock']);
    // }


public function approve(Wastage $wastage, int $userId): Wastage
{
    if ($wastage->status !== 'pending_approval') {
        throw ValidationException::withMessages([
            'status' => ['Only pending approval wastage records can be approved.'],
        ]);
    }

    DB::transaction(function () use ($wastage, $userId) {
        $this->deductStock($wastage->fresh('items.stock'));
        $wastage->approve($userId);

        // Approving a wastage hands it straight to disposal: create the disposal
        // already approved so it is ready to start/complete.
        $fresh = $wastage->fresh('items');
        if ($fresh->items->isNotEmpty() && !$fresh->disposal()->exists()) {
            $this->createDisposalFromWastage($fresh, $userId, true);
        }
    });

    return $wastage->fresh(['items.product', 'items.stock', 'disposal']);
}

public function createDisposalFromWastage(Wastage $wastage, ?int $userId = null, bool $autoApprove = false): Disposal
{
    if (!in_array($wastage->status, ['approved', 'pending_disposal'], true)) {
        throw ValidationException::withMessages([
            'status' => ['Only approved wastage records can be converted into disposals.'],
        ]);
    }

    if ($wastage->disposal()->exists()) {
        throw ValidationException::withMessages([
            'wastage' => ['A disposal record has already been created for this wastage.'],
        ]);
    }

    return DB::transaction(function () use ($wastage, $userId, $autoApprove) {
        // Each line goes to the sector its stock actually came from.
        $wastage->loadMissing('items.stock');
        $lineSector = fn ($item) => (int) ($item->stock?->sectorId ?? $item->sectorId ?? $wastage->sectorId);

        $sectorIds = collect([$wastage->sectorId])
            ->merge($wastage->sectorIds ?? [])
            ->merge($wastage->items->map($lineSector))
            ->filter()->map(fn ($v) => (int) $v)->unique()->values()->all();

        $disposal = Disposal::query()->create([
            'disposalNo'     => 'DSP-' . now()->format('Ymd') . '-' . $wastage->id,
            'companyId'      => $wastage->companyId,
            'sectorId'       => $wastage->sectorId,
            'sectorIds'      => $sectorIds,
            'wastageId'      => $wastage->id,
            'disposalDate'   => now()->toDateString(),
            'disposalMethod' => 'write_off',
            'description'    => $wastage->description,
            'status'         => $autoApprove ? 'approved' : 'draft',
            'approvedBy'     => $autoApprove ? ($userId ?? $wastage->approvedBy) : null,
            'approvedAt'     => $autoApprove ? now() : null,
            'createdBy'      => $userId ?? $wastage->createdBy,
        ]);

        $rows = [];
        foreach ($wastage->items as $item) {
            $rows[] = [
                'productId'     => $item->productId,
                'wastageItemId' => $item->id,
                'sectorId'      => $lineSector($item),
                'quantity'      => $item->quantity,
                'uom'           => $item->uom,
                'bookValue'     => $item->totalCost,
                'recoveryValue' => 0,
                'batchNo'       => $item->batchNo,
                'remarks'       => $item->remarks,
            ];
        }
        if (!empty($rows)) {
            $disposal->items()->createMany($rows);
        }

        $disposal->calculateTotals();
        $wastage->update(['status' => 'pending_disposal']);

        return $disposal->fresh('items');
    });
}


    public function cancel(Wastage $wastage): Wastage
    {
        if (!in_array($wastage->status, ['draft', 'pending_approval'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only draft or pending approval wastage records can be cancelled.'],
            ]);
        }

        $wastage->cancel();

        return $wastage->fresh('items');
    }

 public function deductStock(Wastage $wastage): void
{
    $quarantineSourced = $this->isQuarantineSourced($wastage);

    foreach ($wastage->items as $item) {
        $stock = $item->stock;
        $needsResolve = !$stock
            || ($quarantineSourced && ($stock->stockPool ?? null) !== Stock::POOL_QUARANTINE)
            || (!$quarantineSourced && ($stock->stockPool ?? Stock::POOL_AVAILABLE) === Stock::POOL_QUARANTINE);

        if ($needsResolve) {
            $stock = $this->resolveStock($wastage, [
                'productId' => $item->productId,
                'batchNo'   => $item->batchNo,
                'stockId'   => $item->stockId,
                'sectorId'  => $item->sectorId ?? $wastage->sectorId,
            ]);
            if ((int) $item->stockId !== (int) $stock->id) {
                $item->update(['stockId' => $stock->id]);
            }
        } else {
            $stock = Stock::query()->whereKey($stock->id)->lockForUpdate()->first();
        }

        if (!$stock) {
            throw ValidationException::withMessages([
                'stock' => [$quarantineSourced
                    ? 'Quarantine stock was not found for one or more wastage items.'
                    : 'Sector stock was not found for one or more wastage items.'],
            ]);
        }

        $needed    = (float) $item->quantity;
        $available = $this->onHandQty($stock);

        // Normal case: the pinned row covers the line.
        if ($available + 0.00001 >= $needed) {
            $this->consumeStock($wastage, $item, $stock, $needed);
            continue;
        }

        $name = $item->product?->productName ?? "product {$item->productId}";

        if (!$quarantineSourced) {
            throw ValidationException::withMessages([
                'quantity' => [sprintf('%s (batch %s) needs %s but only %s is available in sector stock.',
                    $name, $item->batchNo ?: '-', $needed, $available)],
            ]);
        }

        // Quarantine: the pinned batch is short. Take what it has, then spill the
        // remainder across the other quarantine batches of the same product/sector.
        $lineSector = (int) ($item->sectorId ?? $wastage->sectorId);
        $spill = $needed - max(0, $available);

        $others = Stock::query()
            ->where('sectorId', $lineSector)
            ->where('productId', $item->productId)
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->where('id', '!=', $stock->id)
            ->orderBy('acquiredAt')
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->filter(fn (Stock $o) => $this->onHandQty($o) > 0)
            ->values();

        $allocations = $available > 0 ? [[$stock, $available]] : [];

        foreach ($others as $other) {
            if ($spill <= 0.00001) break;
            $take = min($this->onHandQty($other), $spill);
            if ($take > 0) {
                $allocations[] = [$other, $take];
                $spill -= $take;
            }
        }

        if ($spill > 0.00001) {
            throw ValidationException::withMessages([
                'quantity' => [sprintf(
                    '%s (batch %s) needs %s but only %s is left across all quarantine batches. It may already be used by another wastage.',
                    $name, $item->batchNo ?: '-', $needed, $needed - $spill
                )],
            ]);
        }

        foreach ($allocations as $i => [$allocStock, $take]) {
            $unitCost = (float) ($allocStock->unitCost ?? $item->unitCost ?? 0);

            if ($i === 0) {
                // Re-point the original line to the first real batch.
                $item->update([
                    'stockId'   => $allocStock->id,
                    'batchNo'   => $allocStock->batchNo ?: $item->batchNo,
                    'quantity'  => $take,
                    'unitCost'  => $unitCost,
                    'totalCost' => $take * $unitCost,
                ]);
                $lineItem = $item;
            } else {
                $lineItem = $item->replicate();
                $lineItem->fill([
                    'stockId'   => $allocStock->id,
                    'batchNo'   => $allocStock->batchNo,
                    'quantity'  => $take,
                    'unitCost'  => $unitCost,
                    'totalCost' => $take * $unitCost,
                    'returnedQty' => 0,
                ])->save();
            }

            $this->consumeStock($wastage, $lineItem, $allocStock, $take);
        }
    }

    $wastage->calculateTotals();
}

private function consumeStock(Wastage $wastage, WastageItem $item, Stock $stock, float $qty): void
{
    if (($stock->stockPool ?? null) === Stock::POOL_QUARANTINE) {
        // Quarantine rows hold their units in `quantity`; availableQty may already be 0.
        $stock->quantity     = max(0, (float) $stock->quantity - $qty);
        $stock->availableQty = max(0, (float) $stock->availableQty - $qty);
    } else {
        $stock->deductQty($qty);
    }
    $stock->totalValue = max(0, (float) $stock->totalValue - ($qty * (float) $stock->unitCost));
    $stock->save();

    StockLedger::record([
        'referenceNo'     => $wastage->wastageNo,
        'transactionType' => 'wastage',
        'productId'       => $item->productId,
        'sectorId'        => $item->sectorId ?? $wastage->sectorId,
        'companyId'       => $wastage->companyId,
        'stockId'         => $stock->id,
        'transactionDate' => now()->toDateString(),
        'inQty'           => 0,
        'outQty'          => $qty,
        'unitCost'        => (float) ($item->unitCost ?? $stock->unitCost ?? 0),
        'documentType'    => Wastage::class,
        'documentId'      => $wastage->id,
    ]);
}
    /**
     * Return wastage units to stock.
     *
     * Two phases:
     *  - draft / pending_approval (quarantine-sourced only): nothing has been deducted yet, the
     *    units are still in the quarantine pool. They are released back to the available pool of the
     *    chosen destination and the wastage lines are reduced (like a Scrap Sale return). A wastage
     *    whose lines are all returned is cancelled.
     *  - approved / pending_disposal: stock was already written off, so the returned units are added
     *    back to the available pool and tracked against the line (lines are kept for the disposal).
     *
     * Payload (Repair Order shape): returnDestination, mainSectorId,
     * items[] = [wastageItemId|id, returnQty, remarks, ...per-line destination]
     * (omit items to return every returnable line in full).
     */
    public function returnToStock(Wastage $wastage, array $payload, int $userId): Wastage
    {
        $preApproval = in_array($wastage->status, ['draft', 'pending_approval'], true);
        $postApproval = in_array($wastage->status, ['approved', 'pending_disposal'], true);

        if (!$preApproval && !$postApproval) {
            throw ValidationException::withMessages([
                'status' => ['Return to stock is only allowed for draft, pending approval, approved or pending disposal wastage.'],
            ]);
        }

        if ($preApproval && !$this->isQuarantineSourced($wastage)) {
            throw ValidationException::withMessages([
                'status' => ['Only quarantine-sourced wastage can be returned to stock before approval. Edit or remove the line instead.'],
            ]);
        }

        $sourceSectorId = (int) $wastage->sectorId;

        $defaults = [
            'returnDestination' => $payload['returnDestination'] ?? StockReturnDestinationService::DESTINATION_SOURCE_SECTOR,
            'mainSectorId'      => $payload['mainSectorId'] ?? null,
        ];

        $lines = collect($payload['items'] ?? [])
            ->filter(fn ($line) => (float) ($line['returnQty'] ?? $line['quantity'] ?? 0) > 0);

        // The workflow modal sends only the destination: no items means "return everything still returnable".
        $returnAll = $lines->isEmpty();

        DB::transaction(function () use ($wastage, $lines, $returnAll, $defaults, $sourceSectorId, $preApproval, $userId) {
            $wastage = Wastage::query()->lockForUpdate()->findOrFail($wastage->id);

            // Re-check inside the lock: status may have moved since the request was validated.
            $stillPre = in_array($wastage->status, ['draft', 'pending_approval'], true);
            $stillPost = in_array($wastage->status, ['approved', 'pending_disposal'], true);
            if (($preApproval && !$stillPre) || (!$preApproval && !$stillPost)) {
                throw ValidationException::withMessages([
                    'status' => ['The wastage status changed. Reload and try again.'],
                ]);
            }
            if (!$preApproval) {
                $disposal = $wastage->disposal()->first();

                if ($disposal && !in_array($disposal->status, ['completed', 'cancelled'], true)) {
                    foreach ($disposal->items as $dItem) {
                        if (!$dItem->wastageItemId) continue;

                        $wItem = WastageItem::find($dItem->wastageItemId);
                        if (!$wItem) continue;

                        $returned = (float) WastageReturnItem::query()
                            ->where('wastageItemId', $wItem->id)
                            ->where('reducedLine', false)
                            ->sum('returnQty');

                        $left = max(0, (float) $wItem->quantity - $returned);

                        if ($left <= 0.0001) {
                            $dItem->delete();
                        } else {
                            $dItem->update([
                                'quantity'  => $left,
                                'bookValue' => $left * (float) ($wItem->unitCost ?? 0),
                            ]);
                        }
                    }

                    if ($disposal->items()->count() === 0) {
                        $disposal->update(['status' => 'cancelled']);
                    } else {
                        $disposal->calculateTotals();
                    }
                }
            }

            if ($returnAll) {
                $lines = WastageItem::query()
                    ->where('wastageId', $wastage->id)
                    ->get()
                    ->map(function ($item) use ($preApproval) {
                        $already = $preApproval
                            ? 0.0
                            : (float) WastageReturnItem::query()
                                ->where('wastageItemId', $item->id)
                                ->where('reducedLine', false)
                                ->sum('returnQty');

                        return ['id' => $item->id, 'returnQty' => (float) $item->quantity - $already];
                    })
                    ->filter(fn ($line) => $line['returnQty'] > 0.0001)
                    ->values();
            }

            if ($lines->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => ['Nothing is left to return to stock on this wastage.'],
                ]);
            }

            foreach ($lines as $line) {
                $wastageItem = WastageItem::query()
                    ->where('wastageId', $wastage->id)
                    ->whereKey($line['wastageItemId'] ?? $line['id'] ?? null)
                    ->lockForUpdate()
                    ->firstOrFail();

                $returnQty = (float) ($line['returnQty'] ?? $line['quantity'] ?? 0);

                // Pre-approval returns shrink the line, so only post-approval returns count against it.
                $alreadyReturned = $preApproval
                    ? 0.0
                    : (float) WastageReturnItem::query()
                        ->where('wastageItemId', $wastageItem->id)
                        ->where('reducedLine', false)
                        ->sum('returnQty');

                $maxReturn = (float) $wastageItem->quantity - $alreadyReturned;

                if ($returnQty <= 0 || $returnQty - $maxReturn > 0.0001) {
                    throw ValidationException::withMessages([
                        'returnQty' => ["Invalid return quantity for item #{$wastageItem->id}. Max: {$maxReturn}"],
                    ]);
                }

                $resolved = $this->returnDestinationService->resolveLineDestination(
                    $sourceSectorId,
                    $defaults,
                    $line
                );
                $returnSectorId = (int) $resolved['returnSectorId'];

                // Two-condition model: restocked wastage always lands 'good'.
                $condition = Stock::CONDITION_GOOD;

                $ledgerMeta = [
                    'referenceNo'  => $wastage->wastageNo,
                    'documentType' => Wastage::class,
                    'documentId'   => $wastage->id,
                ];

                if ($preApproval) {
                    // Units are still in the quarantine pool: release them to the available pool.
                    $stock = $this->resolveStock($wastage, [
                        'productId' => $wastageItem->productId,
                        'batchNo'   => $wastageItem->batchNo,
                        'stockId'   => $wastageItem->stockId,
                        'sectorId' => $item->sectorId ?? $wastage->sectorId,

                    ]);

                    if ($this->onHandQty($stock) + 0.0001 < $returnQty) {
                        throw ValidationException::withMessages([
                            'returnQty' => ["Not enough quarantined stock to return for item #{$wastageItem->id}."],
                        ]);
                    }

                    $this->returnDestinationService->releaseFromPoolToAvailable(
                        $stock,
                        $returnQty,
                        $returnSectorId,
                        $condition,
                        $ledgerMeta
                    );
                } else {
                    // Stock was already written off: add it back as new available stock.
                    $stock = $this->stockPoolService->addToAvailablePool([
                        'productId'      => $wastageItem->productId,
                        'sectorId'       => $returnSectorId,
                        'companyId'      => $wastage->companyId,
                        'quantity'       => $returnQty,
                        'unitCost'       => (float) ($wastageItem->unitCost ?? 0),
                        'batchNo'        => $wastageItem->batchNo,
                        'lotNo'          => $wastageItem->lotNo,
                        'stockCondition' => $condition,
                    ]);

                    StockLedger::record([
                        'referenceNo'     => $wastage->wastageNo,
                        'transactionType' => 'return_in',
                        'productId'       => $wastageItem->productId,
                        'sectorId'        => $returnSectorId,
                        'companyId'       => $wastage->companyId,
                        'stockId'         => $stock->id,
                        'transactionDate' => now()->toDateString(),
                        'inQty'           => $returnQty,
                        'outQty'          => 0,
                        'unitCost'        => (float) ($wastageItem->unitCost ?? 0),
                        'documentType'    => Wastage::class,
                        'documentId'      => $wastage->id,
                    ]);
                }

                WastageReturnItem::query()->create([
                    'wastageId'         => $wastage->id,
                    'wastageItemId'     => $wastageItem->id,
                    'productId'         => $wastageItem->productId,
                    'batchNo'           => $wastageItem->batchNo,
                    'returnQty'         => $returnQty,
                    'returnSectorId'    => $returnSectorId,
                    'returnDestination' => $resolved['returnDestination'],
                    'stockCondition'    => $condition,
                    'reducedLine'       => $preApproval,
                    'returnedBy'        => $userId,
                    'returnedAt'        => now(),
                    'remarks'           => $line['remarks'] ?? null,
                ]);

                if ($preApproval) {
                    $newQty = (float) $wastageItem->quantity - $returnQty;

                    if ($newQty <= 0.0001) {
                        $wastageItem->delete();
                    } else {
                        $wastageItem->update([
                            'quantity'  => $newQty,
                            'totalCost' => $newQty * (float) ($wastageItem->unitCost ?? 0),
                        ]);
                    }
                }
            }

            if ($preApproval) {
                if ($wastage->items()->count() === 0) {
                    // Everything went back to stock: nothing left to write off.
                    $wastage->cancel();
                } else {
                    $wastage->calculateTotals();
                }
            }
        });

        return $wastage->fresh(['items.product', 'returnItems']);
    }

    public function getReturnHistory(Wastage $wastage)
    {
        $history = WastageReturnItem::query()
            ->where('wastageId', $wastage->id)
            ->with(['wastageItem.product', 'returnSector', 'returnedByUser'])
            ->orderByDesc('returnedAt')
            ->get();

        // Always send readable names: a return line may outlive its wastage item
        // (pre-approval returns shrink the line), so don't rely on the relations alone.
        $productNames = \App\Models\Product::query()
            ->whereIn('id', $history->pluck('productId')->filter()->unique())
            ->pluck('productName', 'id');
        $sectorNames = \App\Models\Sector::query()
            ->whereIn('id', $history->pluck('returnSectorId')->filter()->unique())
            ->pluck('name', 'id');

        foreach ($history as $entry) {
            $entry->setAttribute(
                'productName',
                $entry->wastageItem?->product?->productName ?? $productNames[$entry->productId] ?? null
            );
            $entry->setAttribute(
                'returnSectorName',
                $entry->returnSector?->name ?? $sectorNames[$entry->returnSectorId] ?? null
            );
        }

        return $history;
    }

    // public function createDisposalFromWastage(Wastage $wastage, ?int $userId = null): Disposal
    // {
    //     if (!in_array($wastage->status, ['approved', 'pending_disposal'], true)) {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only approved wastage records can be converted into disposals.'],
    //         ]);
    //     }

    //     if ($wastage->disposal()->exists()) {
    //         throw ValidationException::withMessages([
    //             'wastage' => ['A disposal record has already been created for this wastage.'],
    //         ]);
    //     }

    //     return DB::transaction(function () use ($wastage) {
    //         $disposal = Disposal::query()->create([
    //             'disposalNo' => 'DSP-' . now()->format('Ymd') . '-' . $wastage->id,
    //             'companyId' => $wastage->companyId,
    //             'sectorId' => $wastage->sectorId,
    //             'wastageId' => $wastage->id,
    //             'disposalDate' => now()->toDateString(),
    //             'disposalMethod' => 'write_off',
    //             'description' => $wastage->description,
    //             'status' => 'draft',
    //             'createdBy' => $userId ?? $wastage->createdBy,
    //         ]);

    //         // Phase G3b perf: createMany() instead of one INSERT per item.
    //         $rows = [];
    //         foreach ($wastage->items as $item) {
    //             $rows[] = [
    //                 'productId' => $item->productId,
    //                 'wastageItemId' => $item->id,
    //                 'quantity' => $item->quantity,
    //                 'uom' => $item->uom,
    //                 'bookValue' => $item->totalCost,
    //                 'recoveryValue' => 0,
    //                 'batchNo' => $item->batchNo,
    //                 'remarks' => $item->remarks,
    //             ];
    //         }
    //         if (!empty($rows)) {
    //             $disposal->items()->createMany($rows);
    //         }

    //         $disposal->calculateTotals();
    //         $wastage->update(['status' => 'pending_disposal']);

    //         return $disposal->fresh('items');
    //     });
    // }

    public function getWastageAnalytics(array $filters): array
    {
        return [
            'total_value' => Wastage::where($filters)->sum('totalValue'),
            'by_type' => Wastage::where($filters)->selectRaw('wastageType, sum(totalValue) as val')->groupBy('wastageType')->get()
        ];
    }

    public function getWastageByReason(int $companyId, array $dateRange)
    {
        return Wastage::query()
            ->where('companyId', $companyId)
            ->whereBetween('wastageDate', $dateRange)
            ->get()
            ->groupBy('reason');
    }

  public function generateWastageNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "WST-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = Wastage::withTrashed()
                ->where('wastageNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->wastageNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }

    private function ensureDraft(Wastage $wastage, string $message): void
    {
        if ($wastage->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }

  private function isQuarantineSourced(Wastage $wastage): bool
{
    return $wastage->referenceType === QuarantineEntry::class
        && !empty($wastage->quarantineEntryIds);
}

    /**
     * Units a stock row can give to a wastage. Quarantine-pool rows keep their units in
     * `quantity` (availableQty is only maintained for the available pool and can read 0),
     * so for them use whichever is larger: availableQty or quantity - reservedQty.
     */
    private function onHandQty(Stock $stock): float
    {
        $available = (float) $stock->getAvailableQty();

        if (($stock->stockPool ?? null) !== Stock::POOL_QUARANTINE) {
            return $available;
        }

        $physical = (float) $stock->getAttribute('quantity') - (float) ($stock->getAttribute('reservedQty') ?? 0);

        return max($available, $physical, 0.0);
    }

    private function exceedsStockMessage(Wastage $wastage): string
    {
        return $this->isQuarantineSourced($wastage)
            ? 'Wastage quantity cannot exceed available quarantine stock.'
            : 'Wastage quantity cannot exceed available sector stock.';
    }



    /**
     * Human-readable explanation of why a quarantine line cannot be allocated:
     * names the product, sector and quarantine entry, and says where stock actually is.
     */
    private function buildInsufficientQuarantineMessage(
        Wastage $wastage,
        array $data,
        $productId,
        int $sectorId,
        float $needed,
        float $available,
        int $batchCount
    ): string {
        $fmt = fn (float $n) => rtrim(rtrim(number_format($n, 4, '.', ''), '0'), '.') ?: '0';

        $product = \App\Models\Product::query()->find($productId);
        $productLabel = $product
            ? trim(($product->productName ?? "Product {$productId}")
                . (($product->sku ?? $product->productCode ?? null) ? ' (' . ($product->sku ?? $product->productCode) . ')' : ''))
            : "Product {$productId}";

        $sector = \App\Models\Sector::query()->find($sectorId);
        $sectorLabel = $sector ? ($sector->name ?? $sector->nameEn ?? "Sector {$sectorId}") : "Sector {$sectorId}";

        $entryLabel = null;
        if (!empty($data['quarantineEntryId'])) {
            $entryLabel = QuarantineEntry::query()->whereKey($data['quarantineEntryId'])->value('entryNo');
        }

        // Quarantine stock of this product in the company's other sectors (wrong-sector hint).
        $elsewhere = Stock::query()
            ->where('productId', $productId)
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->where('sectorId', '!=', $sectorId)
            ->where('quantity', '>', 0)
            ->selectRaw('"sectorId", SUM("quantity") AS qty')
            ->groupBy('sectorId')
            ->pluck('qty', 'sectorId');

        $msg = sprintf(
            '%s Product: %s | Sector: %s%s | Needed: %s | Available: %s (%d quarantine batch%s).',
            $this->exceedsStockMessage($wastage),
            $productLabel,
            $sectorLabel,
            $entryLabel ? " | Quarantine ref: {$entryLabel}" : '',
            $fmt($needed),
            $fmt($available),
            $batchCount,
            $batchCount === 1 ? '' : 'es'
        );

        // Diagnostics: every quarantine row of this product in this sector, ignoring company/qty filters.
        $diag = Stock::query()
            ->where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->get()
            ->map(fn (Stock $r) => sprintf(
                '#%d(company %s, qty %s, avail %s, reserved %s)',
                $r->id, $r->companyId ?? '-', $fmt((float) $r->getAttribute('quantity')),
                $fmt((float) $r->getAttribute('availableQty')), $fmt((float) ($r->getAttribute('reservedQty') ?? 0))
            ))->implode(', ');
        $msg .= sprintf(' [v2 | wastage company %s | rows in sector: %s]', $wastage->companyId ?? '-', $diag !== '' ? $diag : 'none');

        if ($available <= 0.00001) {
            $msg .= ' No quarantine stock is left for this product in this sector - it may have been already wasted, returned, or moved.';
        }

        if ($elsewhere->isNotEmpty()) {
            $names = \App\Models\Sector::query()->whereIn('id', $elsewhere->keys())->pluck('name', 'id');
            $parts = $elsewhere->map(fn ($qty, $sid) => ($names[$sid] ?? "Sector {$sid}") . ': ' . $fmt((float) $qty))->values()->implode(', ');
            $msg .= " Quarantine stock exists in other sector(s): {$parts}.";
        }

        return $msg;
    }

    /**
 * Split a required base quantity across this product's quarantine stock rows.
 * Preference: the row named by stockId, then the matching batch, then oldest first.
 * Quantity already taken by other lines of this wastage is treated as reserved.
 *
 * @return array<int, array{0: Stock, 1: float}>
 */
private function allocateQuarantineStocks(Wastage $wastage, array $data, float $needed): array
{
    $productId = $data['productId'] ?? null;
    $batchNo   = $data['batchNo'] ?? null;
    $hintId    = !empty($data['stockId']) ? (int) $data['stockId'] : null;
    $sectorId = (int) ($data['sectorId'] ?? $wastage->sectorId);

$allowed = collect($wastage->sectorIds ?? [])->push($wastage->sectorId)
    ->filter()->map(fn ($v) => (int) $v)->unique();
if (!$allowed->contains($sectorId)) {
    throw ValidationException::withMessages(['sectorId' => ["Sector {$sectorId} is not part of this wastage."]]);
}

    // FIFO: take every quarantine row of this product/sector, oldest first.
    // The stored availableQty can read 0 on quarantine rows that still hold units;
    // onHandQty() reads `quantity` for the quarantine pool.
    $onHand = fn (Stock $s): float => $this->onHandQty($s);

    $rows = Stock::query()
        ->where('sectorId', $sectorId)
        ->where('productId', $productId)
        ->where('stockPool', Stock::POOL_QUARANTINE)
        ->lockForUpdate()
        ->get()
        ->filter(fn (Stock $s) => $onHand($s) > 0)
        ->sortBy(fn (Stock $s) => [$s->getAttribute('acquiredAt') ?? '9999-12-31', $s->id])
        ->values();

    $reserved = $wastage->items()
        ->selectRaw('"stockId", SUM(quantity) AS qty')
        ->groupBy('stockId')
        ->pluck('qty', 'stockId');

    $remaining = $needed;
    $allocations = [];

    foreach ($rows as $stock) {
        $available = $onHand($stock) - (float) ($reserved[$stock->id] ?? 0);
        if ($available <= 0) continue;

        $take = min($available, $remaining);
        $allocations[] = [$stock, $take];
        $remaining -= $take;

        if ($remaining <= 0.00001) break;
    }

    if ($remaining > 0.00001) {
        throw ValidationException::withMessages([
            'quantity' => [$this->buildInsufficientQuarantineMessage(
                $wastage, $data, $productId, $sectorId, $needed, $needed - $remaining, $rows->count()
            )],
        ]);
    }

    return $allocations;
}

   private function resolveStock(Wastage $wastage, array $data): Stock
{
    $quarantineSourced = $this->isQuarantineSourced($wastage);
    $productId = $data['productId'] ?? null;
    $batchNo = $data['batchNo'] ?? null;

    $stock = null;

    // Sector for THIS line (falls back to the wastage's primary sector)
    $sectorId = (int) ($data['sectorId'] ?? $wastage->sectorId);

    $allowed = collect($wastage->sectorIds ?? [])
        ->push($wastage->sectorId)
        ->filter()
        ->map(fn ($v) => (int) $v)
        ->unique()
        ->values();

    if (!$allowed->contains($sectorId)) {
        \Log::warning('Wastage line sector mismatch', [
            'wastageId'       => $wastage->id,
            'lineSectorId'    => $sectorId,
            'sentSectorId'    => $data['sectorId'] ?? null,
            'productId'       => $productId,
            'quarantineId'    => $data['quarantineEntryId'] ?? null,
            'allowed'         => $allowed->all(),
            'rawSectorIds'    => $wastage->getRawOriginal('sectorIds'),
            'primarySectorId' => $wastage->sectorId,
        ]);

        throw ValidationException::withMessages([
            'sectorId' => [sprintf(
                'Line sector %s (product %s, quarantine entry %s) is not in wastage #%s sectors [%s]. Stored sectorIds column: %s',
                $sectorId,
                $productId ?? '-',
                $data['quarantineEntryId'] ?? '-',
                $wastage->id,
                $allowed->implode(', '),
                var_export($wastage->getRawOriginal('sectorIds'), true)
            )],
        ]);
    }

    if ($quarantineSourced) {
        if (!empty($data['stockId'])) {
            $candidate = Stock::query()->whereKey($data['stockId'])->lockForUpdate()->first();
            if (
                $candidate
                && ($candidate->stockPool ?? null) === Stock::POOL_QUARANTINE
                && (int) $candidate->sectorId === $sectorId
                && (empty($productId) || (int) $candidate->productId === (int) $productId)
            ) {
                $stock = $candidate;
            }
        }

        if (!$stock) {
            $base = [
                'sectorId'  => $sectorId,
                'productId' => $productId,
                'stockPool' => Stock::POOL_QUARANTINE,
            ];

            if (!empty($batchNo)) {
                $stock = Stock::query()->where($base)->where('batchNo', $batchNo)
                    ->where('quantity', '>', 0)->orderBy('acquiredAt')->orderBy('id')->lockForUpdate()->first();
            }
            if (!$stock) {
                $stock = Stock::query()->where($base)
                    ->where('quantity', '>', 0)->orderBy('acquiredAt')->orderBy('id')->lockForUpdate()->first();
            }
        }
    } elseif (!empty($data['stockId'])) {
        $stock = Stock::query()->whereKey($data['stockId'])->lockForUpdate()->first();
    } else {
        $base = [
            'sectorId'  => $sectorId,
            'productId' => $productId,
            'stockPool' => Stock::POOL_AVAILABLE,
        ];

        if (!empty($batchNo)) {
            $stock = Stock::query()->where($base)->where('batchNo', $batchNo)->lockForUpdate()->first();
        }
        if (!$stock) {
            $stock = Stock::query()->where($base)->lockForUpdate()->first();
        }
    }

    if (!$stock) {
        throw ValidationException::withMessages([
            'stockId' => [sprintf(
                '%s for product %s in sector %s (company %s).',
                $quarantineSourced ? 'No quarantine stock row found' : 'No stock row found',
                $productId ?? '-', $sectorId, $wastage->companyId
            )],
        ]);
    }

    // Stock is identified by sector; the company on the stock row is not a restriction.
    if ((int) $stock->sectorId !== $sectorId) {
        throw ValidationException::withMessages([
            'stockId' => [sprintf(
                'Stock row #%s is in sector %s, but the line needs sector %s.',
                $stock->id, $stock->sectorId, $sectorId
            )],
        ]);
    }

    if (!empty($productId) && (int) $stock->productId !== (int) $productId) {
        throw ValidationException::withMessages([
            'productId' => ['The selected stock row does not match the requested product.'],
        ]);
    }

    if ($quarantineSourced && ($stock->stockPool ?? null) !== Stock::POOL_QUARANTINE) {
        throw ValidationException::withMessages([
            'stockId' => ['Quarantine-sourced wastage must deduct from quarantine pool stock.'],
        ]);
    }

    return $stock;
}


//     private function resolveStock(Wastage $wastage, array $data): Stock
// {
//     // Ensure companyId and sectorId match the parent wastage record
//     $stock = Stock::query()
//         ->where('companyId', $wastage->companyId)
//         ->where('sectorId', $wastage->sectorId)
//         ->where('productId', $data['productId'])
//         ->lockForUpdate()
//         ->first();

//     if (!$stock) {
//         throw ValidationException::withMessages([
//             'stockId' => ['A matching stock row is required for the selected product and sector.'],
//         ]);
//     }

//     return $stock;
// }
}