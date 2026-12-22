<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use App\Models\ProductRequest;
use App\Models\ProductRequestItem;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockTransferService
{

    protected StockService $stockService;

public function __construct(StockService $stockService)
{
    $this->stockService = $stockService;
}

public function create(array $data): StockTransfer
    {
        return DB::transaction(function () use ($data) {

            $fromSector = $this->ensureApprovedTransferEndpointSector(
                (int) $data['fromSectorId'],
                'fromSectorId'
            );

            $this->ensureApprovedTransferEndpointSector(
                (int) $data['toSectorId'],
                'toSectorId'
            );

            if (!is_numeric($fromSector->companyId)) {
                throw ValidationException::withMessages([
                    'fromSectorId' => [
                        'The source sector does not have a company assignment.'
                    ],
                ]);
            }

            $data['companyId'] = (int) $fromSector->companyId;

            $company = Company::query()
                ->findOrFail($data['companyId']);

            $data['transferNo'] = $this->generateTransferNo($company);

            $data['status'] = 'draft';

            $transfer = StockTransfer::create($data);

            /*
            |--------------------------------------------------------------------------
            | AUTO LOAD ITEMS FROM PRODUCT REQUEST
            |--------------------------------------------------------------------------
            */
            if (!empty($data['requestId'])) {

                $productRequest = ProductRequest::query()
                    ->with('items')
                    ->findOrFail($data['requestId']);

                // 1. Validate Parent Request Status
                if (!in_array($productRequest->status, [
                    'approved',
                    'acknowledged',
                    'transfer',
                    'partially_fulfilled',
                    'partial_transfer',
                    'partial_purchase',
                ], true)) {
                    throw ValidationException::withMessages([
                        'requestId' => ['Only approved, acknowledged, transfer, or partially fulfilled requests can be transferred.'],
                    ]);
                }
            }

            // 2. Loop through the actual items sent from your frontend grid instead of raw DB items
            if (!empty($data['items']) && is_array($data['items'])) {
                foreach ($data['items'] as $itemData) {
                    
                    // Pull reference item from database to verify remaining quantities safely
                    $requestItem = null;
                    if (!empty($itemData['requestItemId'])) {
                        $requestItem = ProductRequestItem::find($itemData['requestItemId']);
                    }

                    if ($requestItem) {
                        // An item is ready to transfer if its own status says so...
                        $itemStatusIsTransferReady = in_array(
                            $requestItem->status,
                            ['approved', 'transfer', 'partial_purchase', 'partial_transfer'],
                            true
                        );

                        // ...or if the parent request is already in "transfer" status and this
                        // particular item is still "pending" but is meant to be fulfilled from stock.
                        // (Mirrors the same exception applied on the frontend in StockTransferForm.jsx)
                        $requestIsTransferButItemPending =
                            isset($productRequest)
                            && $productRequest->status === 'transfer'
                            && $requestItem->status === 'pending'
                            && $requestItem->fulfillmentSource === 'stock';

                        // Skip if item isn't ready
                        if (!$itemStatusIsTransferReady && !$requestIsTransferButItemPending) {
                            continue;
                        }

                        // NOTE: Transfer quantity is intentionally allowed to exceed the
                        // request's remaining/pending quantity (over-issue is permitted).
                        $finalQty = (float) ($itemData['requestedQty'] ?? 0);
                    } else {
                        $finalQty = (float) ($itemData['requestedQty'] ?? 0);
                    }

                    if ($finalQty <= 0) {
                        continue;
                    }

                    $this->assertQuarantineLineAllowed($itemData['quarantineItemId'] ?? null);

                    $normalized = app(UnitConversionService::class)->normalizeLineItem(
                        [
                            'productId' => $itemData['productId'],
                            'requestedQty' => $finalQty,
                            'uomId' => $itemData['uomId'] ?? $requestItem?->uomId ?? null,
                            'quarantineItemId' => $itemData['quarantineItemId'] ?? null,
                        ],
                        (int) $itemData['productId'],
                        (int) $transfer->companyId,
                        null,
                        'transfer'
                    );

                    $transfer->items()->create(array_merge($normalized, [
                        'requestItemId' => $requestItem ? $requestItem->id : null,
                        'transferFor' => $this->normalizeTransferFor($itemData['transferFor'] ?? null),
                        'status' => 'pending',
                    ]));
                }
            }

            $transfer->updateTotals();

            return $transfer->fresh(['items']);
        });
    }

    public function update(StockTransfer $transfer, array $data): StockTransfer
    {
        $this->ensureStatus(
            $transfer,
            self::EDITABLE_STATUSES,
            'Only draft, pending approval or approved transfers can be updated.'
        );

        $fromSectorId = (int) (
            $data['fromSectorId'] ?? $transfer->fromSectorId
        );

        $toSectorId = (int) (
            $data['toSectorId'] ?? $transfer->toSectorId
        );

        if ($fromSectorId === $toSectorId) {
            throw ValidationException::withMessages([
                'toSectorId' => [
                    'Source and destination sector cannot be the same.'
                ],
            ]);
        }

        $fromSector = $this->ensureApprovedTransferEndpointSector(
            $fromSectorId,
            'fromSectorId'
        );

        $this->ensureApprovedTransferEndpointSector(
            $toSectorId,
            'toSectorId'
        );

        if (!is_numeric($fromSector->companyId)) {
            throw ValidationException::withMessages([
                'fromSectorId' => [
                    'The source sector does not have a company assignment.'
                ],
            ]);
        }

        $companyId = (int) $fromSector->companyId;

        $this->ensureCompanyIntegrity($transfer, $companyId);

        $payload = array_merge($data, [
            'companyId' => $companyId,
            'fromSectorId' => $fromSectorId,
            'toSectorId' => $toSectorId,
        ]);

        $transfer->update($payload);

        return $transfer->fresh();
    }

    public function delete(StockTransfer $transfer): bool
    {
        if ($transfer->status !== 'draft') {
            throw new \Exception('Only draft transfers can be deleted.');
        }

        return $transfer->delete();
    }

        public function addItem(
            StockTransfer $transfer,
            array $data
        ): StockTransferItem
        {
            $this->ensureStatus(
                $transfer,
                self::EDITABLE_STATUSES,
                'Only draft, pending approval or approved transfers can be edited.'
            );

            Product::query()->findOrFail(
                (int) $data['productId']
            );

            $item = $transfer->items()->create(
                $this->prepareItemPayload($transfer, $data)
            );

            $transfer->updateTotals();

            // Approved transfers have already been counted against the request.
            if ($transfer->status === 'approved') {
                $this->adjustRequestIssuedQty($transfer, $item->requestItemId, (float) $item->requestedQty);
            }

            return $item->fresh();
        }

    public function updateItem(StockTransferItem $item, array $data): StockTransferItem
    {
        $transfer = $item->transfer;

        $this->ensureStatus($transfer, self::EDITABLE_STATUSES, 'Only draft, pending approval or approved transfers can be edited.');

        if (array_key_exists('productId', $data)) {
            Product::query()->findOrFail((int) $data['productId']);
        }

        $oldRequestItemId = $item->requestItemId;
        $oldQty = (float) $item->requestedQty;

        $item->update($this->prepareItemPayload($transfer, $data, $item));
        $transfer->updateTotals();

        $item = $item->fresh();

        if ($transfer->status === 'approved') {
            // Reverse the old contribution, then apply the new one (handles qty and request-item changes).
            $this->adjustRequestIssuedQty($transfer, $oldRequestItemId, -$oldQty);
            $this->adjustRequestIssuedQty($transfer, $item->requestItemId, (float) $item->requestedQty);
        }

        return $item;
    }

    public function removeItem(StockTransferItem $item): bool
    {
        $transfer = $item->transfer;

        $this->ensureStatus($transfer, self::EDITABLE_STATUSES, 'Only draft, pending approval or approved transfers can be edited.');

        $requestItemId = $item->requestItemId;
        $qty = (float) $item->requestedQty;

        $deleted = $item->delete();
        $transfer->updateTotals();

        if ($transfer->status === 'approved') {
            $this->ensureHasItems($transfer);
            $this->adjustRequestIssuedQty($transfer, $requestItemId, -$qty);
        }

        return $deleted;
    }

    public function submit(StockTransfer $transfer): StockTransfer
    {
        $this->ensureStatus($transfer, ['draft'], 'Only draft transfers can be submitted.');
        $this->ensureHasItems($transfer);
        // Serial-tracked products (hasSerialTracking) cannot be submitted without serial numbers.
        app(StockTransferSerialService::class)->assertItemsHaveSerials($transfer);
        $transfer->updateTotals();
        // Reservation starts here (pending_approval): make sure the qty is
        // really free after other pending/approved transfers' reservations.
        $this->assertStockReservable($transfer);
        $transfer->update(['status' => 'pending_approval']);

        return $transfer->fresh();
    }

        public function approve(
            StockTransfer $transfer,
            int $userId
        ): StockTransfer
        {
            $transfer->loadMissing('items');

            $this->ensureStatus(
                $transfer,
                ['pending_approval'],
                'Only pending approval transfers can be approved.'
            );

            /*
            |--------------------------------------------------------------------------
            | VALIDATE PRODUCT REQUEST
            |--------------------------------------------------------------------------
            */

            if ($transfer->requestId) {

                $productRequest = ProductRequest::query()
                    ->with('items')
                    ->findOrFail($transfer->requestId);

                if (!in_array($productRequest->status, [
                    'approved',
                    'acknowledged',
                    'transfer',
                    'partially_fulfilled',
                     'partial_transfer',
                    'partial_purchase',
                ], true)) {

                    throw ValidationException::withMessages([
                        'requestId' => [
                            'Only approved, acknowledged, transfer, or partially fulfilled requests can be transferred.'
                        ],
                    ]);
                }

                foreach ($transfer->items as $transferItem) {

                    $requestItem = ProductRequestItem::query()
                        ->find($transferItem->requestItemId);

                    if (!$requestItem) {

                        throw ValidationException::withMessages([
                            'requestItemId' => [
                                'Transfer item is not linked to request item.'
                            ],
                        ]);
                    }

                    // NOTE: Over-issue is intentionally allowed here. Approving/issuing
                    // a transfer quantity greater than the linked request item's
                    // pending quantity is permitted and no longer blocked.
                }
            }

            /*
            |--------------------------------------------------------------------------
            | APPROVE TRANSFER
            |--------------------------------------------------------------------------
            */

            $transfer->update([
                'status' => 'approved',
                'approvedBy' => $userId,
                'approvedAt' => now(),
            ]);

            /*
            |--------------------------------------------------------------------------
            | UPDATE PRODUCT REQUEST ITEM QTY
            |--------------------------------------------------------------------------
            */

            if ($transfer->requestId) {

                foreach ($transfer->items as $transferItem) {

                    $requestItem = ProductRequestItem::query()
                        ->find($transferItem->requestItemId);

                    if (!$requestItem) {
                        continue;
                    }

                    $requestItem->issuedQty =
                        (float) $requestItem->issuedQty +
                        (float) $transferItem->requestedQty;

                    // Clamp to 0 so an over-issued transfer doesn't leave a
                    // negative pending quantity on the request item.
                   $approvedBase = (float) ($requestItem->approvedQty ?? $requestItem->requestedQty ?? 0);
                    $requestItem->pendingQty = max(
                        0,
                        $approvedBase - (float) $requestItem->issuedQty
                    );

                    if ((float) $requestItem->pendingQty <= 0) {

                        $requestItem->status = 'issued';

                    } elseif ((float) $requestItem->issuedQty > 0) {

                        $requestItem->status = 'partially_issued';
                    }

                    $requestItem->save();
                }

                /*
                |--------------------------------------------------------------------------
                | UPDATE MAIN REQUEST STATUS
                |--------------------------------------------------------------------------
                */

                $productRequest->refresh();

                $allIssued = $productRequest->items()
                    ->where('pendingQty', '>', 0)
                    ->doesntExist();

                $someIssued = $productRequest->items()
                    ->where('issuedQty', '>', 0)
                    ->exists();

                $previousStatus = (string) $productRequest->status;

                $productRequest->update([
                    'status' => $allIssued
                        ? 'fulfilled'
                        : ($someIssued
                            ? 'partially_fulfilled'
                            : (in_array($previousStatus, ['transfer', 'acknowledged', 'approved'], true)
                                ? $previousStatus
                                : 'approved')),
                ]);
            }

            return $transfer->fresh(['items']);
        }


    public function reject(StockTransfer $transfer, string $reason): StockTransfer
    {
        $this->ensureStatus($transfer, ['pending_approval'], 'Only pending approval transfers can be rejected.');
        $transfer->update([
            'status' => 'draft',
            'remarks' => $transfer->remarks . "\nRejection Reason: " . $reason,
        ]);

        return $transfer->fresh();
    }

   public function dispatch(
    StockTransfer $transfer,
    int $userId,
    array $data
): StockTransfer {
    $this->ensureStatus(
        $transfer,
        ['approved'],
        'Only approved transfers can be dispatched.'
    );

    $this->ensureHasItems($transfer);

    /*
    |--------------------------------------------------------------------------
    | Complete transfer dispatch first
    |--------------------------------------------------------------------------
    */
    $dispatchedTransfer = DB::transaction(
        function () use ($transfer, $userId, $data) {

            /*
            |--------------------------------------------------------------------------
            | Deduct stock from source sector
            |--------------------------------------------------------------------------
            */
            $this->deductFromSource($transfer);
            // Serial records and physical stock are committed atomically.
            $transfer->load('items');
            app(StockTransferSerialService::class)->dispatch($transfer, $userId);


            /*
            |--------------------------------------------------------------------------
            | Mark transfer as in transit
            |--------------------------------------------------------------------------
            */
            $transfer->update(
                array_merge(
                    $data,
                    [
                        'status' => 'in_transit',
                        'dispatchedBy' => $userId,
                        'dispatchedAt' => now(),
                    ]
                )
            );


            /*
            |--------------------------------------------------------------------------
            | Return committed transfer
            |--------------------------------------------------------------------------
            */
            return $transfer->fresh([
                'items',
                'fromSector',
                'toSector',
            ]);
        }
    );


    /*
    |--------------------------------------------------------------------------
    | Post loading labour bill AFTER transaction commit
    |--------------------------------------------------------------------------
    |
    | If Accounts posting fails:
    | - source stock remains deducted
    | - transfer stays in_transit
    | - failure reason is returned in labourBillPosting
    |
    */
    $labourResult = app(
        \App\Services\LabourBillAutoPoster::class
    )->postNow(
        'Transfer',
        $dispatchedTransfer
    );


    /*
    |--------------------------------------------------------------------------
    | Add labour result to API response
    |--------------------------------------------------------------------------
    */
    $dispatchedTransfer->setAttribute(
        'labourBillPosting',
        $labourResult
    );


    return $dispatchedTransfer;
}
    /**
     * Record receipt at the destination sector. `itemsReceived` carries the
     * cumulative received (operational) quantity per line — partial receipts
     * may be posted across several calls while the transfer is in_transit or
     * partially_received.
     *
     * Destination stock always lands as `good + available`: anything that
     * left a sector through a transfer was good stock, and the two-condition
     * model reserves `used` for custodied stock only. Batch/lot/serial
     * identity is re-created per source leg via `sourceBreakdown`.
     *
     * Idempotent: the quantity credited to the destination is derived from
     * the sum of `transfer_in` ledger rows written under this item's receive
     * sourceKey prefix, so re-posting the same receivedQty is a no-op and
     * only the delta is restocked.
     */
    public function receive(StockTransfer $transfer, int $userId, array $itemsReceived): StockTransfer
    {
        $this->ensureStatus($transfer, ['in_transit', 'partially_received'], 'Only in-transit transfers can be received.');

        return DB::transaction(function () use ($transfer, $userId, $itemsReceived) {
            foreach ($itemsReceived as $receipt) {
                $item = $transfer->items()->where('id', $receipt['id'])->first();

                if (!$item) {
                    throw ValidationException::withMessages([
                        'itemsReceived' => ['The selected transfer item does not belong to this transfer.'],
                    ]);
                }

                $receivedQty = (float) $receipt['qty'];

                if ($receivedQty < 0 || $receivedQty > (float) $item->dispatchedQty) {
                    throw ValidationException::withMessages([
                        'itemsReceived' => ["Received quantity for item {$item->id} must be between 0 and the dispatched quantity."],
                    ]);
                }

                $item->update([
                    'receivedQty' => $receivedQty,
                    'status' => $receivedQty + 0.0001 >= (float) $item->dispatchedQty ? 'received' : 'short_received',
                ]);
                $this->handleVariance($item);
            }

            $transfer->load('items');
            $this->addToDestination($transfer, $userId);
            $transfer->load('items');
            app(StockTransferSerialService::class)->receive($transfer, $userId);
            // Reject receipt if serial master did not move with the physical stock.
            app(StockTransferSerialService::class)->assertReceivedSerials($transfer);

            $fullyReceived = !$transfer->items()->whereColumn('receivedQty', '<', 'dispatchedQty')->exists();
            $transfer->update([
                'status' => $fullyReceived ? 'received' : 'partially_received',
                'actualArrivalDate' => now(),
                'receivedBy' => $userId,
                'receivedAt' => now(),
            ]);

            // PCNS: the outbox row commits with the receipt.
            $eventKey = \App\Pcns\Events::key('stock_transfer.received');
            if (\App\Pcns\Outbox::enabled($eventKey)) {
                $record = \App\Pcns\Events::stockTransfer($transfer->id);
                if ($record) {
                    \App\Pcns\Outbox::emit($eventKey, $record);
                }
            }

            return $transfer->fresh('items');
        });
    }

    public function complete(StockTransfer $transfer): StockTransfer
    {
        $this->ensureStatus($transfer, ['received', 'partially_received'], 'Only received transfers can be completed.');
        $transfer->update(['status' => 'completed']);

        return $transfer->fresh();
    }

    // public function cancel(StockTransfer $transfer): StockTransfer
    // {
    //     $this->ensureStatus($transfer, ['draft', 'pending_approval', 'approved'], 'Transfers cannot be cancelled after dispatch because stock reversal is not implemented.');

    //     return DB::transaction(function () use ($transfer) {

    //         // Only an already-approved transfer has actually bumped issuedQty /
    //         // pendingQty on the linked request items (see approve()). Draft and
    //         // pending_approval transfers never touched the request, so there is
    //         // nothing to reverse for those.
    //         $wasApproved = $transfer->status === 'approved';

    //         $transfer->update(['status' => 'cancelled']);

    //         return $transfer->fresh();
    //     });
    // }


    public const CANCELLABLE_BEFORE_DISPATCH = ['draft', 'pending_approval', 'approved'];
public const CANCELLABLE_AFTER_DISPATCH  = ['in_transit'];

public function cancel(StockTransfer $transfer, ?int $userId = null): StockTransfer
{
    $allowed = array_merge(self::CANCELLABLE_BEFORE_DISPATCH, self::CANCELLABLE_AFTER_DISPATCH);
    $message = 'Only draft, pending approval, approved or in-transit transfers can be cancelled.';

    $this->ensureStatus($transfer, $allowed, $message);

    return DB::transaction(function () use ($transfer, $userId, $allowed, $message) {
        // Re-check under a row lock so a receive/cancel race can't both win.
        $locked = StockTransfer::query()->whereKey($transfer->id)->lockForUpdate()->firstOrFail();
        $this->ensureStatus($locked, $allowed, $message);

        // Only dispatched transfers have actually deducted stock.
        // draft / pending_approval / approved have nothing to return.
        if (in_array($locked->status, self::CANCELLABLE_AFTER_DISPATCH, true)) {
            $locked->load('items');
            $this->returnDispatchedStockToSource($locked, $userId);
            app(StockTransferSerialService::class)->cancelAfterDispatch($locked, $userId);
        }

        $locked->update(['status' => 'cancelled']);

        return $locked->fresh();
    });
}

/**
 * Reverse deductFromSource(): put every dispatched leg back into the source
 * sector with its original batch/lot/serial and unit cost.
 * Idempotent per leg via the ledger sourceKey.
 */
private function returnDispatchedStockToSource(StockTransfer $transfer, ?int $userId): void
{
    $transfer->loadMissing('items', 'fromSector');

    $sourceCompanyId = $transfer->fromSector?->companyId;
    if (!is_numeric($sourceCompanyId)) {
        throw ValidationException::withMessages([
            'fromSectorId' => ['The source sector company could not be resolved.'],
        ]);
    }

    foreach ($transfer->items as $item) {
        if ((float) $item->receivedQty > 0.0001) {
            throw ValidationException::withMessages([
                'status' => ['This transfer already has received quantities and cannot be cancelled.'],
            ]);
        }

        $dispatchedQty = (float) $item->dispatchedQty;
        if ($dispatchedQty <= 0) {
            continue;
        }

        $legs = $item->sourceBreakdown;
        if (!is_array($legs) || empty($legs)) {
            // Legacy transfers dispatched before sourceBreakdown existed.
            $legStock = $item->stockId ? Stock::withTrashed()->find($item->stockId) : null;
            $legs = [[
                'stockId'      => $item->stockId,
                'batchNo'      => $item->batchNo ?? $legStock?->batchNo,
                'lotNo'        => $item->lotNo ?? $legStock?->lotNo,
                'serialNo'     => $legStock?->serialNo,
                'baseQuantity' => $this->transferItemBaseQuantity($item, $dispatchedQty),
                'unitCost'     => (float) ($item->unitCost ?? $legStock?->unitCost ?? 0),
            ]];
        }

        $returnKey = sprintf('stock_transfer:%d:item:%d:cancel', $transfer->id, $item->id);

        foreach ($legs as $leg) {
            $qty = (float) ($leg['baseQuantity'] ?? 0);
            if ($qty <= 0.0001) {
                continue;
            }

            $legKey = $returnKey . ':leg:' . ($leg['stockId'] ?? 'x');
            if (\App\Models\StockLedger::query()->where('sourceKey', $legKey)->exists()) {
                continue; // already returned
            }

            $legStock = !empty($leg['stockId']) ? Stock::withTrashed()->find($leg['stockId']) : null;

            $this->stockService->addStock([
                'productId'        => $item->productId,
                'sectorId'         => $transfer->fromSectorId,
                'companyId'        => (int) $sourceCompanyId,
                'quantity'         => $qty,
                'baseQuantity'     => $qty,
                'unitCost'         => (float) ($leg['unitCost'] ?? $item->unitCost ?? 0),
                'batchNo'          => $leg['batchNo'] ?? $item->batchNo,
                'lotNo'            => $leg['lotNo'] ?? $item->lotNo,
                'serialNo'         => $leg['serialNo'] ?? $legStock?->serialNo,
                'expiryDate'       => $legStock?->expiryDate ?? $item->expiryDate,
                'stockCondition'   => Stock::CONDITION_GOOD,
                'stockPool'        => Stock::POOL_AVAILABLE,
                'status'           => 'available',
                'transactionType'  => 'transfer_return_in',   // see note 1 below
                'referenceNo'      => $transfer->transferNo,
                'sourceKey'        => $legKey,
                'documentType'     => StockTransfer::class,
                'documentId'       => $transfer->id,
                'transactionDate'  => now(),
                'createdBy'        => $userId,
                'lastMovementType' => 'stock_transfer_return_in',
                'remarks'          => 'Stock returned: in-transit transfer cancelled',
                'usage'            => 'transfer',
            ]);
        }
    }
}

 

//     public function deductFromSource(StockTransfer $transfer): void
// {
//     foreach ($transfer->items as $item) {
//         $quantity = (float) $item->requestedQty;

//         if ($quantity <= 0) {
//             continue;
//         }

//         $baseQty = $this->transferItemBaseQuantity($item, $quantity);

//         // Only live, issuable rows may be consumed: the available pool in
//         // `good` condition — `used` stock is always custodied (in_custody)
//         // and can never be transferred. In-custody, quarantine, warranty-hold
//         // and other non-live pools are never transferable either.
//         $eligibleQuery = Stock::query()
//             ->where('productId', $item->productId)
//             ->where('sectorId', $transfer->fromSectorId)
//             ->where('stockPool', Stock::POOL_AVAILABLE)
//             ->where('stockCondition', Stock::CONDITION_GOOD)
//             ->where(function ($q) {
//                 $q->where('status', '!=', 'quarantine')
//                   ->orWhereNull('status');
//             })
//             ->where('availableQty', '>', 0);

//         // Honor a pinned batch/lot/condition on the transfer line when present.
//         if (isset($item->batchNo) && $item->batchNo !== '') {
//             $eligibleQuery->where('batchNo', $item->batchNo);
//         } elseif (isset($item->batchNo)) {
//             $eligibleQuery->whereNull('batchNo');
//         }
//         if (isset($item->lotNo) && $item->lotNo !== '') {
//             $eligibleQuery->where('lotNo', $item->lotNo);
//         }
//         // A legacy `requestedStockCondition = used` pin can no longer be
//         // satisfied (used stock is never in the available pool); the eligible
//         // query above already restricts to good, so no extra filter is needed.

//         // FIFO: oldest acquired batch first, consistent row order after that.
//         $sourceRows = $eligibleQuery
//             ->orderByRaw('"acquiredAt" IS NULL, "acquiredAt" ASC')
//             ->orderBy('id')
//             ->lockForUpdate()
//             ->get();

//         $totalAvailable = (float) $sourceRows->sum('availableQty');
//         if ($totalAvailable + 0.0001 < $baseQty) {
//             throw ValidationException::withMessages([
//                 'stock' => ["Insufficient available stock for product {$item->productId} in the source sector (available: {$totalAvailable}, requested: {$baseQty})."],
//             ]);
//         }

//         // Generate a unique source key to prevent double-ledger entry on retries.
//         $sourceKey = sprintf('stock_transfer:%d:item:%d:deduct', $transfer->id, $item->id);

//         if (\App\Models\StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
//             continue;
//         }

//         $remaining = $baseQty;
//         $legs = [];
//         $weightedCost = 0.0;

//         foreach ($sourceRows as $sourceStock) {
//             if ($remaining <= 0.0001) {
//                 break;
//             }

//             $legQty = min($remaining, (float) $sourceStock->availableQty);
//             if ($legQty <= 0) {
//                 continue;
//             }

//             $legSourceKey = $sourceKey . ':' . $sourceStock->id;
//             if (\App\Models\StockLedger::query()->where('sourceKey', $legSourceKey)->exists()) {
//                 $remaining -= $legQty;
//                 $legs[] = [
//                     'stockId' => $sourceStock->id,
//                     'batchNo' => $sourceStock->batchNo,
//                     'lotNo' => $sourceStock->lotNo,
//                     'serialNo' => $serialTracked ? implode(', ', $legSerialNames) : $sourceStock->serialNo,
//                     'stockCondition' => $sourceStock->stockCondition,
//                     'baseQuantity' => $legQty,
//                     'unitCost' => (float) ($sourceStock->unitCost ?? 0),
//                 ];
//                 $weightedCost += $legQty * (float) ($sourceStock->unitCost ?? 0);
//                 continue;
//             }

//             $unitCost = (float) ($sourceStock->unitCost ?? 0);

//             $removePayload = [
//                 'stockId'          => $sourceStock->id,
//                 'quantity'         => $legQty,
//                 'referenceNo'      => $transfer->transferNo,
//                 'sourceKey'        => $legSourceKey,
//                 'transactionType'  => 'transfer_out',
//                 'documentType'     => StockTransfer::class,
//                 'documentId'       => $transfer->id,
//                 'transactionDate'  => $transfer->transferDate ?? now(),
//                 'createdBy'        => auth()->id(),
//                 'lastMovementType' => 'stock_transfer_out',
//                 'remarks'          => $transfer->remarks ?? 'Stock Transfer Outbound',
//                 'batchNo'          => $sourceStock->batchNo,
//                 'lotNo'            => $sourceStock->lotNo,
//                 'serialNo'         => $serialTracked ? implode(', ', $legSerialNames) : $sourceStock->serialNo,
//                 'usage'            => 'transfer',
//                 'unitCost'         => $unitCost,
//             ];

//             try {
//                 $this->stockService->removeStock($removePayload);
//             } catch (\Exception $exception) {
//                 // Handle edge-case race conditions (Unique constraints)
//                 if (str_contains(strtolower($exception->getMessage()), 'unique')) {
//                     $remaining -= $legQty;
//                     continue;
//                 }
//                 throw $exception;
//             }

//             $legs[] = [
//                 'stockId' => $sourceStock->id,
//                 'batchNo' => $sourceStock->batchNo,
//                 'lotNo' => $sourceStock->lotNo,
//                 'serialNo' => $serialTracked ? implode(', ', $legSerialNames) : $sourceStock->serialNo,
//                 'stockCondition' => $sourceStock->stockCondition,
//                 'baseQuantity' => $legQty,
//                 'unitCost' => $unitCost,
//             ];
//             $weightedCost += $legQty * $unitCost;
//             $remaining -= $legQty;
//         }

//         if (empty($legs)) {
//             throw ValidationException::withMessages([
//                 'stock' => ["No issuable stock rows found for product {$item->productId} in the source sector."],
//             ]);
//         }

//         $firstLeg = $legs[0];
//         $blendedCost = $baseQty > 0 ? $weightedCost / $baseQty : 0.0;

//         // Sync the transfer line item status and tracking info. stockId /
//         // batchNo reflect the first consumed leg; sourceBreakdown carries the
//         // full per-batch detail so receiving can restock identical identities.
//         $item->update([
//             'stockId'         => $firstLeg['stockId'],
//             'batchNo'         => $firstLeg['batchNo'],
//             'lotNo'           => $firstLeg['lotNo'],
//             'sourceBreakdown' => $legs,
//             'dispatchedQty'   => $quantity,
//             'unitCost'        => $blendedCost,
//             'totalCost'       => $quantity * $blendedCost,
//             'status'          => 'dispatched',
//         ]);
//     }
// }


public function deductFromSource(StockTransfer $transfer): void
    {
        foreach ($transfer->items as $item) {
            $quantity = (float) $item->requestedQty;

            if ($quantity <= 0) {
                continue;
            }

            $baseQty = $this->transferItemBaseQuantity($item, $quantity);

            // Lines created from a quarantine entry carry a quarantineItemId.
            // Their stock sits in the quarantine pool of the source sector,
            // so they must be drawn from those rows.
            $isQuarantineLine = !empty($item->quarantineItemId);

            $eligibleQuery = Stock::query()
                ->where('productId', $item->productId)
                ->where('sectorId', $transfer->fromSectorId)
                ->where('availableQty', '>', 0);

            if ($isQuarantineLine) {
                // Recheck-sourced line: the transfer runs from the recheck
                // sector to the origin sector, so it draws from the From
                // sector's normal available stock (not the quarantine pool).
                // `stockPool` is the authoritative bucket; the legacy
                // `status` column drifts, so it is never used here.
                $eligibleQuery->where('stockPool', Stock::POOL_AVAILABLE);
            } else {
                // Normal line: only live, issuable rows may be consumed: the
                // available pool in `good` condition — `used` stock is always
                // custodied (in_custody) and can never be transferred.
                // In-custody, quarantine, warranty-hold and other non-live
                // pools are never transferable either.
                $eligibleQuery
                    ->where('stockPool', Stock::POOL_AVAILABLE)
                    ->where('stockCondition', Stock::CONDITION_GOOD)
                    ->where(function ($q) {
                        $q->where('status', '!=', 'quarantine')
                          ->orWhereNull('status');
                    });
            }

            // Normal transfers are product-level requests, not single-batch
            // requests. Do not filter by the UI's sample stockId/batchNo/lotNo:
            // allocate the requested quantity across all eligible source rows
            // using FIFO below. Batch identity is preserved in sourceBreakdown.
            // A legacy `requestedStockCondition = used` pin can no longer be
            // satisfied (used stock is never in the available pool); the eligible
            // query above already restricts to good, so no extra filter is needed.

            // FIFO: oldest acquired batch first, consistent row order after that.
            $sourceRows = $eligibleQuery
                ->orderByRaw('"acquiredAt" IS NULL, "acquiredAt" ASC')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            // Stock reserved by OTHER pending/approved transfers is not free.
            // This transfer's own reservation is excluded (it is being consumed now).
            $reservedByOthers = $this->getReservedBaseQtyBySector(
                (int) $transfer->fromSectorId,
                [(int) $item->productId],
                (int) $transfer->id
            )[(int) $item->productId] ?? 0.0;

            $totalAvailable = max(0.0, (float) $sourceRows->sum('availableQty') - $reservedByOthers);
            if ($totalAvailable + 0.0001 < $baseQty) {
                $where = 'available stock in the source sector (after reservations by other pending transfers)';
                throw ValidationException::withMessages([
                    'stock' => ["Insufficient available stock for product {$item->productId} in {$where} (available: {$totalAvailable}, requested: {$baseQty})."],
                ]);
            }

            // Generate a unique source key to prevent double-ledger entry on retries.
            $sourceKey = sprintf('stock_transfer:%d:item:%d:deduct', $transfer->id, $item->id);

            if (\App\Models\StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
                continue;
            }

            $remaining = $baseQty;
            $legs = [];
            $weightedCost = 0.0;

            // Serial-tracked transfers must allocate the SPECIFIC selected units,
            // not the unrelated serialNo string stored on aggregate source stock.
            $serialTracked = (bool) Product::query()->whereKey($item->productId)->value('hasSerialTracking');
            $serialNamesByStock = [];
            $manualNames = [];
            $chosenNames = [];
            if ($serialTracked) {
                if (abs($baseQty - $quantity) > 0.0001 || abs($quantity - round($quantity)) > 0.0001) {
                    throw ValidationException::withMessages(['items' => [
                        'Serialized transfer quantities must be whole base units (use Pcs, not cartons).',
                    ]]);
                }
                $chosenNames = array_values(array_filter(array_map('trim', preg_split('/[,\r\n]+/', (string) ($item->serialNo ?? ''), -1, PREG_SPLIT_NO_EMPTY))));
                if ($chosenNames && count($chosenNames) !== (int) round($quantity)) {
                    throw ValidationException::withMessages(['items' => [
                        "Choose exactly {$quantity} serial(s) for product {$item->productId} before dispatch.",
                    ]]);
                }
                foreach ($chosenNames as $chosenName) {
                    $serialMaster = \App\Models\InventorySerial::query()
                        ->where('companyId', $transfer->companyId)
                        ->whereRaw('LOWER("serial_no") = LOWER(?)', [$chosenName])->first();
                    if (!$serialMaster || $isQuarantineLine || empty($serialMaster->stockId)) {
                        $manualNames[] = $chosenName;
                    } else {
                        $serialNamesByStock[(int) $serialMaster->stockId][] = $chosenName;
                    }
                }
                $availableStockIds = $sourceRows->pluck('id')->map(fn ($id) => (int) $id)->all();
                foreach ($serialNamesByStock as $stockId => $names) {
                    if (!in_array((int) $stockId, $availableStockIds, true)) {
                        throw ValidationException::withMessages(['items' => [
                            "The selected serial(s) are linked to stock #{$stockId}, which is not available for this transfer.",
                        ]]);
                    }
                }
            }

            foreach ($sourceRows as $sourceStock) {
                if ($remaining <= 0.0001) {
                    break;
                }

                $legSerialNames = [];
                if ($serialTracked && $chosenNames) {
                    $legSerialNames = $serialNamesByStock[(int) $sourceStock->id] ?? [];
                    $room = (float) $sourceStock->availableQty - count($legSerialNames);
                    if ($room < -0.0001) {
                        throw ValidationException::withMessages(['items' => [
                            "Selected serial quantity exceeds available stock #{$sourceStock->id}.",
                        ]]);
                    }
                    $takeManual = min(count($manualNames), max(0, (int) floor($room + 0.0001)));
                    if ($takeManual > 0) {
                        $legSerialNames = array_merge($legSerialNames, array_splice($manualNames, 0, $takeManual));
                    }
                    $legQty = (float) count($legSerialNames);
                } else {
                    $legQty = min($remaining, (float) $sourceStock->availableQty);
                }
                if ($legQty <= 0) {
                    continue;
                }

                $legSourceKey = $sourceKey . ':' . $sourceStock->id;
                if (\App\Models\StockLedger::query()->where('sourceKey', $legSourceKey)->exists()) {
                    $remaining -= $legQty;
                    $legs[] = [
                        'stockId' => $sourceStock->id,
                        'batchNo' => $sourceStock->batchNo,
                        'lotNo' => $sourceStock->lotNo,
                        'serialNo' => $serialTracked ? implode(', ', $legSerialNames) : $sourceStock->serialNo,
                        'stockCondition' => $sourceStock->stockCondition,
                        'baseQuantity' => $legQty,
                        'unitCost' => (float) ($sourceStock->unitCost ?? 0),
                    ];
                    $weightedCost += $legQty * (float) ($sourceStock->unitCost ?? 0);
                    continue;
                }

                $unitCost = (float) ($sourceStock->unitCost ?? 0);

                $removePayload = [
                    'stockId'          => $sourceStock->id,
                    'quantity'         => $legQty,
                    'referenceNo'      => $transfer->transferNo,
                    'sourceKey'        => $legSourceKey,
                    'transactionType'  => 'transfer_out',
                    'documentType'     => StockTransfer::class,
                    'documentId'       => $transfer->id,
                    'transactionDate'  => $transfer->transferDate ?? now(),
                    'createdBy'        => auth()->id(),
                    'lastMovementType' => 'stock_transfer_out',
                    'remarks'          => $transfer->remarks ?? 'Stock Transfer Outbound',
                    'batchNo'          => $sourceStock->batchNo,
                    'lotNo'            => $sourceStock->lotNo,
                    'serialNo'         => $serialTracked ? implode(', ', $legSerialNames) : $sourceStock->serialNo,
                    'usage'            => 'transfer',
                    'unitCost'         => $unitCost,
                ];

                try {
                    $this->stockService->removeStock($removePayload);
                } catch (\Exception $exception) {
                    // Handle edge-case race conditions (Unique constraints)
                    if (str_contains(strtolower($exception->getMessage()), 'unique')) {
                        $remaining -= $legQty;
                        continue;
                    }
                    throw $exception;
                }

                $legs[] = [
                    'stockId' => $sourceStock->id,
                    'batchNo' => $sourceStock->batchNo,
                    'lotNo' => $sourceStock->lotNo,
                    'serialNo' => $serialTracked ? implode(', ', $legSerialNames) : $sourceStock->serialNo,
                    'stockCondition' => $sourceStock->stockCondition,
                    'baseQuantity' => $legQty,
                    'unitCost' => $unitCost,
                ];
                $weightedCost += $legQty * $unitCost;
                $remaining -= $legQty;
            }

            if ($serialTracked && $chosenNames && $remaining > 0.0001) {
                throw ValidationException::withMessages(['items' => ['Selected serials could not be allocated to source stock.']]);
            }
            if (empty($legs)) {
                throw ValidationException::withMessages([
                    'stock' => ["No issuable stock rows found for product {$item->productId} in the source sector."],
                ]);
            }

            $firstLeg = $legs[0];
            $blendedCost = $baseQty > 0 ? $weightedCost / $baseQty : 0.0;

            // Sync the transfer line item status and tracking info. stockId /
            // batchNo reflect the first consumed leg; sourceBreakdown carries the
            // full per-batch detail so receiving can restock identical identities.
            $item->update([
                'stockId'         => $firstLeg['stockId'],
                'batchNo'         => $firstLeg['batchNo'],
                'lotNo'           => $firstLeg['lotNo'],
                'sourceBreakdown' => $legs,
                'dispatchedQty'   => $quantity,
                'unitCost'        => $blendedCost,
                'totalCost'       => $quantity * $blendedCost,
                'status'          => 'dispatched',
            ]);
        }
    }

    /**
     * Restock received quantities into the destination sector. Each item's
     * `sourceBreakdown` legs (written at dispatch) carry the per-batch
     * identity and unit cost, so the destination re-creates the same
     * batch/lot/serial rows — always `good + available`.
     *
     * Only the not-yet-credited delta is restocked: the credited base
     * quantity is tracked via `transfer_in` ledger rows keyed
     * `stock_transfer:{transfer}:item:{item}:receive[:leg:{stockId}]`, which
     * makes repeated / incremental receive calls safe.
     */
    public function addToDestination(StockTransfer $transfer, int $userId): void
    {
        $destinationCompanyId = $this->resolveDestinationCompanyId($transfer);

        foreach ($transfer->items as $item) {
            $receivedQty = (float) $item->receivedQty;

            if ($receivedQty <= 0) {
                continue;
            }

            $receivedBaseQty = $this->transferItemBaseQuantity($item, $receivedQty);
            if ($receivedBaseQty <= 0) {
                continue;
            }

            $receiveKey = sprintf('stock_transfer:%d:item:%d:receive', $transfer->id, $item->id);
            $creditedBaseQty = (float) \App\Models\StockLedger::query()
                ->where('sourceKey', 'like', $receiveKey . '%')
                ->sum('inQty');

            $delta = $receivedBaseQty - $creditedBaseQty;
            if ($delta <= 0.0001) {
                continue;
            }

            $legs = $item->sourceBreakdown;
            if (!is_array($legs) || empty($legs)) {
                // Legacy transfers dispatched before sourceBreakdown existed:
                // fall back to a single leg with the line's pinned identity.
                $sourceStock = $item->stockId ? Stock::query()->find($item->stockId) : null;
                $legs = [[
                    'stockId' => $item->stockId,
                    'batchNo' => $item->batchNo ?? $sourceStock?->batchNo,
                    'lotNo' => $item->lotNo ?? $sourceStock?->lotNo,
                    'serialNo' => $sourceStock?->serialNo,
                    'baseQuantity' => $this->transferItemBaseQuantity($item, (float) ($item->dispatchedQty ?? $receivedQty)),
                    'unitCost' => (float) ($item->unitCost ?? $sourceStock?->unitCost ?? 0),
                ]];
            }

            $remaining = $delta;
            $lastLeg = null;

            foreach ($legs as $leg) {
                if ($remaining <= 0.0001) {
                    break;
                }

                $legKey = $receiveKey . ':leg:' . ($leg['stockId'] ?? 'x');
                $legCredited = (float) \App\Models\StockLedger::query()
                    ->where('sourceKey', 'like', $legKey . '%')
                    ->sum('inQty');
                $legCreditable = max(0.0, (float) ($leg['baseQuantity'] ?? 0) - $legCredited);

                if ($legCreditable <= 0.0001) {
                    continue;
                }

                $credit = min($remaining, $legCreditable);
                $this->postReceiveLeg($transfer, $item, $leg, $legKey, $credit, $destinationCompanyId, $userId);
                $remaining -= $credit;
                $lastLeg = $leg;
            }

            // Should not happen while receivedQty <= dispatchedQty, but if a
            // rounding edge leaves a remainder, credit it against the last leg
            // rather than silently dropping stock.
            if ($remaining > 0.0001 && $lastLeg !== null) {
                $legKey = $receiveKey . ':leg:' . ($lastLeg['stockId'] ?? 'x') . ':remainder:' . count($legs);
                $this->postReceiveLeg($transfer, $item, $lastLeg, $legKey, $remaining, $destinationCompanyId, $userId);
            }
        }
    }

    /**
     * Post one destination restock leg (idempotent via $legKey's ledger sum).
     */
    private function postReceiveLeg(
        StockTransfer $transfer,
        StockTransferItem $item,
        array $leg,
        string $legKey,
        float $creditBaseQty,
        int $destinationCompanyId,
        int $userId
    ): void {
        $sourceStock = !empty($leg['stockId']) ? Stock::withTrashed()->find($leg['stockId']) : null;

        // A leg may be credited across multiple receive calls; append a
        // sequence suffix so each posting gets a unique ledger sourceKey.
        $writeQty = $creditBaseQty;
        $seq = 0;
        while (\App\Models\StockLedger::query()
            ->where('sourceKey', $legKey . ($seq === 0 ? '' : ':' . $seq))
            ->exists()) {
            $seq++;
        }
        $writeKey = $legKey . ($seq === 0 ? '' : ':' . $seq);

        $this->stockService->addStock([
            'productId'        => $item->productId,
            'sectorId'         => $transfer->toSectorId,
            'companyId'        => $destinationCompanyId,
            'quantity'         => $writeQty,
            'baseQuantity'     => $writeQty,
            'unitCost'         => (float) ($leg['unitCost'] ?? $item->unitCost ?? 0),
            'batchNo'          => $leg['batchNo'] ?? $item->batchNo,
            'lotNo'            => $leg['lotNo'] ?? $item->lotNo,
            'serialNo'         => $this->serialsForReceiveLeg($leg, $legKey, $creditBaseQty),
            'expiryDate'       => $sourceStock?->expiryDate ?? $item->expiryDate,
            'stockCondition'   => Stock::CONDITION_GOOD,
            'stockPool'        => Stock::POOL_AVAILABLE,
            'status'           => 'available',
            'transactionType'  => 'transfer_in',
            'referenceNo'      => $transfer->transferNo,
            'sourceKey'        => $writeKey,
            'documentType'     => StockTransfer::class,
            'documentId'       => $transfer->id,
            'transactionDate'  => now(),
            'createdBy'        => $userId,
            'lastMovementType' => 'stock_transfer_in',
            'remarks'          => $transfer->remarks ?? 'Stock Transfer Inbound',
            'usage'            => 'transfer',
        ]);
    }

    /** Only the serials in this partial receipt, never the entire source stock's CSV. */
    private function serialsForReceiveLeg(array $leg, string $legKey, float $qty): ?string
    {
        $names = array_values(array_filter(array_map('trim',
            explode(',', (string) ($leg['serialNo'] ?? '')))));
        if (!$names) return null;
        $alreadyCredited = (int) round((float) \App\Models\StockLedger::query()
            ->where('sourceKey', 'like', $legKey . '%')->sum('inQty'));
        return implode(', ', array_slice($names, $alreadyCredited, (int) round($qty)));
    }

    public function handleVariance(StockTransferItem $item): void
    {
        $item->varianceQty = (float) $item->dispatchedQty - (float) $item->receivedQty;
        $item->save();
    }

    private function resolveDestinationCompanyId(StockTransfer $transfer): int
    {
        $transfer->loadMissing('toSector');
        $destinationCompanyId = $transfer->toSector?->companyId;

        if (!is_numeric($destinationCompanyId)) {
            throw ValidationException::withMessages([
                'toSectorId' => ['The destination sector company could not be resolved.'],
            ]);
        }

        return (int) $destinationCompanyId;
    }

    public function getPendingTransfers(?int $sectorId = null, ?int $companyId = null, ?array $touchingSectorIds = null): Collection
    {
        $query = StockTransfer::query()
            ->with(['fromSector', 'toSector'])
            ->when($sectorId !== null, fn ($query) => $query->where('toSectorId', $sectorId))
            ->whereIn('status', ['approved', 'in_transit'])
            ->latest();

        $this->applyTouchingSectorIds($query, $touchingSectorIds);
        $this->applyAccessibleCompanyScope($query, $companyId);

        return $query->get();
    }

    public function getInTransit(?int $sectorId = null, ?int $companyId = null, ?array $touchingSectorIds = null): Collection
    {
        $query = StockTransfer::query()
            ->with(['fromSector', 'toSector'])
            ->when($sectorId !== null, fn ($query) => $query->where('fromSectorId', $sectorId))
            ->where('status', 'in_transit')
            ->latest();

        $this->applyTouchingSectorIds($query, $touchingSectorIds);
        $this->applyAccessibleCompanyScope($query, $companyId);

        return $query->get();
    }

    public function getTransferHistory(array $filters, ?int $companyId = null): Collection
    {
        $query = StockTransfer::query()->with(['items.product', 'fromSector', 'toSector']);
        $this->applyAccessibleCompanyScope($query, $companyId);

        if (array_key_exists('touchingSectorIds', $filters) && is_array($filters['touchingSectorIds'])) {
            $this->applyTouchingSectorIds($query, $filters['touchingSectorIds']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['transferType'])) {
            $query->where('transferType', $filters['transferType']);
        }

        if (!empty($filters['fromSectorId'])) {
            $query->where('fromSectorId', $filters['fromSectorId']);
        }

        if (!empty($filters['toSectorId'])) {
            $query->where('toSectorId', $filters['toSectorId']);
        }

        if (!empty($filters['sectorId'])) {
            $sectorId = (int) $filters['sectorId'];
            $query->where(function ($sectorQuery) use ($sectorId) {
                $sectorQuery->where('fromSectorId', $sectorId)
                    ->orWhere('toSectorId', $sectorId);
            });
        }

        if (!empty($filters['startDate'])) {
            $query->whereDate('transferDate', '>=', $filters['startDate']);
        }

        if (!empty($filters['endDate'])) {
            $query->whereDate('transferDate', '<=', $filters['endDate']);
        }

        return $query->latest()->get();
    }

    public function generateTransferNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "ST-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = StockTransfer::withTrashed()
                ->where('transferNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->transferNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
        });
    }

    public const EDITABLE_STATUSES = ['draft', 'pending_approval', 'approved'];

    /**
     * approve() adds each transfer item's requestedQty to the linked request
     * item's issuedQty. When an approved transfer is edited, apply the same
     * change (delta) so the product request stays consistent.
     */
    private function adjustRequestIssuedQty(StockTransfer $transfer, $requestItemId, float $delta): void
    {
        if (!$transfer->requestId || !$requestItemId || abs($delta) < 0.0000001) {
            return;
        }

        $requestItem = ProductRequestItem::query()->find($requestItemId);

        if (!$requestItem) {
            return;
        }

        $requestItem->issuedQty = max(0, (float) $requestItem->issuedQty + $delta);
       $approvedBase = (float) ($requestItem->approvedQty ?? $requestItem->requestedQty ?? 0);
        $requestItem->pendingQty = max(0, $approvedBase - (float) $requestItem->issuedQty);

        if ((float) $requestItem->pendingQty <= 0) {
            $requestItem->status = 'issued';
        } elseif ((float) $requestItem->issuedQty > 0) {
            $requestItem->status = 'partially_issued';
        } else {
            $requestItem->status = 'approved';
        }

        $requestItem->save();

        $productRequest = ProductRequest::query()->find($transfer->requestId);

        if (!$productRequest) {
            return;
        }

        $allIssued = $productRequest->items()->where('pendingQty', '>', 0)->doesntExist();
        $someIssued = $productRequest->items()->where('issuedQty', '>', 0)->exists();

        $productRequest->update([
            'status' => $allIssued
                ? 'fulfilled'
                : ($someIssued ? 'partially_fulfilled' : 'approved'),
        ]);
    }

    /**
     * Statuses that hold (reserve) stock in the source sector. Nothing is
     * moved physically: the reservation is derived from the transfer lines,
     * so cancelling / rejecting / deleting / dispatching a transfer releases
     * it automatically (dispatch then deducts the real stock).
     */
    public const RESERVING_STATUSES = ['pending_approval', 'approved'];

    /**
     * Base-unit qty reserved per product in a source sector by pending transfers.
     *
     * @param  int[]|null $productIds  null = every product
     * @return array<int,float>        [productId => reservedBaseQty]
     */
    public function getReservedBaseQtyBySector(int $sectorId, ?array $productIds = null, ?int $excludeTransferId = null): array
    {
        return array_map(
            fn ($row) => $row['qty'],
            $this->getReservedDetailsBySector($sectorId, $productIds, $excludeTransferId)
        );
    }

    /**
     * Same as above, plus the transfers holding the reservation (the "why").
     *
     * @return array<int,array{qty:float,transfers:array<int,array>}>
     */
    public function getReservedDetailsBySector(int $sectorId, ?array $productIds = null, ?int $excludeTransferId = null): array
    {
        $items = StockTransferItem::query()
            ->with(['transfer:id,transferNo,status,toSectorId,transferDate', 'transfer.toSector:id,name'])
            ->whereHas('transfer', function ($q) use ($sectorId, $excludeTransferId) {
                $q->where('fromSectorId', $sectorId)
                  ->whereIn('status', self::RESERVING_STATUSES)
                  ->when($excludeTransferId, fn ($qq) => $qq->where('id', '!=', $excludeTransferId));
            })
            ->when(!empty($productIds), fn ($q) => $q->whereIn('productId', $productIds))
            ->get();

        $reserved = [];
        foreach ($items as $item) {
            $qty = (float) $item->requestedQty;
            if ($qty <= 0) {
                continue;
            }
            $base = $this->transferItemBaseQuantity($item, $qty);
            $pid = (int) $item->productId;

            $reserved[$pid]['qty'] = ($reserved[$pid]['qty'] ?? 0.0) + $base;
            $reserved[$pid]['transfers'][] = [
                'transferId'   => $item->transfer?->id,
                'transferNo'   => $item->transfer?->transferNo,
                'status'       => $item->transfer?->status,
                'toSectorName' => $item->transfer?->toSector?->name,
                'transferDate' => substr((string) $item->transfer?->transferDate, 0, 10),
                'qty'          => $base,
            ];
        }

        return $reserved;
    }

    /** Called on submit: free stock (available - reserved by others) must cover this transfer. */
    private function assertStockReservable(StockTransfer $transfer): void
    {
        $transfer->loadMissing('items');

        $needByProduct = [];
        foreach ($transfer->items as $item) {
            $qty = (float) $item->requestedQty;
            if ($qty <= 0) {
                continue;
            }
            $pid = (int) $item->productId;
            $needByProduct[$pid] = ($needByProduct[$pid] ?? 0.0) + $this->transferItemBaseQuantity($item, $qty);
        }

        if (!$needByProduct) {
            return;
        }

        $reserved = $this->getReservedBaseQtyBySector(
            (int) $transfer->fromSectorId,
            array_keys($needByProduct),
            (int) $transfer->id
        );

        foreach ($needByProduct as $pid => $need) {
            $physical = (float) Stock::query()
                ->where('productId', $pid)
                ->where('sectorId', $transfer->fromSectorId)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 0)
                ->sum('availableQty');

            $free = max(0.0, $physical - ($reserved[$pid] ?? 0.0));

            if ($free + 0.0001 < $need) {
                throw ValidationException::withMessages([
                    'stock' => ["Insufficient free stock for product {$pid} in the source sector (available: {$physical}, reserved by other pending transfers: " . ($reserved[$pid] ?? 0) . ", requested: {$need})."],
                ]);
            }
        }
    }

    private function ensureStatus(StockTransfer $transfer, array $allowedStatuses, string $message): void
    {
        if (!in_array($transfer->status, $allowedStatuses, true)) {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }

    private function ensureHasItems(StockTransfer $transfer): void
    {
        if (!$transfer->items()->exists()) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one transfer item before continuing.'],
            ]);
        }
    }

    private function ensureCompanyIntegrity(StockTransfer $transfer, int $companyId): void
    {
        if ((int) $transfer->companyId !== $companyId) {
            throw ValidationException::withMessages([
                'companyId' => ['The source company on a transfer cannot be changed after creation.'],
            ]);
        }
    }

    private function applyTouchingSectorIds($query, ?array $touchingSectorIds): void
    {
        if ($touchingSectorIds === null) {
            return;
        }

        if (count($touchingSectorIds) === 0) {
            $query->whereRaw('1 = 0');
            return;
        }

        $query->where(function ($inner) use ($touchingSectorIds) {
            $inner->whereIn('fromSectorId', $touchingSectorIds)
                ->orWhereIn('toSectorId', $touchingSectorIds);
        });
    }

    private function applyAccessibleCompanyScope(Builder $query, ?int $companyId): void
    {
        if ($companyId === null) {
            return;
        }

        $query->where(function (Builder $scopeQuery) use ($companyId) {
            $scopeQuery
                ->where('companyId', $companyId)
                ->orWhereHas('fromSector', fn (Builder $sectorQuery) => $sectorQuery->where('companyId', $companyId))
                ->orWhereHas('toSector', fn (Builder $sectorQuery) => $sectorQuery->where('companyId', $companyId));
        });
    }

    /**
     * Sector-first: endpoints must be approved sectors; company match is not required on sectors.products rows.
     */
    private function ensureApprovedTransferEndpointSector(int $sectorId, string $field): Sector
    {
        $sector = Sector::query()->findOrFail($sectorId);

        if (($sector->status ?? '') !== 'approved') {
            throw ValidationException::withMessages([
                $field => ['The selected sector must be approved for transfers.'],
            ]);
        }

        return $sector;
    }

    private function computeProductRequestItemPendingQty(ProductRequestItem $item): float
    {
        $approved = (float) ($item->approvedQty ?? $item->requestedQty ?? 0);
        $issued = (float) ($item->issuedQty ?? 0);

        return max(0, $approved - $issued);
    }

    /**
     * A Recheck-sourced line may only go out if the recheck item is flagged
     * Transferable = Yes and is not already on another live transfer.
     */
    private function assertQuarantineLineAllowed(?int $quarantineItemId, ?int $excludingTransferId = null): void
    {
        if (empty($quarantineItemId)) {
            return;
        }

        $qItem = \App\Models\QuarantineItem::query()->with('product:id,productName')->find($quarantineItemId);

        if (!$qItem) {
            return;
        }

        $name = $qItem->product?->productName ?? "item #{$qItem->id}";

        if (strtolower(trim((string) $qItem->isTransferAble)) !== 'yes') {
            throw ValidationException::withMessages([
                'items' => ["{$name} is marked not transferable on the recheck entry."],
            ]);
        }

        $existing = StockTransferItem::query()
            ->where('quarantineItemId', $quarantineItemId)
            ->whereHas('transfer', function ($q) use ($excludingTransferId) {
                $q->where('status', '!=', 'cancelled')
                  ->when($excludingTransferId, fn ($qq) => $qq->where('id', '!=', $excludingTransferId));
            })
            ->with('transfer:id,transferNo')
            ->first();

        if ($existing) {
            throw ValidationException::withMessages([
                'items' => ["{$name} is already on transfer " . ($existing->transfer?->transferNo ?? '') . '.'],
            ]);
        }
    }

  private function prepareItemPayload(StockTransfer $transfer, array $data, ?StockTransferItem $existingItem = null): array
{
    $this->assertQuarantineLineAllowed(
        isset($data['quarantineItemId']) ? (int) $data['quarantineItemId'] : $existingItem?->quarantineItemId,
        (int) $transfer->id
    );

    $productId = (int) ($data['productId'] ?? $existingItem?->productId);
    $requestedQty = (float) ($data['requestedQty'] ?? $existingItem?->requestedQty ?? 0);
    $requestItemId = !empty($data['requestItemId'])
    ? (int) $data['requestItemId']
    : $existingItem?->requestItemId;

    if (!$requestItemId && $transfer->requestId) {
        $requestItemId = ProductRequestItem::query()
            ->where('requestId', $transfer->requestId)
            ->where('productId', $productId)
            ->value('id');
    }
    $sourceStock = $this->findSourceStock(
    $transfer,
    $productId,
    !empty($data['quarantineItemId'] ?? $existingItem?->quarantineItemId)
);
    $unitCost = array_key_exists('unitCost', $data)
        ? (float) $data['unitCost']
        : (float) ($sourceStock?->unitCost ?? $existingItem?->unitCost ?? 0);

    $payload = array_merge($data, [
        'productId' => $productId,
        'requestedQty' => $requestedQty,
        'quarantineItemId' => $data['quarantineItemId'] ?? $existingItem?->quarantineItemId,
        'uomId' => $data['uomId'] ?? $existingItem?->uomId,
        // Optional source pinning: dispatch consumes only rows matching
        // these when present. batchNo '' / null means "the no-batch row".
        'batchNo' => array_key_exists('batchNo', $data)
            ? ($data['batchNo'] === '' ? null : $data['batchNo'])
            : $existingItem?->batchNo,
        'lotNo' => array_key_exists('lotNo', $data)
            ? ($data['lotNo'] === '' ? null : $data['lotNo'])
            : $existingItem?->lotNo,
        // Transfers only draw from `good` available stock — `used` is always
        // custodied and is not a valid transfer source condition.
        'requestedStockCondition' => ($data['requestedStockCondition'] ?? null) === Stock::CONDITION_GOOD
            ? Stock::CONDITION_GOOD
            : ($existingItem?->requestedStockCondition === Stock::CONDITION_GOOD
                ? Stock::CONDITION_GOOD
                : null),
    ]);

    $normalized = app(UnitConversionService::class)->normalizeLineItem(
        $payload,
        $productId,
        (int) $transfer->companyId,
        null,
        'transfer'
    );

    if (!$normalized['uomId']) {
        $normalized['uomId'] = app(UomResolverService::class)->resolveUomId(
            null,
            $data['uom'] ?? null,
            $productId,
            (int) $transfer->companyId
        ) ?? $sourceStock?->uomId ?? $existingItem?->uomId;
    }

    $normalized['requestItemId'] = $requestItemId;
    $normalized['unitCost'] = $unitCost;
    $normalized['totalCost'] = $requestedQty * $unitCost;

    // Free-text, not DB/enum restricted. Keep the existing value on partial updates.
    $normalized['transferFor'] = array_key_exists('transferFor', $data)
        ? $this->normalizeTransferFor($data['transferFor'])
        : $existingItem?->transferFor;

    return $normalized;
}

    private function normalizeTransferFor(mixed $value): ?string
    {
        $value = is_string($value) ? trim($value) : null;

        return $value === '' ? null : $value;
    }

    private function transferItemBaseQuantity(StockTransferItem $item, float $operationalQty): float
    {
        if ($operationalQty <= 0) {
            return 0.0;
        }

        if ($item->uomId) {
            return (float) app(UnitConversionService::class)->operationalToBase(
                (int) $item->productId,
                (int) $item->uomId,
                $operationalQty,
                'transfer'
            )['baseQuantity'];
        }

        return (float) ($item->baseQuantity ?? $operationalQty);
    }
   private function findSourceStock(StockTransfer $transfer, int $productId, bool $quarantine = false): ?Stock
    {
        $q = Stock::query()
            ->where('sectorId', $transfer->fromSectorId)
            ->where('productId', $productId);

        if ($quarantine) {
            // Recheck line: draw from the From sector's available stock.
            $q->where('stockPool', Stock::POOL_AVAILABLE);
        } else {
            $q->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('stockCondition', Stock::CONDITION_GOOD);
        }

        return $q->orderByDesc('availableQty')->first();
    }

    private function ensureDestinationAllowed(array $data, ?array $permittedSectorIds): void
{
    // Request-linked transfers can go to any sector.
    if (!empty($data['requestId']) || $permittedSectorIds === null) {
        return;
    }

    if (!in_array((int) $data['toSectorId'], array_map('intval', $permittedSectorIds), true)) {
        throw ValidationException::withMessages([
            'toSectorId' => ['Direct and recheck transfers can only be sent to your assigned sectors.'],
        ]);
    }
}


/**
 * Latest earlier transfer per product that went to the given sector.
 * Cancelled transfers are ignored; drafts are counted so a duplicate draft also warns.
 */
public function getPreviousTransfersToSector(
    int $fromSectorId,
    int $toSectorId,
    array $productIds,
    ?int $companyId = null,
    ?int $excludeTransferId = null
): array {
    $productIds = array_values(array_unique(array_map('intval', $productIds)));

    if (empty($productIds)) {
        return [];
    }

    $query = StockTransfer::query()
        ->where('fromSectorId', $fromSectorId)   // NEW: same source sector only
        ->where('toSectorId', $toSectorId)
        ->where('status', '!=', 'cancelled')
        ->whereHas('items', fn ($q) => $q->whereIn('productId', $productIds))
        ->with([
            'fromSector:id,name',
            'items' => fn ($q) => $q->whereIn('productId', $productIds)->with('unit'),
        ])
        ->orderByDesc('transferDate')
        ->orderByDesc('id');

    if ($excludeTransferId) {
        $query->where('id', '!=', $excludeTransferId);
    }

    $this->applyAccessibleCompanyScope($query, $companyId);

    $result = [];

    foreach ($query->get() as $transfer) {
        foreach ($transfer->items as $item) {
            $pid = (int) $item->productId;

            if (isset($result[$pid])) {
                $result[$pid]['timesTransferred']++;
                continue; // already holding the most recent one
            }

            $result[$pid] = [
                'productId'        => $pid,
                'transferId'       => $transfer->id,
                'transferNo'       => $transfer->transferNo,
                'transferDate'     => substr((string) $transfer->transferDate, 0, 10),
                'fromSectorName'   => $transfer->fromSector?->name,
                'status'           => $transfer->status,
                'qty'              => (float) $item->requestedQty,
                'uom'              => $item->unit?->name ?? $item->unit?->shortName ?? null,
                'timesTransferred' => 1,
            ];
        }
    }

    return array_values($result);
}

}