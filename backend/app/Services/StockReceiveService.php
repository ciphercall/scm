<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Stock;
use App\Models\StockReceive;
use App\Models\StockReceiveDetails;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use App\Models\StockLedger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockReceiveService
{

public function __construct(
        protected StockService $stockService
    ) {}

public function create(array $data, bool $acknowledgeExcess = false): StockReceive
{
    return DB::transaction(function () use ($data, $acknowledgeExcess) {

        $transfer = StockTransfer::findOrFail((int) $data['transferId']);

        if (!in_array($transfer->status, StockTransfer::RECEIVABLE_STATUSES, true)) {
            
        $openReceiveExists = StockReceive::where('transferId', $transfer->id)
                ->whereIn('status', ['draft', 'pending'])
                ->exists();

            if ($openReceiveExists) {
                throw ValidationException::withMessages([
                    'transferId' => ['A receive is already in progress for this transfer.'],
                ]);
            }

            throw ValidationException::withMessages([
                'transferId' => [
                    'The selected transfer cannot be received because of its current status.'
                ],
            ]);
        }

        $details = $data['details'] ?? [];

        unset($data['details']);

        $data['transferFrom'] = $transfer->fromSectorId;
        $data['status'] = 'draft';

        // invoiceNo doubles as our unique receive code since there is no
        // separate receiveNo/receiveCode column — only generate one when
        // the caller didn't already supply an invoice number.
        if (empty($data['invoiceNo'])) {
            $data['invoiceNo'] = $this->generateInvoiceNo();
        }

        $receive = StockReceive::create($data);

        foreach ($details as $detail) {

            // A transfer can dispatch the same product across more than one
            // stock_transfer_items row (separate batches/stockIds). When
            // the client tells us exactly which dispatch line this detail
            // belongs to (transferItemId), resolve that specific row.
            // Otherwise fall back to the old productId-only lookup so
            // single-batch lines and any pre-existing callers keep working.
            $transferItem = isset($detail['transferItemId'])
                ? DB::table('stock_transfer_items')
                    ->where('id', $detail['transferItemId'])
                    ->where('transferId', $receive->transferId) // guard against cross-transfer ids
                    ->first()
                : DB::table('stock_transfer_items')
                    ->where('transferId', $receive->transferId)
                    ->where('productId', $detail['productId'])
                    ->first();

            if (!$transferItem) {
                throw ValidationException::withMessages([
                    'productId' => [
                        'Transfer item not found.'
                    ]
                ]);
            }

            $transferQty = (float) $transferItem->dispatchedQty;

            $receiveQty = (float) ($detail['receiveQty'] ?? 0);

            /*
            |--------------------------------------------------------------------------
            | Total Already Received Qty
            |--------------------------------------------------------------------------
            | Scoped to this specific transfer item (batch) rather than the
            | product as a whole, so two batches of the same product don't
            | share — and wrongly deplete — each other's remaining quantity.
            */
            $alreadyReceivedQty = StockReceiveDetails::query()
                ->whereHas('stockReceive', function ($q) use ($transfer) {
                    $q->where('transferId', $transfer->id)
                        ->where('status', 'received');
                })
                ->where('transferItemId', $transferItem->id)
                ->sum('receiveQty');

            $remainingQty = $transferQty - $alreadyReceivedQty;

            /*
            |--------------------------------------------------------------------------
            | Validation
            |--------------------------------------------------------------------------
            */
            // Over-receipt is allowed (more goods physically arrived than
            // were dispatched), but only once the user has explicitly
            // acknowledged the excess. Without acknowledgement we throw a
            // dedicated 'excess_receive' error the UI turns into a confirm.
            $remainingQty = max(0, $remainingQty);

            if ($receiveQty > $remainingQty && !$acknowledgeExcess) {
                $excessQty = $receiveQty - $remainingQty;

                throw ValidationException::withMessages([
                    'excess_receive' => [
                        "Receive quantity exceeds the remaining transfer quantity "
                        . "({$remainingQty}) by {$excessQty}. Confirm to receive all."
                    ]
                ]);
            }

            // if ($receiveQty > $transferQty) {
            //     throw ValidationException::withMessages([
            //         'receiveQty' => [
            //             'Receive quantity cannot exceed dispatched quantity.'
            //         ]
            //     ]);
            // }

            $unitCost = (float) (
                $detail['unitCost']
                ?? $transferItem->unitCost
                ?? 0
            );

           $uomId = $detail['uomId'] ?? $transferItem->uomId ?? null;
$conversionFactor = $detail['conversionFactor'] ?? $transferItem->conversionFactor ?? 1;

// Deviation is measured against what was actually dispatched, except for
// the "extra" case: if more is received than was dispatched, that excess
// is measured against the originally requested qty instead — a partially
// dispatched line shouldn't make a later over-receipt look bigger (or
// smaller) than it really is relative to what was requested.
$deviationQty = $receiveQty - $transferQty; // signed: + extra, - short

$receive->details()->create([
    'productId' => $detail['productId'],
    'transferItemId' => $transferItem->id,
    'transferQty' => $transferQty,
    'receiveQty' => $receiveQty,
    'deviationQty' => $deviationQty,
    'uomId' => $uomId,
    'conversionFactor' => $conversionFactor,
    'baseQuantity' => $receiveQty * $conversionFactor,
    'unitCost' => $unitCost,
    'totalCost' => $receiveQty * $unitCost,
    'batchNo' => $detail['batchNo'] ?? null,
    'lotNo' => $detail['lotNo'] ?? null,
    'expiredDate' => $detail['expiredDate'] ?? null,
    'note' => $detail['note'] ?? null,
    'status' => 'pending',
]);
        }

        return $receive->load('details');
    });
    }

    /**
     * Generate a unique invoiceNo to serve as the receive's document code,
     * since StockReceive has no separate receiveNo/receiveCode column.
     */
    public function generateInvoiceNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "SR-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = StockReceive::withTrashed()
                ->where('invoiceNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->invoiceNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
        });
    }

   public function update(StockReceive $receive, array $data)
{
    return DB::transaction(function () use ($receive, $data) {

        $receive->update($data);

        if (isset($data['details'])) {
            $receive->details()->delete();

            foreach ($data['details'] as $detail) {
                $receive->details()->create($detail);
            }
        }

        return $receive->fresh('details');
    });
}
    public function delete(StockReceive $receive): bool
    {
        $this->ensureStatus($receive, ['draft'], 'Only draft receives can be deleted.');
        return $receive->delete();
    }



    public function addDetail(StockReceive $receive, array $data): StockReceiveDetails
    {


        $this->ensureStatus($receive, ['draft', 'pending'], 'Items can only be modified on draft or pending receives.');
        Product::findOrFail((int) $data['productId']);

        

        $transferItem = isset($data['transferItemId'])
            ? DB::table('stock_transfer_items')
                ->where('id', $data['transferItemId'])
                ->where('transferId', $receive->transferId)
                ->first()
            : DB::table('stock_transfer_items')
                ->where('transferId', $receive->transferId)
                ->where('productId', $data['productId'])
                ->first();

        $transferQty = $transferItem
        ? (float) $transferItem->dispatchedQty
        : 0;

        $receiveQty = (float) ($data['receiveQty'] ?? 0);

        // if ($receiveQty > $transferQty) {
        //     throw ValidationException::withMessages([
        //         'receiveQty' => [
        //             'Receive quantity cannot exceed dispatched quantity.'
        //         ]
        //     ]);
        // }

        $deviationQty = $receiveQty - $transferQty; // signed: + extra, - short
        $unitCost = (float) ($data['unitCost'] ?? $transferItem?->unitCost ?? 0);

        
        $uomId = $data['uomId'] ?? $transferItem?->uomId ?? null;
        $conversionFactor = $data['conversionFactor'] ?? $transferItem?->conversionFactor ?? 1;

        $detailPayload = array_merge($data, [
            'transferItemId' => $transferItem?->id,
            'transferQty' => $transferQty,
            'deviationQty' => $deviationQty,
            'uomId' => $uomId,
            'conversionFactor' => $conversionFactor,
            'baseQuantity' => $receiveQty * $conversionFactor,
            'unitCost' => $unitCost,
            'totalCost' => $receiveQty * $unitCost,
            'status' => 'pending'
        ]);

        return $receive->details()->create($detailPayload);
    }

   public function updateDetail(
    StockReceiveDetails $detail,
    array $data
): StockReceiveDetails
{
    $receive = $detail->stockReceive;

    $this->ensureStatus(
        $receive,
        ['draft', 'pending'],
        'Items can only be modified on draft or pending receives.'
    );

    $transferItemId = $data['transferItemId'] ?? $detail->transferItemId ?? null;

    $transferItem = $transferItemId
        ? DB::table('stock_transfer_items')
            ->where('id', $transferItemId)
            ->where('transferId', $receive->transferId)
            ->first()
        : DB::table('stock_transfer_items')
            ->where('transferId', $receive->transferId)
            ->where('productId', $detail->productId)
            ->first();

    $transferQty = $transferItem
        ? (float) $transferItem->dispatchedQty
        : 0;

    $receiveQty = (float) (
        $data['receiveQty'] ?? $detail->receiveQty
    );

    // if ($receiveQty > $transferQty) {
    //     throw ValidationException::withMessages([
    //         'receiveQty' => [
    //             'Receive quantity cannot exceed dispatched quantity.'
    //         ]
    //     ]);
    // }

    $deviationQty = $receiveQty - $transferQty; // signed: + extra, - short
    $unitCost = (float) (
        $data['unitCost'] ?? $detail->unitCost
    );

    
    $uomId = $data['uomId'] ?? $detail->uomId;
    $conversionFactor = $data['conversionFactor'] ?? $detail->conversionFactor ?? 1;

    $detail->update(array_merge($data, [
        'transferItemId' => $transferItem?->id,
        'transferQty' => $transferQty,
        'deviationQty' => $deviationQty,
        'uomId' => $uomId,
        'conversionFactor' => $conversionFactor,
        'baseQuantity' => $receiveQty * $conversionFactor,
        'totalCost' => $receiveQty * $unitCost,
    ]));

    return $detail->fresh();
}

    public function removeDetail(StockReceiveDetails $detail): bool
    {
        $this->ensureStatus($detail->stockReceive, ['draft', 'pending'], 'Items can only be modified on draft or pending receives.');
        return $detail->delete();
    }

    public function submit(StockReceive $receive): StockReceive
    {
        $this->ensureStatus($receive, ['draft'], 'Only draft receipts can be submitted.');
        $this->ensureHasDetails($receive);

        $receive->update(['status' => 'pending']);
        return $receive->fresh();
    }

    /**
     * Approve/post a receive's items to destination stock. When
     * $returnRemainder is true and the receive is partial (received 
     * dispatched for one or more lines), the un-received shortfall is
     * pushed back into the transfer's source-sector stock instead of
     * being left pending indefinitely on the transfer.
     */
/**
 * Approve/post a receive's items to destination stock. When
 * $returnRemainder is true and the receive is partial (received 
 * dispatched for one or more lines), the un-received shortfall is
 * pushed back into the transfer's source-sector stock instead of
 * being left pending indefinitely on the transfer.
 */
// public function approve(
//     StockReceive $receive,
//     int $userId,
//     bool $returnRemainder = false,
//     bool $acknowledgePartial = false
// ): StockReceive {
//     $this->ensureStatus(
//         $receive,
//         ['pending'],
//         'Only pending receipts can be approved.'
//     );

//     $this->ensureHasDetails($receive);

//     $transfer = $receive->transfer;

//     /*
//     |--------------------------------------------------------------------------
//     | Partial receive validation
//     |--------------------------------------------------------------------------
//     */
//     if (!$returnRemainder && !$acknowledgePartial) {
//         $receivedByProduct = $receive->details
//             ->pluck('receiveQty', 'productId');

//         $willBePartial = $transfer
//             ->items()
//             ->get()
//             ->contains(function ($item) use ($receivedByProduct) {
//                 $contribution = (float) (
//                     $receivedByProduct[$item->productId] ?? 0
//                 );

//                 $projectedReceived =
//                     (float) $item->receivedQty +
//                     $contribution;

//                 return $projectedReceived
//                     < (float) $item->dispatchedQty;
//             });

//         if ($willBePartial) {
//             throw ValidationException::withMessages([
//                 'partial_receive' => [
//                     'এই ট্রান্সফারের সব পণ্য এখনও সম্পূর্ণভাবে গ্রহণ করা হয়নি। এটি একটি আংশিক রিসিভ (Partial Receive)। আংশিক হিসেবে গ্রহণ করতে চান, নাকি বাকি পরিমাণ ট্রান্সফার সেক্টরে ফেরত পাঠাতে চান?',
//                 ],
//             ]);
//         }
//     }


//     /*
//     |--------------------------------------------------------------------------
//     | Complete stock receive transaction first
//     |--------------------------------------------------------------------------
//     */
//     $approvedReceive = DB::transaction(
//         function () use (
//             $receive,
//             $userId,
//             $returnRemainder
//         ) {

//             /*
//             |--------------------------------------------------------------------------
//             | Loop receive details
//             |--------------------------------------------------------------------------
//             */
//             foreach ($receive->details as $detail) {

//                 if ((float) $detail->receiveQty <= 0) {
//                     continue;
//                 }

//                 $sourceKey = sprintf(
//                     'stock_receive:%d:detail:%d:approve',
//                     $receive->id,
//                     $detail->id
//                 );


//                 /*
//                 |--------------------------------------------------------------------------
//                 | Find transfer item
//                 |--------------------------------------------------------------------------
//                 */
//                 $transferItem = $this->resolveTransferItem(
//                     $receive->transfer,
//                     $detail
//                 );


//                 /*
//                 |--------------------------------------------------------------------------
//                 | Source breakdown
//                 |--------------------------------------------------------------------------
//                 */
//                 $legs = is_array(
//                     $transferItem?->sourceBreakdown
//                 )
//                     ? $transferItem->sourceBreakdown
//                     : [];


//                 /*
//                 |--------------------------------------------------------------------------
//                 | Receive stock using source breakdown
//                 |--------------------------------------------------------------------------
//                 */
//                 if (!empty($legs)) {

//                     $receiveUomId =
//                         $detail->uomId
//                         ?? $transferItem?->uomId;


//                     $baseReceiveQty =
//                         (float) $detail->receiveQty;


//                     if ($receiveUomId) {

//                         $baseReceiveQty = (float) app(
//                             \App\Services\UnitConversionService::class
//                         )->operationalToBase(
//                             (int) $detail->productId,
//                             (int) $receiveUomId,
//                             (float) $detail->receiveQty,
//                             'transfer'
//                         )['baseQuantity'];
//                     }


//                     $remaining = $baseReceiveQty;

//                     $lastLegIndex =
//                         count($legs) - 1;


//                     foreach (
//                         $legs as $legIndex => $leg
//                     ) {

//                         if (
//                             $remaining <= 0.0001
//                             && $legIndex < $lastLegIndex
//                         ) {
//                             continue;
//                         }


//                         $legBaseQty =
//                             $legIndex === $lastLegIndex
//                                 ? $remaining
//                                 : min(
//                                     $remaining,
//                                     (float) (
//                                         $leg['baseQuantity']
//                                         ?? 0
//                                     )
//                                 );


//                         if ($legBaseQty <= 0) {
//                             continue;
//                         }


//                         $this->stockService->addStock([
//                             'productId' =>
//                                 $detail->productId,

//                             'sectorId' =>
//                                 $receive
//                                     ->transfer
//                                     ->toSectorId,

//                             'companyId' =>
//                                 $receive
//                                     ->transfer
//                                     ->companyId,

//                             'baseQuantity' =>
//                                 $legBaseQty,

//                             'uomId' =>
//                                 $receiveUomId,

//                             'usage' =>
//                                 'transfer',

//                             'unitCost' =>
//                                 (float) (
//                                     $leg['unitCost']
//                                     ?? $detail->unitCost
//                                 ),

//                             'batchNo' =>
//                                 $leg['batchNo']
//                                 ?? $detail->batchNo,

//                             'lotNo' =>
//                                 $leg['lotNo']
//                                 ?? $detail->lotNo,

//                             'expiryDate' =>
//                                 $detail->expiredDate,

//                             'stockCondition' =>
//                                 \App\Models\Stock::CONDITION_GOOD,

//                             'stockPool' =>
//                                 \App\Models\Stock::POOL_AVAILABLE,

//                             'referenceNo' =>
//                                 $receive->receiveNo
//                                 ?? $receive
//                                     ->transfer
//                                     ->transferNo,

//                             'sourceKey' =>
//                                 $sourceKey
//                                 . ':leg:'
//                                 . $legIndex,

//                             'transactionType' =>
//                                 'transfer_in',

//                             'documentType' =>
//                                 StockReceive::class,

//                             'documentId' =>
//                                 $receive->id,

//                             'createdBy' =>
//                                 $userId,

//                             'lastMovementType' =>
//                                 'stock_transfer_in',

//                             'remarks' =>
//                                 $receive->note
//                                 ?? 'Stock Transfer Inbound Receipt',
//                         ]);


//                         $remaining -= $legBaseQty;
//                     }


//                     $detail->update([
//                         'status' => 'received',
//                     ]);


//                     continue;
//                 }


//                 /*
//                 |--------------------------------------------------------------------------
//                 | Standard stock receive
//                 |--------------------------------------------------------------------------
//                 */
//                 $addPayload = [

//                     'productId' =>
//                         $detail->productId,

//                     'sectorId' =>
//                         $receive
//                             ->transfer
//                             ->toSectorId,

//                     'companyId' =>
//                         $receive
//                             ->transfer
//                             ->companyId,

//                     'quantity' =>
//                         (float) $detail->receiveQty,

//                     'uomId' =>
//                         $detail->uomId
//                         ?? $transferItem?->uomId,

//                     'usage' =>
//                         'transfer',

//                     'unitCost' =>
//                         (float) $detail->unitCost,

//                     'batchNo' =>
//                         $detail->batchNo,

//                     'lotNo' =>
//                         $detail->lotNo,

//                     'expiryDate' =>
//                         $detail->expiredDate,

//                     'stockCondition' =>
//                         \App\Models\Stock::CONDITION_GOOD,

//                     'stockPool' =>
//                         \App\Models\Stock::POOL_AVAILABLE,

//                     'referenceNo' =>
//                         $receive->receiveNo
//                         ?? $receive
//                             ->transfer
//                             ->transferNo,

//                     'sourceKey' =>
//                         $sourceKey,

//                     'transactionType' =>
//                         'transfer_in',

//                     'documentType' =>
//                         StockReceive::class,

//                     'documentId' =>
//                         $receive->id,

//                     'createdBy' =>
//                         $userId,

//                     'lastMovementType' =>
//                         'stock_transfer_in',

//                     'remarks' =>
//                         $receive->note
//                         ?? 'Stock Transfer Inbound Receipt',
//                 ];


//                 $this->stockService
//                     ->addStock($addPayload);


//                 $detail->update([
//                     'status' => 'received',
//                 ]);
//             }


//             /*
//             |--------------------------------------------------------------------------
//             | Sync transfer quantities
//             |--------------------------------------------------------------------------
//             */
//             $this->syncTransferReceiveQuantities(
//                 $receive->transfer,
//                 $receive
//             );


//             /*
//             |--------------------------------------------------------------------------
//             | Return shortfall if requested
//             |--------------------------------------------------------------------------
//             */
//             if ($returnRemainder) {

//                 $this->returnShortfallToSource(
//                     $receive->transfer,
//                     $receive,
//                     $userId
//                 );
//             }


//             /*
//             |--------------------------------------------------------------------------
//             | Mark receive as approved / received
//             |--------------------------------------------------------------------------
//             */
//             $receive->update([
//                 'status' => 'received',
//                 'approvedBy' => $userId,
//                 'approvedAt' => now(),
//             ]);


//             /*
//             |--------------------------------------------------------------------------
//             | Return committed receive
//             |--------------------------------------------------------------------------
//             */
//             return $receive->fresh([
//                 'details',
//                 'transfer.items',
//             ]);
//         }
//     );


//     /*
//     |--------------------------------------------------------------------------
//     | Post labour bill AFTER transaction commit
//     |--------------------------------------------------------------------------
//     */
//     $labourResult = app(
//         \App\Services\LabourBillAutoPoster::class
//     )->postNow(
//         'Receive',
//         $approvedReceive
//     );


//     /*
//     |--------------------------------------------------------------------------
//     | Add labour posting result into API response
//     |--------------------------------------------------------------------------
//     */
//     $approvedReceive->setAttribute(
//         'labourBillPosting',
//         $labourResult
//     );


//     return $approvedReceive;
// }



/**
 * Approve/post a receive's items to destination stock. When
 * $returnRemainder is true and the receive is partial (received <
 * dispatched for one or more lines), the un-received shortfall is
 * pushed back into the transfer's source-sector stock instead of
 * being left pending indefinitely on the transfer.
 */
public function approve(
    StockReceive $receive,
    int $userId,
    bool $returnRemainder = false,
    bool $acknowledgePartial = false
): StockReceive {
    $this->ensureStatus(
        $receive,
        ['pending'],
        'Only pending receipts can be approved.'
    );

    $this->ensureHasDetails($receive);

    $transfer = $receive->transfer;

    /*
    |--------------------------------------------------------------------------
    | Partial receive validation (per dispatch leg / batch)
    |--------------------------------------------------------------------------
    */
    if (!$returnRemainder && !$acknowledgePartial) {

        // Sum what this receive contributes to each transfer item (batch leg)
        $receivedByTransferItem = [];

        foreach ($receive->details as $detail) {
            $transferItem = $this->resolveTransferItem($transfer, $detail);

            if (!$transferItem) {
                continue;
            }

            $receivedByTransferItem[$transferItem->id] =
                ($receivedByTransferItem[$transferItem->id] ?? 0)
                + (float) $detail->receiveQty;
        }

        $willBePartial = $transfer
            ->items()
            ->get()
            ->contains(function ($item) use ($receivedByTransferItem) {
                $projectedReceived =
                    (float) $item->receivedQty
                    + ($receivedByTransferItem[$item->id] ?? 0);

                // small epsilon to avoid float noise on decimal quantities
                return ($projectedReceived + 0.0001) < (float) $item->dispatchedQty;
            });

        if ($willBePartial) {
            throw ValidationException::withMessages([
                'partial_receive' => [
                    'এই ট্রান্সফারের সব পণ্য এখনও সম্পূর্ণভাবে গ্রহণ করা হয়নি। এটি একটি আংশিক রিসিভ (Partial Receive)। আংশিক হিসেবে গ্রহণ করতে চান, নাকি বাকি পরিমাণ ট্রান্সফার সেক্টরে ফেরত পাঠাতে চান?',
                ],
            ]);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | Complete stock receive transaction first
    |--------------------------------------------------------------------------
    */
    $approvedReceive = DB::transaction(
        function () use ($receive, $userId, $returnRemainder) {

            foreach ($receive->details as $detail) {

                if ((float) $detail->receiveQty <= 0) {
                    continue;
                }

                $sourceKey = sprintf(
                    'stock_receive:%d:detail:%d:approve',
                    $receive->id,
                    $detail->id
                );

                // Find transfer item
                $transferItem = $this->resolveTransferItem(
                    $receive->transfer,
                    $detail
                );

                // Source breakdown
                $legs = is_array($transferItem?->sourceBreakdown)
                    ? $transferItem->sourceBreakdown
                    : [];

                /*
                |----------------------------------------------------------------------
                | Receive stock using source breakdown
                |----------------------------------------------------------------------
                */
                if (!empty($legs)) {

                    $receiveUomId = $detail->uomId ?? $transferItem?->uomId;

                    $baseReceiveQty = (float) $detail->receiveQty;

                    if ($receiveUomId) {
                        $baseReceiveQty = (float) app(
                            \App\Services\UnitConversionService::class
                        )->operationalToBase(
                            (int) $detail->productId,
                            (int) $receiveUomId,
                            (float) $detail->receiveQty,
                            'transfer'
                        )['baseQuantity'];
                    }

                    $remaining = $baseReceiveQty;
                    $lastLegIndex = count($legs) - 1;

                    foreach ($legs as $legIndex => $leg) {

                        if ($remaining <= 0.0001 && $legIndex < $lastLegIndex) {
                            continue;
                        }

                        $legBaseQty = $legIndex === $lastLegIndex
                            ? $remaining
                            : min(
                                $remaining,
                                (float) ($leg['baseQuantity'] ?? 0)
                            );

                        if ($legBaseQty <= 0) {
                            continue;
                        }

                        $this->stockService->addStock([
                            'productId'        => $detail->productId,
                            'sectorId'         => $receive->transfer->toSectorId,
                            'companyId'        => $receive->transfer->companyId,
                            'baseQuantity'     => $legBaseQty,
                            'uomId'            => $receiveUomId,
                            'usage'            => 'transfer',
                            'unitCost'         => (float) ($leg['unitCost'] ?? $detail->unitCost),
                            'batchNo'          => $leg['batchNo'] ?? $detail->batchNo,
                            'lotNo'            => $leg['lotNo'] ?? $detail->lotNo,
                            'expiryDate'       => $detail->expiredDate,
                            'stockCondition'   => \App\Models\Stock::CONDITION_GOOD,
                            'stockPool'        => \App\Models\Stock::POOL_AVAILABLE,
                            'referenceNo'      => $receive->receiveNo ?? $receive->transfer->transferNo,
                            'sourceKey'        => $sourceKey . ':leg:' . $legIndex,
                            'transactionType'  => 'transfer_in',
                            'documentType'     => StockReceive::class,
                            'documentId'       => $receive->id,
                            'createdBy'        => $userId,
                            'lastMovementType' => 'stock_transfer_in',
                            'remarks'          => $receive->note ?? 'Stock Transfer Inbound Receipt',
                        ]);

                        $remaining -= $legBaseQty;
                    }

                    $detail->update(['status' => 'received']);

                    continue;
                }

                /*
                |----------------------------------------------------------------------
                | Standard stock receive
                |----------------------------------------------------------------------
                */
                $this->stockService->addStock([
                    'productId'        => $detail->productId,
                    'sectorId'         => $receive->transfer->toSectorId,
                    'companyId'        => $receive->transfer->companyId,
                    'quantity'         => (float) $detail->receiveQty,
                    'uomId'            => $detail->uomId ?? $transferItem?->uomId,
                    'usage'            => 'transfer',
                    'unitCost'         => (float) $detail->unitCost,
                    'batchNo'          => $detail->batchNo,
                    'lotNo'            => $detail->lotNo,
                    'expiryDate'       => $detail->expiredDate,
                    'stockCondition'   => \App\Models\Stock::CONDITION_GOOD,
                    'stockPool'        => \App\Models\Stock::POOL_AVAILABLE,
                    'referenceNo'      => $receive->receiveNo ?? $receive->transfer->transferNo,
                    'sourceKey'        => $sourceKey,
                    'transactionType'  => 'transfer_in',
                    'documentType'     => StockReceive::class,
                    'documentId'       => $receive->id,
                    'createdBy'        => $userId,
                    'lastMovementType' => 'stock_transfer_in',
                    'remarks'          => $receive->note ?? 'Stock Transfer Inbound Receipt',
                ]);

                $detail->update(['status' => 'received']);
            }

            // Sync transfer quantities
            $this->syncTransferReceiveQuantities(
                $receive->transfer,
                $receive
            );

            // StockReceiveController::approve() is the real receipt endpoint.
            // Move the SAME serial master rows inside this stock-posting transaction;
            // fail/rollback the receipt if a tracked serial cannot be reconciled.
            app(StockTransferSerialService::class)->receiveFromStockReceive(
                $receive->fresh(['details', 'transfer.items']),
                $userId
            );

            // Return shortfall if requested
            if ($returnRemainder) {
                $this->returnShortfallToSource(
                    $receive->transfer,
                    $receive,
                    $userId
                );
            }

            // Mark receive as approved / received
            $receive->update([
                'status'     => 'received',
                'approvedBy' => $userId,
                'approvedAt' => now(),
            ]);

            return $receive->fresh([
                'details',
                'transfer.items',
            ]);
        }
    );

    /*
    |--------------------------------------------------------------------------
    | Post labour bill AFTER transaction commit
    |--------------------------------------------------------------------------
    */
    $labourResult = app(
        \App\Services\LabourBillAutoPoster::class
    )->postNow('Receive', $approvedReceive);

    $approvedReceive->setAttribute('labourBillPosting', $labourResult);

    return $approvedReceive;
}

    /**
     * A partial receive approved with "return to source" chosen: whatever
     * was dispatched but never received for this receive's products goes
     * back into the transfer's source-sector stock, and the transfer item
     * is closed out as 'returned' instead of sitting 'short_received'
     * indefinitely.
     */
    // private function returnShortfallToSource(StockTransfer $transfer, StockReceive $receive, int $userId): void
    // {
    //     $productIds = $receive->details->pluck('productId')->all();

    //     $shortItems = $transfer->items()
    //         ->whereIn('productId', $productIds)
    //         ->where('status', 'short_received')
    //         ->get();

    //     foreach ($shortItems as $transferItem) {
    //         $returnQty = (float) $transferItem->varianceQty;

    //         if ($returnQty <= 0) {
    //             continue;
    //         }

    //         $sourceKey = sprintf(
    //             'stock_receive:%d:transfer_item:%d:return',
    //             $receive->id,
    //             $transferItem->id
    //         );

    //         $this->stockService->addStock([
    //             'productId'        => $transferItem->productId,
    //             'sectorId'         => $transfer->fromSectorId,
    //             'companyId'        => $transfer->companyId,
    //             'quantity'         => $returnQty,
    //             'uomId'            => $transferItem->uomId,
    //             'usage'            => 'transfer',
    //             'unitCost'         => (float) $transferItem->unitCost,
    //             'batchNo'          => $transferItem->batchNo,
    //             'lotNo'            => $transferItem->lotNo,
    //             'stockCondition'   => \App\Models\Stock::CONDITION_GOOD,
    //             'stockPool'        => \App\Models\Stock::POOL_AVAILABLE,
    //             'referenceNo'      => $receive->receiveNo ?? $transfer->transferNo,
    //             'sourceKey'        => $sourceKey,
    //             'transactionType'  => 'transfer_return_in',
    //             'documentType'     => StockReceive::class,
    //             'documentId'       => $receive->id,
    //             'createdBy'        => $userId,
    //             'lastMovementType' => 'stock_transfer_return',
    //             'remarks'          => 'Undelivered transfer quantity returned to source sector on partial receipt',
    //         ]);

    //         $transferItem->update([
    //             'status'      => 'returned',
    //             'varianceQty' => 0,
    //         ]);
    //     }

    //     $unresolvedExists = $transfer->items()
    //         ->whereNotIn('status', ['received', 'returned', 'cancelled'])
    //         ->exists();

    //     if (!$unresolvedExists) {
    //         $transfer->update(['status' => 'completed']);
    //     }
    // }


    private function returnShortfallToSource(StockTransfer $transfer, StockReceive $receive, int $userId): void
    {
        
        $shortItems = $transfer->items()
            ->whereColumn('receivedQty', '<', 'dispatchedQty')
            ->whereNotIn('status', ['returned', 'cancelled'])
            ->get();

        foreach ($shortItems as $transferItem) {
            $returnQty = (float) $transferItem->dispatchedQty - (float) $transferItem->receivedQty;

            if ($returnQty <= 0) {
                continue;
            }

            $sourceKey = sprintf(
                'stock_receive:%d:transfer_item:%d:return',
                $receive->id,
                $transferItem->id
            );

            $this->stockService->addStock([
                'productId'        => $transferItem->productId,
                'sectorId'         => $transfer->fromSectorId,
                'companyId'        => $transfer->companyId,
                'quantity'         => $returnQty,
                'uomId'            => $transferItem->uomId,
                'usage'            => 'transfer',
                'unitCost'         => (float) $transferItem->unitCost,
                'batchNo'          => $transferItem->batchNo,
                'lotNo'            => $transferItem->lotNo,
                'stockCondition'   => \App\Models\Stock::CONDITION_GOOD,
                'stockPool'        => \App\Models\Stock::POOL_AVAILABLE,
                'referenceNo'      => $receive->receiveNo ?? $transfer->transferNo,
                'sourceKey'        => $sourceKey,
                'transactionType'  => 'transfer_return_in',
                'documentType'     => StockReceive::class,
                'documentId'       => $receive->id,
                'createdBy'        => $userId,
                'lastMovementType' => 'stock_transfer_return',
                'remarks'          => 'Undelivered transfer quantity returned to source sector on partial receipt',
            ]);

            $transferItem->update([
                'status'      => 'returned',
                'varianceQty' => 0,
            ]);
        }

        $unresolvedExists = $transfer->items()
            ->whereNotIn('status', ['received', 'returned', 'cancelled'])
            ->exists();

        if (!$unresolvedExists) {
            $transfer->update(['status' => 'completed']);
        }
    }

   private function syncTransferReceiveQuantities(
    StockTransfer $transfer,
    StockReceive $receive
): void
{
    foreach ($receive->details as $detail) {

        $transferItem = $this->resolveTransferItem($transfer, $detail);

        if (!$transferItem) {
            continue;
        }

        $newReceivedQty =
            (float) $transferItem->receivedQty +
            (float) $detail->receiveQty;

        $varianceQty =
            (float) $transferItem->dispatchedQty - $newReceivedQty;

        $transferItem->update([
            'receivedQty' => $newReceivedQty,
            'varianceQty' => $varianceQty,
            'status' => $newReceivedQty >= (float) $transferItem->dispatchedQty
                ? 'received'
                : 'short_received',
        ]);
    }

    $pendingExists = $transfer->items()
        ->whereColumn('receivedQty', '<', 'dispatchedQty')
        ->exists();

    $transfer->update([
        'status' => $pendingExists
            ? 'partially_received'
            : 'received',

        'actualArrivalDate' => now(),
        'receivedBy' => $receive->receiveHead,
        'receivedAt' => now(),
    ]);
}
    /**
     * Resolve the stock_transfer_items dispatch leg a receive detail belongs
     * to. Prefers the explicit transferItemId link; rows created before that
     * column was fillable carry no link, so fall back to the batch/lot
     * identity before the last-resort product match — otherwise a
     * multi-batch dispatch would always credit its first leg.
     */
    private function resolveTransferItem(StockTransfer $transfer, StockReceiveDetails $detail): ?StockTransferItem
    {
        if ($detail->transferItemId) {
            $linkedItem = $transfer->items()->find($detail->transferItemId);

            if ($linkedItem) {
                return $linkedItem;
            }
        }

        $productItems = $transfer->items()->where('productId', $detail->productId);

        if ($detail->batchNo) {
            $batchItem = (clone $productItems)->where('batchNo', $detail->batchNo)->first();

            if ($batchItem) {
                return $batchItem;
            }
        }

        if ($detail->lotNo) {
            $lotItem = (clone $productItems)->where('lotNo', $detail->lotNo)->first();

            if ($lotItem) {
                return $lotItem;
            }
        }

        return $productItems->first();
    }

    private function ensureStatus(StockReceive $receive, array $allowedStatuses, string $message): void
    {
        if (!in_array($receive->status, $allowedStatuses, true)) {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }

    private function ensureHasDetails(StockReceive $receive): void
    {
        if (!$receive->details()->exists()) {
            throw ValidationException::withMessages([
                'details' => ['You must record at least one received item details row.'],
            ]);
        }
    }
}