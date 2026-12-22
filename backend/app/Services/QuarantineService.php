<?php

namespace App\Services;

use App\Models\MaterialReturn;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\QuarantineReturnItem;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\StockTransferItem;
use App\Services\Integration\TransportVehicleEnsureService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QuarantineService
{
  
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

        // New graded types
        'Plastic Bag - A',
        'Plastic Bag - B',
        'Plastic Bag - C',
        'Jute Bag - A',
        'Jute Bag - B',
        'Jute Bag - C',
    ];

      public function __construct(
        protected StockPoolService $stockPoolService,
        protected StockReturnDestinationService $returnDestinationService,
        protected CustodyService $custodyService,
        protected TransportVehicleEnsureService $transportEnsureService
    ) {
    }


    /**
     * Create a new quarantine entry with items.
     * Deducts stock from available and marks it as quarantine.
     */
    public function create(array $data): QuarantineEntry
    {
        return DB::transaction(function () use ($data) {
            $items = $data['items'] ?? [];

            if (count($items) === 0) {
                throw ValidationException::withMessages([
                    'items' => ['At least one item is required.'],
                ]);
            }

            $source = $data['source'] ?? 'stock_check';
            if ($source === 'transport_vehicle') {
                $source = 'vehicle';
            }

            $entry = QuarantineEntry::query()->create([
                'entryNo'              => QuarantineEntry::generateEntryNo(),
                'companyId'            => $data['companyId'],
                'sectorId'             => $data['sectorId'],
                'quarantineSectorId'   => $data['quarantineSectorId'] ?? null,
                'entryDate'            => $data['entryDate'] ?? now()->toDateString(),
                'source'               => $source,
                'sourceReference'      => $data['sourceReference'] ?? null,
                'sourceType'           => $data['sourceType'] ?? null,
                'sourceId'             => $data['sourceId'] ?? null,
                'reason'               => $data['reason'] ?? null,
                'description'          => $data['description'] ?? null,
                'remarks'              => $data['remarks'] ?? null,
                'status'               => 'draft',
                'createdBy'            => $data['createdBy'],
            ]);

            foreach ($items as $itemData) {
                $this->addItemInternal($entry, $itemData);
            }

            $entry->calculateTotals();

            return $entry->fresh(['items.product', 'sector', 'quarantineSector', 'company']);
        });
    }

    // public function update(QuarantineEntry $entry, array $data): QuarantineEntry
    // {
    //     $this->ensureDraft($entry, 'Only draft and pending review quarantine entries can be updated.');

    //     // A material-return draft's stock already sits in this sector's quarantine pool.
    //     if ($this->isPreQuarantined($entry)) {
    //         unset($data['sectorId']);
    //     }

    //     $entry->update(collect($data)->only([
    //         'entryDate', 'source', 'sourceReference', 'reason', 'description', 'remarks',
    //         'sectorId', 'quarantineSectorId',
    //     ])->all());

    //     return $entry->fresh(['items.product', 'sector', 'quarantineSector', 'company']);
    // }

    public function update(QuarantineEntry $entry, array $data): QuarantineEntry
{
    $this->ensureDraft($entry, 'Only draft and pending review quarantine entries can be updated.');

    // Material-return drafts hold real quarantined stock: sector and source are locked.
    if ($this->isPreQuarantined($entry)) {
        unset($data['sectorId'], $data['source'], $data['sourceType'], $data['sourceId'], $data['sourceReference']);
    }

    $payload = collect($data)->only([
        'entryDate', 'source', 'sourceReference', 'sourceType', 'sourceId',
        'reason', 'description', 'remarks', 'sectorId', 'quarantineSectorId',
    ])->all();

    if (!$this->isPreQuarantined($entry)) {
        $newSource = $payload['source'] ?? $entry->source;
        if ($newSource === 'transport_vehicle') {
            $newSource = 'vehicle';
        }
        $payload['source'] = $newSource;

        $sourceChanged = $newSource !== $entry->source;
        $sectorId = (int) ($payload['sectorId'] ?? $entry->sectorId);
        $sentHolderId = (int) ($payload['sourceId'] ?? 0);

        if ($this->isEntitySource($newSource)) {
            $holderId = $sentHolderId;

            // Sector-wise: the holder is the sector itself.
            if ($holderId <= 0 && $newSource === 'sector') {
                $holderId = $sectorId;
            }

            // Nothing sent and source unchanged: keep the stored holder.
            if ($holderId <= 0 && !$sourceChanged) {
                $holderId = (int) $entry->sourceId;
            }

            if ($holderId <= 0) {
                throw ValidationException::withMessages([
                    'sourceId' => ['Select the ' . str_replace('_', ' ', $newSource) . ' for this quarantine entry.'],
                ]);
            }

            $payload['sourceId'] = $holderId;
            $payload['sourceType'] = $payload['sourceType']
                ?? $this->sourceTypeForEntitySource($newSource)
                ?? $entry->sourceType;
        } elseif ($sourceChanged) {
            // Moving to a non-entity source: drop the old holder unless the client sent a new reference.
            $payload['sourceId'] = $sentHolderId > 0 ? $sentHolderId : null;
            $payload['sourceType'] = $payload['sourceType'] ?? null;
            $payload['sourceReference'] = $payload['sourceReference'] ?? null;
        }
    }

    $entry->update($payload);

    return $entry->fresh(['items.product', 'sector', 'quarantineSector', 'company']);
}

    private function sourceTypeForEntitySource(string $source): ?string
    {
        return match ($source) {
            'sector'     => 'App\\Models\\Sector',
            'department' => 'App\\Models\\Department',
            'employee'   => 'App\\Models\\Employee',
            'vehicle'    => 'App\\Models\\Vehicle',
            'project'    => 'App\\Models\\Project',
            'flock'      => 'App\\Models\\Flock',
            default      => null,
        };
    }

    public function delete(QuarantineEntry $entry): bool
    {
        $this->ensureDraft($entry, 'Only draft and pending review quarantine entries can be deleted.');
        $this->ensureNotMaterialReturnDraft($entry, 'deleted');

        return $entry->delete();
    }

    /* ---------- item management ---------- */

    public function addItem(QuarantineEntry $entry, array $data): QuarantineItem
    {

//         if ($entry->status !== 'draft') {
//     throw ValidationException::withMessages([
//         'items' => ['Lines cannot be added or removed after submission. Cancel this entry and create a new one.'],
//     ]);
// }

        $this->ensureDraft($entry, 'Items can only be added to draft and pending review entries.');
        $this->ensureNotMaterialReturnDraft($entry, 'edited');

        return DB::transaction(function () use ($entry, $data) {
            $item = $this->addItemInternal($entry, $data);
            $entry->calculateTotals();
            return $item->fresh(['product', 'stock']);
        });
    }

    public function updateItem(QuarantineEntry $entry, QuarantineItem $item, array $data): QuarantineItem
    {
        $this->ensureDraft($entry, 'Items can only be updated on draft and pending review entries.');
        $this->ensureNotMaterialReturnDraft($entry, 'edited');
        $this->ensureItemBelongs($entry, $item);

        $quantity = (float) ($data['quantity'] ?? $item->quantity);
        $unitCost = (float) ($data['unitCost'] ?? $item->unitCost);

        if ($this->isStockSource($entry->source) || $this->isEntitySource($entry->source)) {
            $this->resolveStock($entry, array_merge($item->toArray(), $data, [
                'stockId' => $data['stockId'] ?? $item->stockId,
                'productId' => $data['productId'] ?? $item->productId,
                'quantity' => $quantity,
            ]));
        }

        $item->update([
            'productId' => $data['productId'] ?? $item->productId,
            'stockId'   => $data['stockId'] ?? $item->stockId,
            'quantity'  => $quantity,
            'uomId'     => app(UomResolverService::class)->resolveUomId(
                $data['uomId'] ?? null,
                $data['uom'] ?? null,
                (int) $item->productId,
                (int) $entry->companyId
            ) ?? $item->uomId,
            'unitCost'  => $unitCost,
            'totalCost' => $quantity * $unitCost,
            'batchNo'   => $data['batchNo'] ?? $item->batchNo,
            'lotNo'     => $data['lotNo'] ?? $item->lotNo,
            'serialNo'  => $data['serialNo'] ?? $item->serialNo,
            'expiryDate'=> $data['expiryDate'] ?? $item->expiryDate,
            'condition'  => $data['condition'] ?? $item->condition,
            'isTransferAble' => $data['isTransferAble'] ?? $item->isTransferAble ?? 'No',
            'remarks'   => $data['remarks'] ?? $item->remarks,
        ]);

        $entry->calculateTotals();

        return $item->fresh(['product', 'stock']);
    }

    //     public function updateItem(QuarantineEntry $entry, QuarantineItem $item, array $data): QuarantineItem
    // {
    //     $this->ensureDraft($entry, 'Items can only be updated on draft and pending review entries.');
    //     $this->ensureNotMaterialReturnDraft($entry, 'edited');
    //     $this->ensureItemBelongs($entry, $item);

    //     $posted = $entry->status !== 'draft'; // stock already moved on submit

    //     $quantity = (float) ($data['quantity'] ?? $item->quantity);
    //     $unitCost = (float) ($data['unitCost'] ?? $item->unitCost);

    //     if ($posted) {
    //         $changesStock =
    //             abs($quantity - (float) $item->quantity) > 0.0001
    //             || (int) ($data['productId'] ?? $item->productId) !== (int) $item->productId
    //             || (int) ($data['stockId'] ?? $item->stockId) !== (int) $item->stockId;

    //         if ($changesStock) {
    //             throw ValidationException::withMessages([
    //                 'quantity' => ['Product, stock row and quantity cannot be changed after submission. Cancel this entry and create a new one.'],
    //             ]);
    //         }
    //     } elseif ($this->isStockSource($entry->source) || $this->isEntitySource($entry->source)) {
    //         $this->resolveStock($entry, array_merge($item->toArray(), $data, [
    //             'stockId' => $data['stockId'] ?? $item->stockId,
    //             'productId' => $data['productId'] ?? $item->productId,
    //             'quantity' => $quantity,
    //         ]));
    //     }

    //     $item->update([
    //         'productId' => $item->productId,
    //         'stockId'   => $item->stockId,
    //         'quantity'  => $posted ? $item->quantity : $quantity,
    //         'uomId'     => $posted ? $item->uomId : (app(UomResolverService::class)->resolveUomId(
    //             $data['uomId'] ?? null,
    //             $data['uom'] ?? null,
    //             (int) $item->productId,
    //             (int) $entry->companyId
    //         ) ?? $item->uomId),
    
    //             'unitCost'  => $unitCost,
    //             'totalCost' => $quantity * $unitCost,
    //             'batchNo'   => $data['batchNo'] ?? $item->batchNo,
    //             'lotNo'     => $data['lotNo'] ?? $item->lotNo,
    //             'serialNo'  => $data['serialNo'] ?? $item->serialNo,
    //             'expiryDate'=> $data['expiryDate'] ?? $item->expiryDate,
    //             'condition'  => $data['condition'] ?? $item->condition,
    //             'remarks'   => $data['remarks'] ?? $item->remarks,
    //         ]);

    //         $entry->calculateTotals();

    //         return $item->fresh(['product', 'stock']);
    //     }




    /* ---------- transfer state / transferable flag ---------- */

    /**
     * Live transfer lines are those on a non-cancelled transfer. (A rejected
     * transfer drops back to draft and still holds its lines.)
     */
    private function liveTransferLines(?int $excludingTransferId = null)
    {
        return StockTransferItem::query()
            ->whereNotNull('quarantineItemId')
            ->whereHas('transfer', function ($q) use ($excludingTransferId) {
                $q->where('status', '!=', 'cancelled')
                  ->when($excludingTransferId, fn ($qq) => $qq->where('id', '!=', $excludingTransferId));
            });
    }

    /** @return array<int,int> quarantine item ids already carried by a live transfer line */
    public function transferredQuarantineItemIds(?int $excludingTransferId = null): array
    {
        return $this->liveTransferLines($excludingTransferId)
            ->pluck('quarantineItemId')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Stamp `transferred`, `transferId`, `transferNo`, `transferStatus` onto the
     * loaded items of the given entries (response-only attributes).
     *
     * @param  iterable<QuarantineEntry>  $entries
     */
    public function attachTransferState(iterable $entries, ?int $excludingTransferId = null): void
    {
        $items = collect($entries)
            ->filter(fn ($entry) => $entry->relationLoaded('items'))
            ->flatMap(fn ($entry) => $entry->items);

        $this->stampTransferState($items, $excludingTransferId);
    }

    private function stampTransferState($items, ?int $excludingTransferId = null): void
    {
        if ($items->isEmpty()) {
            return;
        }

        $lines = $this->liveTransferLines($excludingTransferId)
            ->whereIn('quarantineItemId', $items->pluck('id')->all())
            ->with('transfer:id,transferNo,status')
            ->get()
            ->groupBy('quarantineItemId');

        foreach ($items as $item) {
            $transfer = $lines->get($item->id)?->first()?->transfer;

            $item->setAttribute('transferred', $transfer !== null);
            $item->setAttribute('transferId', $transfer?->id);
            $item->setAttribute('transferNo', $transfer?->transferNo);
            $item->setAttribute('transferStatus', $transfer?->status);
        }
    }

    public function setItemTransferable(QuarantineEntry $entry, QuarantineItem $item, string $value): QuarantineItem
    {
        $this->ensureItemBelongs($entry, $item);

        if (!in_array($entry->status, ['pending_review', 'under_review', 'decided'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Transferable can only be changed while the entry is in review or decided.'],
            ]);
        }

        if ($this->liveTransferLines()->where('quarantineItemId', $item->id)->exists()) {
            throw ValidationException::withMessages([
                'isTransferAble' => ['This item is already on a transfer, so Transferable can no longer be changed.'],
            ]);
        }

        $item->update(['isTransferAble' => $value]);

        $fresh = $item->fresh(['product', 'stock']);
        $this->stampTransferState(collect([$fresh]));

        return $fresh;
    }

    public function removeItem(QuarantineEntry $entry, QuarantineItem $item): bool
    {

        $this->ensureDraft($entry, 'Items can only be removed from draft and pending review entries.');
        $this->ensureNotMaterialReturnDraft($entry, 'edited');
        $this->ensureItemBelongs($entry, $item);

        $deleted = $item->delete();

        if ($deleted) {
            $entry->calculateTotals();
        }

        return $deleted;
    }

    /* ---------- workflow actions ---------- */

    /**
     * Submit entry for review — deducts stock from available sector stock
     * and changes stock status to quarantine.
     */
    // public function submit(QuarantineEntry $entry): QuarantineEntry
    // {
    //     $this->ensureDraft($entry, 'Only draft  entries can be submitted.');

    //     if ($entry->items()->count() === 0) {
    //         throw ValidationException::withMessages([
    //             'items' => ['Add at least one item before submitting.'],
    //         ]);
    //     }

    //     return DB::transaction(function () use ($entry) {
    //         $this->deductAndQuarantineStock($entry->fresh('items'));
    //         $entry->submit();
    //         return $entry->fresh(['items.product', 'items.stock']);
    //     });
    // }

    public function submit(QuarantineEntry $entry): QuarantineEntry
{
    $this->ensureDraft($entry, 'Only draft entries can be submitted.');

    if ($entry->items()->count() === 0) {
        throw ValidationException::withMessages([
            'items' => ['Add at least one item before submitting.'],
        ]);
    }

    // No stock movement here — stock moves when the review starts.
    $entry->submit();

    return $entry->fresh(['items.product', 'items.stock']);
}

public function startReview(QuarantineEntry $entry, int $userId): QuarantineEntry
{
    if ($entry->status !== 'pending_review') {
        throw ValidationException::withMessages([
            'status' => ['Only pending-review entries can start a review.'],
        ]);
    }

    return DB::transaction(function () use ($entry, $userId) {
        $fresh = $entry->fresh('items');
        $this->deductAndQuarantineStock($fresh);   // fails here if custody/stock is short

        // Serial ledger: status -> 'quarantine' + 'quarantine_in' transaction for
        // every serial named on the lines (no-op for lines without serialNo).
        // Idempotent, so re-running for an already-moved entry is safe.
        app(QuarantineSerialLedgerService::class)->moveIn($fresh->load('items'), $userId);

        $fresh->startReview($userId);

        // PCNS: a review is underway, so item disposition decisions are pending.
        $eventKey = \App\Pcns\Events::key('quarantine.decision_pending');
        if (\App\Pcns\Outbox::enabled($eventKey)) {
            $record = \App\Pcns\Events::quarantineEntry($fresh->id);
            if ($record) {
                \App\Pcns\Outbox::emit($eventKey, $record);
            }
        }

        return $fresh->fresh(['items.product']);
    });
}


public function submitAndStartReview(QuarantineEntry $entry, int $userId): QuarantineEntry
{
    return DB::transaction(function () use ($entry, $userId) {
        // draft -> pending_review (validates draft + at least one item)
        $entry = $this->submit($entry);

        // pending_review -> under_review (deducts stock, fails if custody/stock is short)
        return $this->startReview($entry, $userId);
    });
}


    // public function startReview(QuarantineEntry $entry, int $userId): QuarantineEntry
    // {
    //     if ($entry->status !== 'pending_review') {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only pending-review entries can start a review.'],
    //         ]);
    //     }

    //     $entry->startReview($userId);

    //     return $entry->fresh(['items.product']);
    // }

    /**
     * Make a decision on part or all of a single quarantine item's quantity.
     * If the decision covers less than the full line quantity, the undecided
     * remainder is split off into a new pending QuarantineItem row (same
     * product/stock/batch), leaving this row fully decided at the smaller qty.
     * No stock ledger movement happens here — that already occurred once, in
     * submit(), against the combined quantity — so splitting afterwards is
     * purely a metadata operation.
     */
    public function decideItem(QuarantineEntry $entry, QuarantineItem $item, array $data, int $userId): QuarantineItem
    {
        return $this->applyDecisionSplits($entry, $item, [
            [
                'decision' => $data['decision'],
                'decisionQty' => (float) ($data['decisionQty'] ?? $item->quantity),
                'decisionRemarks' => $data['decisionRemarks'] ?? null,
                'productType' => $data['productType'] ?? null,
                'returnDestination' => $data['returnDestination'] ?? null,
                'mainSectorId' => $data['mainSectorId'] ?? null,
            ],
        ], $userId);
    }

    /**
     * Make several decisions against one item's quantity in a single call —
     * e.g. of 10 units: 2 -> repair, 3 -> scrap, 5 -> return_to_stock. Each
     * split beyond the first is carved off the line via the same auto-split
     * used by decideItem, so it ends up as separate fully-decided rows plus
     * (if the splits don't add up to the full quantity) one leftover pending row.
     *
     * @param  array<int, array{decision: string, decisionQty: float, decisionRemarks?: string}>  $splits
     */
    public function decideItemSplit(QuarantineEntry $entry, QuarantineItem $item, array $splits, int $userId): QuarantineItem
    {
        if (count($splits) === 0) {
            throw ValidationException::withMessages([
                'splits' => ['At least one decision split is required.'],
            ]);
        }

        return $this->applyDecisionSplits($entry, $item, $splits, $userId);
    }

    /**
     * @param  array<int, array{decision: string, decisionQty: float, decisionRemarks?: string}>  $splits
     */
   private function applyDecisionSplits(
    QuarantineEntry $entry,
    QuarantineItem $item,
    array $splits,
    int $userId
): QuarantineItem {
    if (!in_array($entry->status, ['under_review', 'pending_review'], true)) {
        throw ValidationException::withMessages([
            'status' => ['Decisions can only be made on entries under review.'],
        ]);
    }

    $this->ensureItemBelongs($entry, $item);

    if ($item->decision !== 'pending') {
        throw ValidationException::withMessages([
            'decision' => ['This line has already been decided.'],
        ]);
    }

    $totalQty = 0.0;

    foreach ($splits as $split) {
        $decision = $split['decision'] ?? null;
        $qty = (float) ($split['decisionQty'] ?? 0);
        $productType = $split['productType'] ?? null;

        /*
         * Validate decision
         */
        if (!in_array($decision, [
            'repair',
            'scrap',
            'wastage',
            'return_to_stock',
        ], true)) {
            throw ValidationException::withMessages([
                'decision' => [
                    'Invalid decision. Must be: repair, scrap, wastage, or return_to_stock.',
                ],
            ]);
        }

        /*
         * Validate quantity
         */
        if ($qty <= 0) {
            throw ValidationException::withMessages([
                'decisionQty' => [
                    'Each decision quantity must be greater than zero.',
                ],
            ]);
        }

        /*
         * Product type is required only for Scrap / Wastage
         */
        if (in_array($decision, ['scrap', 'wastage'], true)) {
            if (blank($productType)) {
                throw ValidationException::withMessages([
                    'productType' => [
                        'Product type is required for scrap or wastage decisions.',
                    ],
                ]);
            }

            if (!in_array($productType, self::PRODUCT_TYPE_VALUES, true)) {
                throw ValidationException::withMessages([
                    'productType' => [
                        'Invalid product type selected.',
                    ],
                ]);
            }
        } else {
            // Never store product type for repair / return_to_stock
            $split['productType'] = null;
        }

        $totalQty += $qty;
    }

    /*
     * Total decision quantity cannot exceed the current line quantity.
     */
    if ($totalQty > (float) $item->quantity + 0.0001) {
        throw ValidationException::withMessages([
            'decisionQty' => [
                "Decision quantities total {$totalQty}, which exceeds the line quantity ({$item->quantity}).",
            ],
        ]);
    }

    return DB::transaction(function () use (
        $entry,
        $item,
        $splits,
        $userId
    ) {
        $firstDecided = null;
        $current = $item;
        $returnedNow = false;

        foreach ($splits as $split) {
            $decision = $split['decision'];
            $qty = (float) $split['decisionQty'];
            $productType = $split['productType'] ?? null;

            $remainder = (float) $current->quantity - $qty;

            /*
             * Create pending remainder before deciding current quantity.
             */
            $next = $remainder > 0.0001
                ? $this->splitOffRemainder($current)
                : null;

            if ($next !== null) {
                $next->update([
                    'quantity' => $remainder,
                    'totalCost' => $remainder * (float) $next->unitCost,
                ]);
            }

            /*
             * Set decided quantity and cost.
             */
            $current->quantity = $qty;
            $current->totalCost = $qty * (float) $current->unitCost;

            /*
             * Product type is only stored for Scrap / Wastage.
             */
            $current->productType = in_array(
                $decision,
                ['scrap', 'wastage'],
                true
            )
                ? $productType
                : null;

            $current->save();

            /*
             * Apply decision.
             */
            $current->decide(
                $decision,
                $qty,
                $userId,
                $split['decisionRemarks'] ?? null
            );

            /*
             * "Return to Stock" is posted straight away: the quantity leaves
             * the quarantine pool for the chosen destination and a return
             * record is written, exactly like Return Clear Items does.
             */
            if ($decision === 'return_to_stock') {
                $current->refresh();
                $this->postReturnForItems(
                    $entry,
                    collect([$current]),
                    [
                        'returnDestination' => $split['returnDestination']
                            ?? StockReturnDestinationService::DESTINATION_SOURCE_STORE,
                        'mainSectorId' => $split['mainSectorId'] ?? null,
                    ],
                    collect(),
                    $userId
                );
                $returnedNow = true;
            }

            $firstDecided ??= $current;

            /*
             * If there is no remainder, we're finished.
             */
            if ($next === null) {
                break;
            }

            $current = $next;
        }

        $entry->calculateTotals();

        if ($entry->fresh()->allItemsDecided()) {
            $entry->markDecided();
        }

        if ($returnedNow) {
            $this->tryClose($entry);
        }

        return $firstDecided->fresh([
            'product',
            'decider',
        ]);
    });
}

    /**
     * Clone $item into a new pending row with identical product/stock/batch
     * metadata, ready to have its own quantity and decision set by the caller.
     */
    private function splitOffRemainder(QuarantineItem $item): QuarantineItem
    {
        return QuarantineItem::query()->create([
            'quarantineEntryId' => $item->quarantineEntryId,
            'productId'         => $item->productId,
            'stockId'           => $item->stockId,
            'productType'       => null,
            'quantity'          => 0, // set by the caller right after
            'uomId'             => $item->uomId,
            'conversionFactor'  => $item->conversionFactor,
            'baseQuantity'      => $item->baseQuantity,
            'unitCost'          => $item->unitCost,
            'totalCost'         => 0, // set by the caller right after
            'batchNo'           => $item->batchNo,
            'lotNo'             => $item->lotNo,
            'serialNo'          => $item->serialNo,
            'expiryDate'        => $item->expiryDate,
            'condition'         => $item->condition,
            // Carry the Transferable flag over, otherwise a split remainder
            // silently falls back to the column default ("No").
            'isTransferAble'    => $item->isTransferAble ?? 'No',
            'remarks'           => $item->remarks,
            'decision'          => 'pending',
        ]);
    }

    /**
     * Return items to stock — for items decided as return_to_stock.
     *
     * @param  array<string, mixed>  $payload
     */
    public function returnToStock(QuarantineEntry $entry, array $payload, int $userId): QuarantineEntry
    {
        // Lines already returned (immediately at decision time) are skipped.
        $returnItems = $entry->items()
            ->where('decision', 'return_to_stock')
            ->whereNotIn(
                'id',
                QuarantineReturnItem::query()
                    ->where('quarantineEntryId', $entry->id)
                    ->select('quarantineItemId')
            )
            ->get();

        if ($returnItems->isEmpty()) {
            throw ValidationException::withMessages([
                'items' => ['No items are marked for return to stock.'],
            ]);
        }

        $defaults = [
            'returnDestination' => $payload['returnDestination'] ?? StockReturnDestinationService::DESTINATION_SOURCE_STORE,
            'mainSectorId' => $payload['mainSectorId'] ?? null,
        ];

        $linePayloads = collect($payload['items'] ?? [])->keyBy(fn ($line) => (int) ($line['id'] ?? 0));

        DB::transaction(function () use ($entry, $returnItems, $defaults, $linePayloads, $userId) {
            $this->postReturnForItems($entry, $returnItems, $defaults, $linePayloads, $userId);
        });

        $this->tryClose($entry);

        return $entry->fresh(['items.product', 'returnItems.returnSector', 'returnItems.quarantineItem.product']);
    }

    /**
     * Post the given return_to_stock lines back into available stock and write
     * their return records. Shared by returnToStock() and the immediate return
     * made when a line is decided. Run inside a transaction.
     *
     * @param  \Illuminate\Support\Collection<int, QuarantineItem>  $returnItems
     * @param  array<string, mixed>  $defaults
     * @param  \Illuminate\Support\Collection  $linePayloads
     */
    private function postReturnForItems(
        QuarantineEntry $entry,
        $returnItems,
        array $defaults,
        $linePayloads,
        int $userId
    ): void {
        foreach ($returnItems as $item) {
            $line = $linePayloads->get((int) $item->id, []);
            $returnQty = (float) ($line['returnQty'] ?? $item->decisionQty);

            if ($returnQty <= 0 || $returnQty > (float) $item->decisionQty) {
                throw ValidationException::withMessages([
                    'returnQty' => ["Invalid return quantity for quarantine item #{$item->id}."],
                ]);
            }

            // Two-condition model: return-to-stock always lands 'good'.
            // 'used' stock only ever exists while custodied (in_custody
            // pool); the physical disposition lives on
            // quarantine_items.condition and the return destination pool,
            // never on stocks.stockCondition.
            $condition = Stock::CONDITION_GOOD;

            $resolved = $this->returnDestinationService->resolveLineDestination(
                (int) $entry->sectorId,
                $defaults,
                $line
            );

            // Same batch/lot row the line was taken from (as cancel() does).
            $batchStock = Stock::query()
                ->where('companyId', $entry->companyId)
                ->where('sectorId', $entry->sectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_QUARANTINE)
                ->when($item->batchNo, fn ($q) => $q->where('batchNo', $item->batchNo), fn ($q) => $q->whereNull('batchNo'))
                ->when($item->lotNo, fn ($q) => $q->where('lotNo', $item->lotNo), fn ($q) => $q->whereNull('lotNo'))
                ->where('availableQty', '>', 0)
                ->lockForUpdate()
                ->first();

            $quarantineStock = $batchStock ?: Stock::query()
                ->where('companyId', $entry->companyId)
                ->where('sectorId', $entry->sectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_QUARANTINE)
                ->where('availableQty', '>', 0)
                ->lockForUpdate()
                ->first();

            $ledgerMeta = [
                'referenceNo' => $entry->entryNo,
                'documentType' => QuarantineEntry::class,
                'documentId' => $entry->id,
                'transactionTypeOut' => 'recheck_out',
                'transactionTypeIn' => 'return_in',
            ];

            $baseReturnQty = $this->quarantineItemBaseQuantity($item, $returnQty);

            $toSource = ($resolved['returnDestination'] ?? null) === StockReturnDestinationService::DESTINATION_SOURCE_STORE
                && (int) $resolved['returnSectorId'] === (int) $entry->sectorId;

            if ($toSource && $batchStock && (float) $batchStock->availableQty + 0.0001 >= $baseReturnQty) {
                // Give the stock back to where it came from, exactly like cancel():
                // same batch, available pool (or the vehicle/employee custody).
                $isEntity = $this->isEntitySource($entry->source);

                $this->stockPoolService->transferPool(
                    $batchStock,
                    $baseReturnQty,
                    $isEntity ? Stock::POOL_IN_CUSTODY : Stock::POOL_AVAILABLE,
                    $isEntity ? ($item->stockCondition ?: Stock::CONDITION_GOOD) : $condition,
                    $ledgerMeta
                );

                if ($isEntity) {
                    $custodyType = $this->custodyTypeForSource($entry->source);
                    $holderIds = $custodyType === 'vehicle'
                        ? $this->transportEnsureService->custodyHolderIds((int) $entry->sourceId, (int) $entry->companyId)
                        : [(int) $entry->sourceId];
                    $left = $returnQty;
                    $assignments = StockCustodyAssignment::query()
                        ->where('companyId', $entry->companyId)
                        ->where('custodyType', $custodyType)
                        ->whereIn('custodyHolderId', $holderIds)
                        ->where('stockId', $item->stockId)
                        ->where('productId', $item->productId)
                        ->where('returnedQty', '>', 0)
                        ->orderByDesc('assignedAt')
                        ->lockForUpdate()
                        ->get();

                    foreach ($assignments as $a) {
                        if ($left <= 0.0001) break;
                        $undo = min($left, (float) $a->returnedQty);
                        $left -= $undo;
                        $newReturned = (float) $a->returnedQty - $undo;
                        $a->forceFill([
                            'returnedQty' => $newReturned,
                            'status' => $newReturned <= 0.0001 ? 'active' : 'partially_returned',
                        ])->save();
                    }
                }
            } elseif ($quarantineStock) {
                $this->returnDestinationService->releaseFromPoolToAvailable(
                    $quarantineStock,
                    $baseReturnQty,
                    $resolved['returnSectorId'],
                    $condition,
                    $ledgerMeta
                );
            } else {
                $this->stockPoolService->addToAvailablePool([
                    'productId' => $item->productId,
                    'sectorId' => $resolved['returnSectorId'],
                    'companyId' => $entry->companyId,
                    'quantity' => $baseReturnQty,
                    'unitCost' => (float) $item->unitCost,
                    'batchNo' => $item->batchNo,
                    'lotNo' => $item->lotNo,
                    'stockCondition' => $condition,
                ]);
            }

            QuarantineReturnItem::query()->create([
                'quarantineEntryId' => $entry->id,
                'quarantineItemId' => $item->id,
                'returnQty' => $returnQty,
                'returnSectorId' => $resolved['returnSectorId'],
                'returnDestination' => $resolved['returnDestination'],
                'stockCondition' => $condition,
                'returnedBy' => $userId,
                'returnedAt' => now(),
                'remarks' => $line['remarks'] ?? null,
            ]);

            // Serial ledger: returned to source -> restore the previous holder
            // (e.g. the vehicle); otherwise land in the chosen return sector.
            app(QuarantineSerialLedgerService::class)->release(
                $entry,
                $item,
                (int) round($returnQty),
                $toSource ? null : (int) $resolved['returnSectorId'],
                $userId,
                'Returned to stock'
            );
        }
    }

    public function getReturnHistory(QuarantineEntry $entry)
    {
        return QuarantineReturnItem::query()
            ->where('quarantineEntryId', $entry->id)
            ->with(['quarantineItem.product', 'returnSector', 'returnedByUser'])
            ->orderByDesc('returnedAt')
            ->get();
    }

    public function close(QuarantineEntry $entry): QuarantineEntry
    {
        if ($entry->status !== 'decided') {
            throw ValidationException::withMessages([
                'status' => ['Only decided entries can be closed.'],
            ]);
        }

        if ($entry->hasPendingItems()) {
            throw ValidationException::withMessages([
                'items' => ['All quarantine items must be decided before closing the entry.'],
            ]);
        }

        $entry->close();

        return $entry->fresh(['items.product']);
    }

    public function cancel(QuarantineEntry $entry): QuarantineEntry
    {
        if (in_array($entry->status, ['closed', 'cancelled'], true)) {
            throw ValidationException::withMessages([
                'status' => ['This entry is already closed or cancelled.'],
            ]);
        }

        $this->ensureNotMaterialReturnDraft($entry, 'cancelled');

        // If stock was already deducted (post-submit), undo the submit leg:
        // release each line's quantity from the quarantine pool back into the
        // entry sector's available pool, exactly like returnToStock does.
        if (
        in_array($entry->status, ['pending_review', 'under_review', 'decided'], true)
        && $this->holdsQuarantineStock($entry)
    ) {
                DB::transaction(function () use ($entry) {
                    $isEntity = $this->isEntitySource($entry->source);
                    $custodyType = $this->custodyTypeForSource($entry->source);
                    $holderIds = $isEntity
                        ? ($custodyType === 'vehicle'
                            ? $this->transportEnsureService->custodyHolderIds((int) $entry->sourceId, (int) $entry->companyId)
                            : [(int) $entry->sourceId])
                        : [];

                    foreach ($entry->items as $item) {
                        // lines already sent back to stock have nothing left in quarantine
                        if ($item->decision === 'return_to_stock'
                            && QuarantineReturnItem::where('quarantineItemId', $item->id)->exists()) {
                            continue;
                        }

                        $baseQty = $this->quarantineItemBaseQuantity($item, (float) $item->quantity);

                        $qStock = Stock::query()
                            ->where('companyId', $entry->companyId)
                            ->where('sectorId', $entry->sectorId)
                            ->where('productId', $item->productId)
                            ->where('stockPool', Stock::POOL_QUARANTINE)
                            ->when($item->batchNo, fn ($q) => $q->where('batchNo', $item->batchNo), fn ($q) => $q->whereNull('batchNo'))
                            ->when($item->lotNo, fn ($q) => $q->where('lotNo', $item->lotNo), fn ($q) => $q->whereNull('lotNo'))
                            ->where('availableQty', '>', 0)
                            ->lockForUpdate()
                            ->first();

                        if (!$qStock || (float) $qStock->availableQty + 0.0001 < $baseQty) {
                            throw ValidationException::withMessages([
                                'items' => ["Cannot cancel: product {$item->productId} (batch {$item->batchNo}) no longer has its full quantity in quarantine."],
                            ]);
                        }

                        $targetPool = $isEntity ? Stock::POOL_IN_CUSTODY : Stock::POOL_AVAILABLE;
                        $targetCondition = $item->stockCondition ?: Stock::CONDITION_GOOD;

                        $this->stockPoolService->transferPool($qStock, $baseQty, $targetPool, $targetCondition, [
                            'referenceNo' => $entry->entryNo,
                            'documentType' => QuarantineEntry::class,
                            'documentId' => $entry->id,
                            'transactionTypeOut' => 'quarantine_out',
                            'transactionTypeIn' => 'quarantine_in',
                        ]);

                        // Serial ledger: back to the pre-quarantine holder/sector.
                        app(QuarantineSerialLedgerService::class)->release(
                            $entry, $item, null, null, auth()->id(), 'Quarantine cancelled'
                        );

                        // re-open the custody balance on the assignment(s) tied to this stock row
                        if ($isEntity) {
                            $left = (float) $item->quantity;
                            $assignments = StockCustodyAssignment::query()
                                ->where('companyId', $entry->companyId)
                                ->where('custodyType', $custodyType)
                                ->whereIn('custodyHolderId', $holderIds)
                                ->where('stockId', $item->stockId)
                                ->where('productId', $item->productId)
                                ->where('returnedQty', '>', 0)
                                ->orderByDesc('assignedAt')      // undo the newest returns first
                                ->lockForUpdate()
                                ->get();

                            foreach ($assignments as $a) {
                                if ($left <= 0.0001) break;
                                $undo = min($left, (float) $a->returnedQty);
                                $left -= $undo;
                                $newReturned = (float) $a->returnedQty - $undo;
                                $a->forceFill([
                                    'returnedQty' => $newReturned,
                                    'status' => $newReturned <= 0.0001 ? 'active' : 'partially_returned',
                                ])->save();
                            }
                        }
                    }

                    $entry->update(['stockMoved' => false]);
                    $entry->cancel();
                });
            } else {
                $entry->cancel();
            }

        return $entry->fresh(['items.product']);
    }

    private function holdsQuarantineStock(QuarantineEntry $entry): bool
        {
            return $this->isPreQuarantined($entry)
                || (bool) $entry->stockMoved;
        }

    /* ---------- private helpers ---------- */

    private function addItemInternal(QuarantineEntry $entry, array $data): QuarantineItem
    {
        $quantity = (float) ($data['quantity'] ?? 0);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        $stock = $this->resolveStock($entry, $data);
        $unitCost = (float) ($data['unitCost'] ?? $stock->unitCost ?? 0);
        $uomId = app(UomResolverService::class)->resolveUomId(
            $data['uomId'] ?? null,
            $data['uom'] ?? null,
            (int) $data['productId'],
            (int) $entry->companyId
        );
        $converted = $uomId
            ? app(UnitConversionService::class)->operationalToBase(
                (int) $data['productId'],
                (int) $uomId,
                $quantity,
                'issue'
            )
            : [
                'baseQuantity' => $quantity,
                'conversionFactor' => (float) ($data['conversionFactor'] ?? 1),
            ];

        $item = $entry->items()->create([
            'productId' => $data['productId'],
            'stockId'   => $stock->id,
            'quantity'  => $quantity,
            'uomId'     => $uomId,
            'conversionFactor' => (float) ($converted['conversionFactor'] ?? $data['conversionFactor'] ?? 1),
            'baseQuantity' => (float) ($converted['baseQuantity'] ?? $quantity),
            'unitCost'  => $unitCost,
            'totalCost' => $quantity * $unitCost,
            'batchNo'   => $data['batchNo'] ?? null,
            'lotNo'     => $data['lotNo'] ?? null,
            'serialNo'  => $data['serialNo'] ?? null,
            'expiryDate'=> $data['expiryDate'] ?? null,
            'condition'  => $data['condition'] ?? null,
            'isTransferAble' => $data['isTransferAble'] ?? 'No',
            'remarks'   => $data['remarks'] ?? null,
            'decision'  => 'pending',
        ]);

        // Per-serial registry: serials named on a quarantine line are
        // recorded at draft time; the pool transfer on approval re-points
        // them at the quarantine stock row.
        if (!empty($data['serialNo'])) {
            app(ProductSerialService::class)->register((int) $data['productId'], (string) $data['serialNo'], [
                'companyId' => $entry->companyId,
                'sectorId' => $entry->sectorId,
                'stockId' => $stock->id,
                'stockCondition' => $stock->stockCondition,
                'batchNo' => $data['batchNo'] ?? null,
                'lotNo' => $data['lotNo'] ?? null,
                'status' => \App\Models\ProductSerial::STATUS_QUARANTINE,
            ]);
        }

        return $item;
    }

    private function deductAndQuarantineStock(QuarantineEntry $entry): void
    {
        // Entries created from a damaged material return: the stock was parked in the
        // quarantine pool when the return was accepted, so there is nothing to move.
        if ($this->isPreQuarantined($entry) || $entry->stockMoved) {
            return;
        }

        if ($this->isEntitySource($entry->source)) {
            $this->releaseCustodyAndQuarantineStock($entry);
        } else {
            $this->quarantineFromAvailableStock($entry);
        }

        $entry->update(['stockMoved' => true]);
    }

    /**
     * Stock-sourced entries (stock_good): for every line, take the quantity from the
     * line's own stock row (its batch) first; if that row is short, take the rest from
     * the other good/available rows of the same product in the same sector (oldest
     * acquired first). Nothing is moved unless EVERY line can be covered in full, and
     * all shortages are reported together.
     *
     * A line that ends up spread over several rows is split into one line per row, so
     * later decisions (return to stock, repair, scrap...) point at the row/batch that
     * really holds the quarantined quantity.
     */
    private function quarantineFromAvailableStock(QuarantineEntry $entry): void
    {
        $plans = $this->planAvailableAllocation($entry);

        foreach ($plans as $plan) {
            /** @var QuarantineItem $item */
            $item   = $plan['item'];
            $slices = $plan['slices'];
            $reuse  = true;

            // Remember what the line said when it was drafted, so the audit trail can
            // show a batch substitution (the line itself is rewritten below).
            $origBatch   = $item->batchNo;
            $origRemarks = $item->remarks;

            foreach ($slices as $slice) {
                /** @var Stock $row */
                $row = $slice['stock'];

                $this->stockPoolService->transferPool(
                    $row,
                    $slice['baseQty'],
                    Stock::POOL_QUARANTINE,
                    $row->stockCondition ?? Stock::CONDITION_GOOD,
                    [
                        'referenceNo' => $entry->entryNo,
                        'documentType' => QuarantineEntry::class,
                        'documentId' => $entry->id,
                        'transactionTypeOut' => 'quarantine_out',
                        'transactionTypeIn' => 'quarantine_in',
                    ]
                );

                // Single slice on the line's own row: the line is already correct.
                if (count($slices) === 1 && (int) $row->id === (int) $item->stockId) {
                    continue;
                }

                $this->bindAllocationSlice($item, $reuse, $slice, $origBatch, $origRemarks);
                $reuse = false;
            }
        }

        $entry->calculateTotals();
    }

    /**
     * Decide, without moving anything, which stock rows cover each line.
     * Locks every candidate row and accounts for quantities already planned for
     * earlier lines of the same entry.
     *
     * @return array<int, array{item: QuarantineItem, slices: array<int, array{stock: Stock, baseQty: float, opQty: float}>}>
     */
    private function planAvailableAllocation(QuarantineEntry $entry): array
    {
        $consumed  = [];   // stockId => base qty already planned
        $plans     = [];
        $shortages = [];

        foreach ($entry->items as $item) {
            $lineBase  = $this->quarantineItemBaseQuantity($item, (float) $item->quantity);
            $remaining = $lineBase;
            $slices    = [];

            $primary = $item->stockId
                ? Stock::query()->whereKey($item->stockId)->lockForUpdate()->first()
                : null;

            $candidates = collect();
            if (
                $primary
                && $primary->stockPool === Stock::POOL_AVAILABLE
                && $primary->stockCondition === Stock::CONDITION_GOOD
            ) {
                $candidates->push($primary);
            }

            $others = Stock::query()
                ->where('companyId', $entry->companyId)
                ->where('sectorId', $entry->sectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->when($primary, fn ($q) => $q->where('id', '!=', $primary->id))
                ->orderBy('acquiredAt')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            foreach ($candidates->concat($others) as $row) {
                if ($remaining <= 0.0001) {
                    break;
                }

                $free = (float) $row->getAvailableQty() - (float) ($consumed[$row->id] ?? 0);
                $take = min($remaining, $free);

                if ($take <= 0.0001) {
                    continue;
                }

                $consumed[$row->id] = (float) ($consumed[$row->id] ?? 0) + $take;
                $remaining -= $take;
                $slices[] = ['stock' => $row, 'baseQty' => $take, 'opQty' => 0.0];
            }

            if ($remaining > 0.0001) {
                $name = $item->product?->productName ?? ('Product #' . $item->productId);
                $got  = $lineBase - $remaining;
                $shortages[] = "{$name}" . ($item->batchNo ? " ({$item->batchNo})" : '')
                    . ": required {$lineBase}, available in this sector {$got}.";
                continue;
            }

            // Express each slice in the line's operational unit; last slice takes the rounding remainder.
            $opTotal = (float) $item->quantity;
            $opSoFar = 0.0;
            $last    = count($slices) - 1;
            foreach ($slices as $i => &$slice) {
                $slice['opQty'] = $i === $last
                    ? round($opTotal - $opSoFar, 4)
                    : round($opTotal * ($slice['baseQty'] / $lineBase), 4);
                $opSoFar += $slice['opQty'];
            }
            unset($slice);

            $plans[] = ['item' => $item, 'slices' => $slices];
        }

        if ($shortages !== []) {
            throw ValidationException::withMessages(['quantity' => $shortages]);
        }

        return $plans;
    }

    /**
     * Point a line (first slice) or a new sibling line (later slices) at the row that
     * actually supplied that part of the quantity, so the line's batch/lot/expiry/cost
     * always match the stock row and the quarantine pool row it was moved into
     * (transferPool creates the quarantine row with the SOURCE row's batch and lot).
     * When the batch differs from the drafted one, a note is added to the line's remarks.
     *
     * @param  array{stock: Stock, baseQty: float, opQty: float}  $slice
     */
    private function bindAllocationSlice(
        QuarantineItem $item,
        bool $first,
        array $slice,
        ?string $origBatch = null,
        ?string $origRemarks = null
    ): void {
        /** @var Stock $row */
        $row   = $slice['stock'];
        $unit  = (float) ($row->unitCost ?? $item->unitCost);
        $attrs = [
            'stockId'        => $row->id,
            'batchNo'        => $row->batchNo,
            'lotNo'          => $row->lotNo,
            'expiryDate'     => $row->expiryDate,
            'stockCondition' => $row->stockCondition,
            'quantity'       => $slice['opQty'],
            'baseQuantity'   => $slice['baseQty'],
            'unitCost'       => $unit,
            'totalCost'      => $slice['opQty'] * $unit,
        ];

        if (($row->batchNo ?: null) !== ($origBatch ?: null)) {
            $note = sprintf(
                'Batch changed at review: %s -> %s (%s) because the drafted batch had insufficient stock.',
                $origBatch ?: 'no batch',
                $row->batchNo ?: 'no batch',
                rtrim(rtrim(number_format($slice['baseQty'], 4, '.', ''), '0'), '.')
            );
            $attrs['remarks'] = trim(($origRemarks ? $origRemarks . ' | ' : '') . $note);
        }

        if ($first) {
            $item->update($attrs);          // first slice reuses the original line
            return;
        }

        $copy = $item->replicate();         // later slices become sibling lines
        $copy->fill($attrs);
        $copy->decision = 'pending';
        $copy->save();
    }

    /**
     * Entity-sourced entries: for every line, keep the drafted batch when the holder's open
     * custody on it covers the quantity. Otherwise take the quantity from the other batches
     * (stock rows) of the same product the holder still has in open custody, oldest first.
     * A line spread over several batches is split into one line per batch; a note is added
     * to the remarks when the batch changes. A line that no batch combination can cover is
     * left untouched so assertEntityCustodyCoversEntry() reports the shortage.
     */
    private function rebindEntityLinesToOpenCustody(QuarantineEntry $entry, string $custodyType, int $holderId): void
    {
        $holderIds = $custodyType === 'vehicle'
            ? $this->transportEnsureService->custodyHolderIds($holderId, (int) $entry->companyId)
            : [$holderId];

        $consumed = []; // stockId => operational qty already planned for earlier lines

        foreach ($entry->items as $item) {
            $lineQty   = (float) $item->quantity;
            $productId = (int) $item->productId;
            $ownId     = (int) $item->stockId;

            if ($lineQty <= 0 || $productId <= 0) {
                continue;
            }

            $balances = [];
            StockCustodyAssignment::query()
                ->whereIn('companyId', $this->custodyCompanyIds($entry, $productId, $ownId))
                ->where('custodyType', $custodyType)
                ->whereIn('custodyHolderId', $holderIds)
                ->where('productId', $productId)
                ->whereIn('status', ['active', 'partially_returned'])
                ->whereHas('stock')
                ->orderBy('assignedAt')
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->each(function (StockCustodyAssignment $row) use (&$balances) {
                    $balance = (float) $row->balanceQty();
                    if ($balance > 0.0001) {
                        $key = (int) $row->stockId;
                        $balances[$key] = ($balances[$key] ?? 0.0) + $balance;
                    }
                });

            $order = array_keys($balances);
            if (isset($balances[$ownId])) {
                $order = array_merge([$ownId], array_values(array_diff($order, [$ownId])));
            }

            $remaining = $lineQty;
            $slices    = [];
            foreach ($order as $stockId) {
                if ($remaining <= 0.0001) {
                    break;
                }
                $take = min($remaining, $balances[$stockId] - ($consumed[$stockId] ?? 0.0));
                if ($take <= 0.0001) {
                    continue;
                }
                $slices[]   = ['stockId' => (int) $stockId, 'qty' => $take];
                $remaining -= $take;
            }

            if ($remaining > 0.0001) {
                continue; // not coverable: the coverage check reports it with the product name
            }

            $stocks = Stock::query()
                ->whereIn('id', array_column($slices, 'stockId'))
                ->get()
                ->keyBy('id');
            if ($stocks->count() !== count($slices)) {
                continue;
            }

            foreach ($slices as $slice) {
                $consumed[$slice['stockId']] = ($consumed[$slice['stockId']] ?? 0.0) + $slice['qty'];
            }

            // The line's own batch covers it on its own: nothing to change.
            if (count($slices) === 1 && $slices[0]['stockId'] === $ownId) {
                continue;
            }

            $origBatch   = $item->batchNo;
            $origRemarks = $item->remarks;
            $origBase    = $this->quarantineItemBaseQuantity($item, $lineQty);
            $first       = true;

            foreach ($slices as $slice) {
                $this->bindAllocationSlice(
                    $item,
                    $first,
                    [
                        'stock'   => $stocks->get($slice['stockId']),
                        'baseQty' => $origBase * ($slice['qty'] / $lineQty),
                        'opQty'   => round($slice['qty'], 4),
                    ],
                    $origBatch,
                    $origRemarks
                );
                $first = false;
            }
        }
    }

    private function releaseCustodyAndQuarantineStock(QuarantineEntry $entry): void
    {
        $holderId = (int) ($entry->sourceId ?? 0);
        if ($holderId <= 0) {
            throw ValidationException::withMessages([
                'sourceId' => ['Entity quarantine requires a linked sourceId (holder id).'],
            ]);
        }

        $custodyType = $this->custodyTypeForSource($entry->source);

        // If a line's drafted batch no longer has open custody for this holder, switch the
        // line to another batch the holder still holds (oldest custody first) before checking.
        $this->rebindEntityLinesToOpenCustody($entry, $custodyType, $holderId);
        $entry->load('items');

        // All-or-nothing: report every short line (with product names) before moving stock.
        $this->assertEntityCustodyCoversEntry($entry, $custodyType, $holderId);

        foreach ($entry->items as $item) {
            $operationalQty = (float) $item->quantity;
            $baseQty = $this->quarantineItemBaseQuantity($item, $operationalQty);

            // Release the quantity from as many open assignments as needed. Balances
            // are re-read per line, so several lines on one stock row consume it in turn.
            $remaining = $operationalQty;
            $assignments = $this->entityCustodyQuery(
                $entry,
                $custodyType,
                $holderId,
                (int) $item->stockId,
                (int) $item->productId
            )->lockForUpdate()->get();

            foreach ($assignments as $assignment) {
                if ($remaining <= 0.0001) {
                    break;
                }
                $take = min($remaining, (float) $assignment->balanceQty());
                if ($take <= 0.0001) {
                    continue;
                }

                $this->custodyService->returnQty(
                    $assignment,
                    $take,
                    (int) $entry->sectorId,
                    (int) $entry->createdBy,
                    true
                );
                $remaining -= $take;
            }

            if ($remaining > 0.0001) {
                // Defensive: the pre-check should have caught this.
                $this->findOpenEntityCustody(
                    $entry,
                    $custodyType,
                    $holderId,
                    (int) $item->stockId,
                    (int) $item->productId,
                    $remaining
                );
            }

            $sourceStock = Stock::query()->whereKey($item->stockId)->lockForUpdate()->first()
                ?: $this->resolveStock($entry, $item->toArray());

            // Custody holdings sit on a used/in_custody row (or a legacy
            // used/available row) — transfer into quarantine. Off-books
            // custody (qty already removed, no backing row) falls back to addToPool.
            // Two-condition model: once stock leaves custody it is always
            // 'good' — 'used' only ever exists on in_custody rows. The
            // physical disposition is recorded on quarantine_items.condition.
            if (
                in_array($sourceStock->stockPool ?? null, [Stock::POOL_AVAILABLE, Stock::POOL_IN_CUSTODY], true)
                && (float) $sourceStock->availableQty + 0.0001 >= $baseQty
            ) {
                $this->stockPoolService->transferPool(
                    $sourceStock,
                    $baseQty,
                    Stock::POOL_QUARANTINE,
                    Stock::CONDITION_GOOD,
                    [
                        'referenceNo' => $entry->entryNo,
                        'documentType' => QuarantineEntry::class,
                        'documentId' => $entry->id,
                        'transactionTypeOut' => 'quarantine_out',
                        'transactionTypeIn' => 'quarantine_in',
                        'createdBy' => $entry->createdBy,
                    ]
                );
            } else {
                $this->stockPoolService->addToPool(
                    $sourceStock,
                    $baseQty,
                    Stock::POOL_QUARANTINE,
                    Stock::CONDITION_GOOD,
                    [
                        'referenceNo' => $entry->entryNo,
                        'documentType' => QuarantineEntry::class,
                        'documentId' => $entry->id,
                        'transactionType' => 'quarantine_in',
                        'createdBy' => $entry->createdBy,
                    ]
                );
            }
        }
    }

    private function resolveStock(QuarantineEntry $entry, array $data): Stock
    {
        if ($this->isPreQuarantined($entry)) {
            return $this->resolvePreQuarantinedStock($entry, $data);
        }

        if ($this->isEntitySource($entry->source)) {
            return $this->resolveEntityCustodyStock($entry, $data);
        }

        $quantity = (float) ($data['quantity'] ?? 0);

        if (!empty($data['stockId'])) {
            $stock = Stock::query()->whereKey($data['stockId'])->lockForUpdate()->first();
        } else {
            $stock = Stock::query()
                ->where('companyId', $entry->companyId)
                ->where('sectorId', $entry->sectorId)
                ->where('productId', $data['productId'])
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('availableQty', '>', 0)
                ->lockForUpdate()
                ->first();
        }

        if (!$stock) {
            throw ValidationException::withMessages([
                'stockId' => ['No matching stock row found for the selected product and sector.'],
            ]);
        }

        if ((int) $stock->sectorId !== (int) $entry->sectorId) {
            throw ValidationException::withMessages([
                'stockId' => ['The selected stock row does not belong to the quarantine sector.'],
            ]);
        }

        if ($stock->stockPool !== Stock::POOL_AVAILABLE) {
            throw ValidationException::withMessages([
                'stockId' => ['Only available-pool stock rows can be quarantined from current stock.'],
            ]);
        }

        $expectedCondition = $this->expectedStockConditionForSource($entry->source);
        if ($expectedCondition !== null && $stock->stockCondition !== $expectedCondition) {
            throw ValidationException::withMessages([
                'stockId' => ["The selected stock row must be in the {$expectedCondition} condition for this source."],
            ]);
        }

        $baseQty = $this->operationalToBaseForEntryData($entry, $data, $quantity);

        if ($quantity > 0 && (float) $stock->availableQty + 0.0001 < $baseQty) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity cannot exceed the available stock quantity (' . $stock->availableQty . ').'],
            ]);
        }

        return $stock;
    }

    private function resolveEntityCustodyStock(QuarantineEntry $entry, array $data): Stock
    {
        $quantity = (float) ($data['quantity'] ?? 0);
        $holderId = (int) ($entry->sourceId ?? 0);
        $stockId = (int) ($data['stockId'] ?? 0);
        $productId = (int) ($data['productId'] ?? 0);

        if ($holderId <= 0) {
            throw ValidationException::withMessages([
                'sourceId' => ['Entity quarantine requires a linked sourceId (holder id).'],
            ]);
        }

        if ($stockId <= 0) {
            throw ValidationException::withMessages([
                'stockId' => ['A stock row linked to entity custody is required.'],
            ]);
        }

        $this->findOpenEntityCustody(
            $entry,
            $this->custodyTypeForSource($entry->source),
            $holderId,
            $stockId,
            $productId,
            $quantity
        );

        $stock = Stock::query()->whereKey($stockId)->lockForUpdate()->first();
        if (!$stock) {
            $trashed = Stock::withTrashed()->whereKey($stockId)->first();
            if ($trashed) {
                throw ValidationException::withMessages([
                    'stockId' => ['The custody stock row has been removed. Remove this quarantine line and re-record the entity stock.'],
                ]);
            }

            throw ValidationException::withMessages([
                'stockId' => ['No matching stock row found for the selected custody assignment.'],
            ]);
        }

        if ((int) $stock->sectorId !== (int) $entry->sectorId) {
            throw ValidationException::withMessages([
                'stockId' => ['The custody stock row does not belong to the quarantine origin sector.'],
            ]);
        }

        return $stock;
    }

    /**
     * Company ids an entity-custody row may legitimately carry: the entry's company plus
     * the stock row's and the product's company (stock/custody inherit the product's
     * company, which can differ from the sector's company).
     *
     * @return array<int, int>
     */
    private function custodyCompanyIds(QuarantineEntry $entry, int $productId = 0, int $stockId = 0): array
    {
        $ids = [(int) $entry->companyId];

        if ($stockId > 0) {
            $ids[] = (int) Stock::query()->whereKey($stockId)->value('companyId');
        }
        if ($productId > 0) {
            $ids[] = (int) \App\Models\Product::query()->whereKey($productId)->value('companyId');
        }

        return array_values(array_unique(array_filter($ids)));
    }

    /**
     * Open custody assignments for one stock row/product held by the entry's holder
     * (balance not filtered here). Callers lock and filter by balance as needed.
     */
    private function entityCustodyQuery(
        QuarantineEntry $entry,
        string $custodyType,
        int $holderId,
        int $stockId,
        int $productId
    ) {
        // Vehicle custody may be keyed by the local vehicles.id or the
        // external transport id - accept both forms for the stored holder.
        $holderIds = $custodyType === 'vehicle'
            ? $this->transportEnsureService->custodyHolderIds($holderId, (int) $entry->companyId)
            : [$holderId];

        return StockCustodyAssignment::query()
            ->whereIn('companyId', $this->custodyCompanyIds($entry, $productId, $stockId))
            ->where('custodyType', $custodyType)
            ->whereIn('custodyHolderId', $holderIds)
            ->where('stockId', $stockId)
            ->when($productId > 0, fn ($q) => $q->where('productId', $productId))
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereHas('stock')
            ->orderByDesc('assignedAt');
    }

    private function formatQty(float $value): string
    {
        return rtrim(rtrim(number_format($value, 4, '.', ''), '0'), '.');
    }

    private function findOpenEntityCustody(
        QuarantineEntry $entry,
        string $custodyType,
        int $holderId,
        int $stockId,
        int $productId,
        float $operationalQty
    ): StockCustodyAssignment {
        $open = $this->entityCustodyQuery($entry, $custodyType, $holderId, $stockId, $productId)
            ->lockForUpdate()
            ->get();

        $assignment = $open->first(
            fn (StockCustodyAssignment $row) => $row->balanceQty() + 0.0001 >= $operationalQty
        );

        $total = (float) $open->sum(fn (StockCustodyAssignment $row) => (float) $row->balanceQty());

        // Custody of one stock row is often split over several assignments.
        // The quantity is available when their combined open balance covers it
        // (the quarantine move later draws from the assignments one by one).
        if (!$assignment && $total + 0.0001 >= $operationalQty) {
            $assignment = $open->first(
                fn (StockCustodyAssignment $row) => $row->balanceQty() > 0.0001
            );
        }

        if (!$assignment) {
            $name  = \App\Models\Product::query()->whereKey($productId)->value('productName') ?: ('Product #' . $productId);

            throw ValidationException::withMessages([
                'stockId' => [
                    $open->isEmpty()
                        ? "{$name}: no open {$custodyType} custody found for stock row #{$stockId} (requested {$this->formatQty($operationalQty)}). Record the custody first, or check the holder and stock row."
                        : "{$name}: open {$custodyType} custody on stock row #{$stockId} is {$this->formatQty($total)}, but {$this->formatQty($operationalQty)} was requested.",
                ],
            ]);
        }

        return $assignment;
    }

    /**
     * Check the WHOLE entry before moving anything: lines on the same stock row are
     * added together, and every shortage is reported with the product name.
     */
    private function assertEntityCustodyCoversEntry(QuarantineEntry $entry, string $custodyType, int $holderId): void
    {
        $needs = [];
        foreach ($entry->items as $item) {
            $key = (int) $item->stockId . '|' . (int) $item->productId;
            $needs[$key] ??= ['item' => $item, 'qty' => 0.0];
            $needs[$key]['qty'] += (float) $item->quantity;
        }

        $problems = [];
        foreach ($needs as $need) {
            $item = $need['item'];
            $open = (float) $this->entityCustodyQuery(
                $entry, $custodyType, $holderId, (int) $item->stockId, (int) $item->productId
            )->lockForUpdate()->get()->sum(fn (StockCustodyAssignment $row) => (float) $row->balanceQty());

            if ($open + 0.0001 < $need['qty']) {
                $name  = $item->product?->productName ?? ('Product #' . $item->productId);
                $batch = $item->batchNo ?: 'no batch';
                $problems[] = "{$name} ({$batch}, stock row #{$item->stockId}): requested {$this->formatQty($need['qty'])} across this entry's lines, open {$custodyType} custody is {$this->formatQty($open)}.";
            }
        }

        if ($problems !== []) {
            throw ValidationException::withMessages(['stockId' => $problems]);
        }
    }

    private function quarantineItemBaseQuantity(QuarantineItem $item, float $operationalQty): float
    {
        if ($operationalQty <= 0) {
            return 0.0;
        }

        if ($item->uomId && $item->productId) {
            return (float) app(UnitConversionService::class)->operationalToBase(
                (int) $item->productId,
                (int) $item->uomId,
                $operationalQty,
                'issue'
            )['baseQuantity'];
        }

        if ((float) $item->quantity > 0 && $item->baseQuantity !== null) {
            return (float) $item->baseQuantity * ($operationalQty / (float) $item->quantity);
        }

        return $operationalQty;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function operationalToBaseForEntryData(QuarantineEntry $entry, array $data, float $operationalQty): float
    {
        if ($operationalQty <= 0) {
            return 0.0;
        }

        $productId = isset($data['productId']) ? (int) $data['productId'] : null;
        $uomId = app(UomResolverService::class)->resolveUomId(
            $data['uomId'] ?? null,
            $data['uom'] ?? null,
            $productId,
            (int) $entry->companyId
        );

        if ($productId && $uomId) {
            return (float) app(UnitConversionService::class)->operationalToBase(
                $productId,
                (int) $uomId,
                $operationalQty,
                'issue'
            )['baseQuantity'];
        }

        return $operationalQty;
    }

    private function isStockSource(?string $source): bool
    {
        return in_array($source, ['stock_good', 'stock_used'], true);
    }

    private function isEntitySource(?string $source): bool
    {
        return in_array($source, [
            'sector',
            'department',
            'employee',
            'vehicle',
            'project',
            'flock',
            'transport_vehicle',
        ], true);
    }

    private function custodyTypeForSource(?string $source): string
    {
        return match ($source) {
            'transport_vehicle', 'vehicle' => 'vehicle',
            'employee' => 'employee',
            'department' => 'department',
            'project' => 'project',
            'flock' => 'flock',
            'sector' => 'sector',
            default => 'vehicle',
        };
    }

    private function expectedStockConditionForSource(?string $source): ?string
    {
        if ($source === 'stock_used') {
            // The stock_used source no longer exists: used stock is always
            // custodied (stockPool = in_custody), so there is no used +
            // available row to quarantine. The holder must return the
            // custody assignment first, then quarantine it via the matching
            // entity source.
            throw ValidationException::withMessages([
                'source' => ['Used stock is always held in custody and cannot be quarantined from available stock. Return the custody assignment first, then quarantine it via the matching entity source.'],
            ]);
        }

        // Two-condition model: every non-entity source draws from
        // good + available stock rows only.
        return Stock::CONDITION_GOOD;
    }

    private function tryClose(QuarantineEntry $entry): void
    {
        $entry->refresh();

        // If all items have been actioned (no pending), close
        if ($entry->allItemsDecided() && $entry->status === 'decided') {
            $entry->close();
        }
    }

    /**
     * Entries created from an accepted damaged material return. Their stock is already
     * in the quarantine pool (see MaterialReturnService::accept()).
     */
    private function isPreQuarantined(QuarantineEntry $entry): bool
    {
        return $entry->sourceType === MaterialReturn::class;
    }

    private function resolvePreQuarantinedStock(QuarantineEntry $entry, array $data): Stock
    {
        $query = Stock::query()
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->lockForUpdate();

        $stock = !empty($data['stockId'])
            ? $query->whereKey($data['stockId'])->first()
            : $query->where('companyId', $entry->companyId)
                ->where('sectorId', $entry->sectorId)
                ->where('productId', $data['productId'])
                ->where('availableQty', '>', 0)
                ->orderByDesc('id')
                ->first();

        if (!$stock) {
            throw ValidationException::withMessages([
                'stockId' => ['No quarantine-pool stock row found for this material return line.'],
            ]);
        }

        if ((int) $stock->sectorId !== (int) $entry->sectorId) {
            throw ValidationException::withMessages([
                'stockId' => ['The quarantined stock row does not belong to the entry sector.'],
            ]);
        }

        return $stock;
    }

    /** A material-return draft holds real quarantined stock, so it can't be edited away. */
    private function ensureNotMaterialReturnDraft(QuarantineEntry $entry, string $action): void
    {
        if ($this->isPreQuarantined($entry) && $entry->status === 'draft') {
            throw ValidationException::withMessages([
                'status' => ["This draft was created from a damaged material return and already holds quarantined stock, so it cannot be {$action}. Submit it and decide each line instead."],
            ]);
        }
    }

    private function ensureDraft(QuarantineEntry $entry, string $message): void
    {
        if ($entry->status !== 'draft' && $entry->status !== 'pending_review') {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }

    private function ensureItemBelongs(QuarantineEntry $entry, QuarantineItem $item): void
    {
        if ((int) $item->quarantineEntryId !== (int) $entry->id) {
            throw ValidationException::withMessages([
                'item' => ['The item does not belong to this quarantine entry.'],
            ]);
        }
    }

    private function bindSlice(QuarantineItem $item, bool $first, float $opQty, float $baseQty, Stock $row): void
    {
        $attrs = [
            'stockId'        => $row->id,
            'batchNo'        => $row->batchNo,
            'lotNo'          => $row->lotNo,
            'stockCondition' => $row->stockCondition,
            'quantity'       => $opQty,
            'baseQuantity'   => $baseQty,
            'totalCost'      => $opQty * (float) $item->unitCost,
        ];

        if ($first) {
            $item->update($attrs);          // first slice reuses the original line
            return;
        }

        $copy = $item->replicate();         // later slices become sibling lines
        $copy->fill($attrs);
        $copy->save();
    }

    private function entityHolderId(QuarantineEntry $entry): int
{
    $holderId = (int) ($entry->sourceId ?? 0);

    // Sector-sourced entries are held by their own sector.
    if ($holderId <= 0 && $entry->source === 'sector') {
        $holderId = (int) $entry->sectorId;
    }

    return $holderId;
}

}
