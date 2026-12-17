<?php

namespace App\Services;

use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\StockReservation;
use App\Models\Product;
use App\Models\Sector;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Exception;

class StockService
{
    protected $ledgerService;
    protected $valuationService;
    protected $batchNumbers;

    public function __construct(
        StockLedgerService $ledgerService,
        StockValuationService $valuationService,
        BatchNumberService $batchNumbers
    ) {
        $this->ledgerService = $ledgerService;
        $this->valuationService = $valuationService;
       $this->batchNumbers = $batchNumbers;
    }

    /**
     * Get or create stock record for a product in a sector/bin.
     *
     * Identity matches unique_stock_location_pool:
     * (productId, sectorId, batchNo, lotNo, stockCondition, stockPool).
     * expiryDate is not part of the unique key and must not be used for lookup.
     */
    public function getOrCreateStock(array $data): Stock
    {
        $stockCondition = $data['stockCondition'] ?? Stock::CONDITION_GOOD;
        $stockPool = $data['stockPool'] ?? Stock::POOL_AVAILABLE;

        // Live rows must satisfy the two-condition invariant enforced by
        // stocks_used_requires_in_custody_chk: `used` stock is always
        // custodied (in_custody) and `in_custody` rows are always `used`.
        // Fail loudly here so callers get a readable error instead of a raw
        // SQLSTATE 23514 from the partitioned table.
        if (($stockCondition === Stock::CONDITION_USED) !== ($stockPool === Stock::POOL_IN_CUSTODY)) {
            throw ValidationException::withMessages([
                'stockPool' => [
                    "Invalid stock state: stockCondition '{$stockCondition}' with stockPool '{$stockPool}' violates the used <=> in_custody rule for live rows.",
                ],
            ]);
        }

        $batchNo = isset($data['batchNo']) && $data['batchNo'] !== '' ? $data['batchNo'] : null;
        $lotNo = isset($data['lotNo']) && $data['lotNo'] !== '' ? $data['lotNo'] : null;

        $query = Stock::query()
            ->where('productId', $data['productId'])
            ->where('sectorId', $data['sectorId'])
            ->where('batchNo', $batchNo)
            ->where('lotNo', $lotNo)
            ->where('stockCondition', $stockCondition)
            ->where('stockPool', $stockPool);

        $stock = (clone $query)->lockForUpdate()->first();

        if ($stock) {
            if (empty($stock->expiryDate) && !empty($data['expiryDate'])) {
                $stock->expiryDate = $data['expiryDate'];
                $stock->save();
            }

            return $stock;
        }

        try {
            return Stock::create([
                'productId' => $data['productId'],
                'sectorId' => $data['sectorId'],
                'companyId' => $data['companyId'],
                'batchNo' => $batchNo,
                'lotNo' => $lotNo,
                'serialNo' => $data['serialNo'] ?? null,
                'manufactureDate' => $data['manufactureDate'] ?? null,
                'expiryDate' => $data['expiryDate'] ?? null,
                'uomId' => $data['uomId'] ?? null,
                'quantity' => 0,
                'reservedQty' => 0,
                'availableQty' => 0,
                'unitCost' => $data['unitCost'] ?? 0,
                'totalValue' => 0,
                'status' => $data['status'] ?? 'available',
                'stockCondition' => $stockCondition,
                'stockPool' => $stockPool,
                'acquiredAt' => $data['acquiredAt'] ?? null,
                'originalUnitCost' => $data['originalUnitCost'] ?? null,
                'bookValue' => 0,
            ]);
        } catch (QueryException $e) {
            $sqlState = $e->errorInfo[0] ?? (string) $e->getCode();
            if (!in_array($sqlState, ['23505', '23000'], true)) {
                throw $e;
            }

            $stock = (clone $query)->lockForUpdate()->first();
            if (!$stock) {
                throw $e;
            }

            if (empty($stock->expiryDate) && !empty($data['expiryDate'])) {
                $stock->expiryDate = $data['expiryDate'];
                $stock->save();
            }

            return $stock;
        }
    }



    /**
 * Give a batchless stock row a batch (in place) the first time it is touched.
 * No-op if it already has one.
 */
protected function ensureBatch(Stock $stock): Stock
{
    if (!empty($stock->batchNo)) {
        return $stock;
    }

    $product = Product::findOrFail($stock->productId);
    $stock->batchNo = $this->batchNumbers->generate($product);
    $stock->save();

    return $stock;
}

/**
 * For an add with no batchNo: reuse + stamp the existing batchless row if
 * there is one, otherwise just mint a fresh batch for the new row.
 */
protected function resolveBatchNoForAdd(array $data): string
{
    $existing = Stock::query()
        ->where('productId', $data['productId'])
        ->where('sectorId', $data['sectorId'])
        ->whereNull('batchNo')
        ->where('lotNo', isset($data['lotNo']) && $data['lotNo'] !== '' ? $data['lotNo'] : null)
        ->where('stockCondition', $data['stockCondition'] ?? Stock::CONDITION_GOOD)
        ->where('stockPool', $data['stockPool'] ?? Stock::POOL_AVAILABLE)
        ->lockForUpdate()
        ->first();

    if ($existing) {
        return $this->ensureBatch($existing)->batchNo;
    }

    return $this->batchNumbers->generate(Product::findOrFail($data['productId']));
}

    /**
     * Add stock quantity (GRN, Returns, Adjustments)
     */

public function addStock(array $data): Stock
{
    return DB::transaction(function () use ($data) {

        $addQty = (float) ($data['quantity'] ?? $data['inQty'] ?? 0);
        $usage = $data['usage'] ?? 'purchase';
        $data = $this->resolveStockQuantityAndUom($data, $addQty, $usage);
        $addQty = (float) ($data['quantity'] ?? $addQty);

        if (!isset($data['batchNo']) || $data['batchNo'] === '') {
            $data['batchNo'] = $this->resolveBatchNoForAdd($data);
        }
        
        //  stock 
        $stock = $this->getOrCreateStock($data);
        $unitCost = (float) ($data['unitCost'] ?? $stock->unitCost ?? 0);

        if ($addQty > 0 && !$stock->acquiredAt) {
            $stock->acquiredAt = $data['acquiredAt'] ?? now()->toDateString();
            $stock->originalUnitCost = $data['originalUnitCost'] ?? $unitCost;
        }

        $stock->addQty($addQty, $unitCost);

        if ($addQty > 0) {
            $stock->bookValue = (float) ($stock->bookValue ?? 0) + ($addQty * $unitCost);
            $stock->stockCondition = $data['stockCondition'] ?? $stock->stockCondition ?? Stock::CONDITION_GOOD;
            $stock->stockPool = $data['stockPool'] ?? $stock->stockPool ?? Stock::POOL_AVAILABLE;
            $stock->save();
        }

        //  stock Ledger 
        $this->ledgerService->recordTransaction(array_merge($data, [
            'stockId'   => $stock->id,
            'stockPool' => $stock->stockPool ?? Stock::POOL_AVAILABLE,
            'quantity'  => $addQty, 
            'unitCost'  => $unitCost,
        ]));

        //  stock valuations
        // $this->valuationService->addCostLayer(
        //     $stock->productId,
        //     $stock->sectorId,
        //     $addQty,
        //     $unitCost,
        //     $data['transactionDate'] ?? now()->toDateString()
        // );

        $this->valuationService->calculateValuation(
        $stock->productId,
        $stock->sectorId,
        'weighted_average', // or your default method
        now()->toDateString()
    );

        //  timestamps
        $stock->lastMovementAt = now();
        $stock->lastMovementType = $data['lastMovementType'] ?? $data['transactionType'] ?? 'receive';
        $stock->save();

        // Per-serial registry: explode the serial list carried by this
        // landing write into product_serials rows pointing at this stock row.
        // The legacy serialNo blob column keeps being written as before.
        if (!empty($data['serialNo'])) {
            app(ProductSerialService::class)->syncListToStock($stock, (string) $data['serialNo']);
        }

        return $stock->fresh();
    });
}
    /**
     * Remove stock quantity (Issues, Sales, Adjustments)
     */
    public function removeStock(array $data): Stock
    {
        return DB::transaction(function () use ($data) {
            $stock = Stock::findOrFail($data['stockId']);
            $stock = $this->ensureBatch($stock);

            $removeQty = (float) $data['quantity'];
            if (!empty($data['uomId']) && !empty($stock->productId)) {
                $converted = app(UnitConversionService::class)->convert(
                    (int) $stock->productId,
                    (int) $data['uomId'],
                    $removeQty,
                    isset($data['vendorId']) ? (int) $data['vendorId'] : null,
                    $data['usage'] ?? 'issue'
                );
                $removeQty = (float) $converted['baseQuantity'];
            }

            $availableQty = $stock->getAvailableQty();

            if ($availableQty < $removeQty) {
                throw new Exception("Insufficient available stock. Available: {$availableQty}, Required: {$removeQty}");
            }

            $valuationMethod = $data['valuationMethod'] ?? 'fifo';
            $unitCost = array_key_exists('unitCost', $data)
                && $data['unitCost'] !== null
                && $data['unitCost'] !== ''
                && (float) $data['unitCost'] > 0
                ? (float) $data['unitCost']
                : (float) $this->valuationService->getCostForIssue(
                    $stock->productId,
                    $stock->sectorId,
                    $removeQty,
                    $valuationMethod
                );

            $stock->removeQuantity($removeQty);

            $this->ledgerService->recordTransaction(array_merge(\Illuminate\Support\Arr::except($data, ['syncCustody']), [

                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,
                'companyId' => $stock->companyId,
                'stockId' => $stock->id,
                'stockPool' => $stock->stockPool ?? Stock::POOL_AVAILABLE,
                'transactionDate' => $data['transactionDate'] ?? now(),
                'transactionType' => $data['transactionType'] ?? 'issue',
                'quantity' => $removeQty,
                'inQty' => 0,
                'outQty' => $removeQty,
                'uomId' => $stock->uomId,
                'unitCost' => $unitCost,
                'totalCost' => $removeQty * $unitCost,
                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,
                'serialNo' => $stock->serialNo,
                'createdBy' => $data['createdBy'] ?? Auth::id(),
            ]));

            $stock->lastMovementAt = now();
            $stock->lastMovementType = $data['lastMovementType'] ?? $data['transactionType'] ?? 'issue';
            $stock->save();

                        $stock->lastMovementAt = now();
            $stock->lastMovementType = $data['lastMovementType'] ?? $data['transactionType'] ?? 'issue';
            $stock->save();

            // Opt-in: an adjustment that reduces an in_custody row must also
            // reduce the holder's custody line(s), because Vehicle/User Stock
            // read stock_custody_assignments, not stocks.
            if (!empty($data['syncCustody']) && ($stock->stockPool ?? null) === Stock::POOL_IN_CUSTODY) {
                app(CustodyService::class)->reduceForStockAdjustment(
                    $stock,
                    $removeQty,                       // base qty, already unit-converted
                    $data['createdBy'] ?? Auth::id(),
                    $data['referenceNo'] ?? null
                );
            }

            return $stock->fresh();

            return $stock->fresh();
        });
    }

    /**
     * Adjust stock quantity (corrections)
     */
    public function adjustStock(int $stockId, array $data): Stock
    {
        return DB::transaction(function () use ($stockId, $data) {
            $stock = Stock::findOrFail($stockId);

            $adjustmentQty = $data['quantity'];
            $transactionType = $adjustmentQty > 0 ? 'adjustment_in' : 'adjustment_out';
            $usage = $data['usage'] ?? 'issue';
            $uomId = $data['uomId'] ?? null;
            $referenceNo = trim((string) ($data['referenceNo'] ?? ''));
            if ($referenceNo === '') {
                $referenceNo = sprintf(
                    'ADJ-%s-%04d',
                    now()->format('ymd'),
                    (int) (microtime(true) * 1000) % 10000
                );
            }
            $remarks = trim((string) ($data['remarks'] ?? ''));
            if ($remarks === '') {
                throw new \InvalidArgumentException('A reason / remarks is required for stock adjustments');
            }

            if ($adjustmentQty > 0) {
                return $this->addStock([
                    'productId' => $stock->productId,
                    'sectorId' => $stock->sectorId,
                    'companyId' => $stock->companyId,
                    'batchNo' => $stock->batchNo,
                    'lotNo' => $stock->lotNo,
                    'quantity' => abs($adjustmentQty),
                    'uomId' => $uomId,
                    'usage' => $usage,
                    'unitCost' => $data['unitCost'] ?? $stock->unitCost,
                    'referenceNo' => $referenceNo,
                    'transactionType' => $transactionType,
                    'transactionDate' => $data['transactionDate'] ?? now(),
                    'remarks' => $remarks,
                    'stockCondition' => $stock->stockCondition,
                    'stockPool' => $stock->stockPool,
                ]);
            }

            return $this->removeStock([
                'stockId' => $stockId,
                'quantity' => abs($adjustmentQty),
                'uomId' => $uomId,
                'usage' => $usage,
                'referenceNo' => $referenceNo,
                'transactionType' => $transactionType,
                'transactionDate' => $data['transactionDate'] ?? now(),
                'remarks' => $remarks,
                'syncCustody' => true,
            ]);
        });
    }

    /**
     * Transfer stock between bins/sector
     */
    public function transferStock(int $stockId, array $data): array
    {
        return DB::transaction(function () use ($stockId, $data) {
            $sourceStock = Stock::findOrFail($stockId);
            $transferQty = $data['quantity'];
            $usage = $data['usage'] ?? 'transfer';
            $uomId = $data['uomId'] ?? null;

            $requiredBaseQty = (float) $transferQty;
            if ($uomId && $sourceStock->productId) {
                $requiredBaseQty = (float) app(UnitConversionService::class)->operationalToBase(
                    (int) $sourceStock->productId,
                    (int) $uomId,
                    (float) $transferQty,
                    $usage
                )['baseQuantity'];
            }

            if ($sourceStock->availableQty < $requiredBaseQty) {
                throw new Exception("Insufficient stock for transfer");
            }

            $this->removeStock([
                'stockId' => $stockId,
                'quantity' => $transferQty,
                'uomId' => $uomId,
                'usage' => $usage,
                'referenceNo' => $data['referenceNo'],
                'transactionType' => 'transfer_out',
                'transactionDate' => $data['transactionDate'] ?? now(),
                'remarks' => $data['remarks'] ?? "Transfer to {$data['toSectorId']}",
            ]);

            $destinationStock = $this->addStock([
                'productId' => $sourceStock->productId,
                'sectorId' => $data['toSectorId'] ?? $sourceStock->sectorId,
                'companyId' => $sourceStock->companyId,
                'batchNo' => $sourceStock->batchNo,
                'lotNo' => $sourceStock->lotNo,
                'quantity' => $transferQty,
                'uomId' => $uomId,
                'usage' => $usage,
                'unitCost' => $sourceStock->unitCost,
                'referenceNo' => $data['referenceNo'],
                'transactionType' => 'transfer_in',
                'transactionDate' => $data['transactionDate'] ?? now(),
                'remarks' => $data['remarks'] ?? "Transfer from {$sourceStock->sector->name}",
            ]);

            return [
                'source' => $sourceStock->fresh(),
                'destination' => $destinationStock,
            ];
        });
    }

    /**
     * Reserve stock for orders
     */

// public function reserveStock(int $stockId, array $data): StockReservation
// {
//     return DB::transaction(function () use ($stockId, $data) {
//         $stock = Stock::findOrFail($stockId);

//         if (($stock->stockPool ?? Stock::POOL_AVAILABLE) !== Stock::POOL_AVAILABLE) {
//             throw new Exception("Stock is not in the available pool and cannot be reserved.");
//         }

//         $qty = (float) $data['reservedQty'];

//         if ($stock->getAvailableQty() < $qty) {
//             throw new Exception(
//                 "Insufficient stock available for reservation. Available: {$stock->availableQty}"
//             );
//         }

//         $stock->reserve($qty);

//         $documentType = $this->resolveDocumentType($data['documentType'] ?? null);

//         return StockReservation::create([
//             'stockId' => $stock->id,
//             'productId' => $stock->productId,
//             'sectorId' => $stock->sectorId,

//             'documentType' => $documentType,
//             'documentId' => $data['documentId'],
//             'documentNo' => $data['documentNo'],

//             'reservedQty' => $qty,
//             'pendingQty' => $qty,
//             'status' => 'active',

//             'requiredDate' => $data['requiredDate'] ?? null,
//             'remarks' => $data['remarks'] ?? null,
//             'createdBy' => Auth::id(),
//             'expiresAt' => $data['expiryDate'] ?? now()->addDays(7),
//         ]);
//     });
// }

//     /**
//      * Release stock reservation
//      */
//     // public function releaseReservation(int $reservationId): bool
//     // {
//     //     return DB::transaction(function () use ($reservationId) {
//     //         $reservation = StockReservation::findOrFail($reservationId);

//     //         if (!in_array($reservation->status, ['active', 'partially_issued'], true)) {
//     //             throw new Exception("Reservation is not active");
//     //         }

//     //         $stock = $reservation->stock;
//     //         $remainingQty = $reservation->remainingQty;
            
//     //         // Release reservation
//     //         $stock->release($remainingQty);

//     //         // Cancel reservation
//     //         $reservation->cancel(Auth::id(), false);

//     //         // Record in ledger
//     //         $this->ledgerService->recordTransaction([
//     //             'referenceNo' => $reservation->documentNo . '-REL',
//     //             'productId' => $stock->productId,
//     //             'sectorId' => $stock->sectorId,
//     //             'companyId' => $stock->companyId,
//     //             'stockId' => $stock->id,
//     //             'transactionDate' => now(),
//     //             'transactionType' => 'unreserved',
//     //             'documentType' => $reservation->documentType,
//     //             'documentId' => $reservation->documentId,
//     //             'inQty' => $remainingQty,
//     //             'outQty' => 0,
//     //             'uomId' => $stock->uomId,
//     //             'unitCost' => $stock->unitCost,
//     //             'totalCost' => 0,
//     //             'batchNo' => $stock->batchNo,
//     //             'lotNo' => $stock->lotNo,
//     //             'remarks' => "Reservation released",
//     //             'createdBy' => Auth::id(),
//     //         ]);

//     //         return true;
//     //     });
//     // }

// public function releaseReservation(
//     int $reservationId,
//     float $additionalOverheadCost = 0
// ): bool {
//     return DB::transaction(function () use (
//         $reservationId,
//         $additionalOverheadCost
//     ) {
//         $reservation = StockReservation::query()
//             ->with('stock')
//             ->lockForUpdate()
//             ->findOrFail($reservationId);

//         if (!in_array(
//             $reservation->status,
//             ['active', 'partially_issued'],
//             true
//         )) {
//             throw new Exception("Reservation is not active");
//         }

//         $stock = $reservation->stock;

//         if (!$stock) {
//             throw new Exception("Stock not found for this reservation");
//         }

//         $remainingQty = (float) $reservation->remainingQty;

//         if ($remainingQty <= 0) {
//             throw new Exception("No remaining reserved quantity to release");
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Cost calculation
//         |--------------------------------------------------------------------------
//         |
//         | Example:
//         | Existing unit cost       = 33
//         | Additional overhead / kg = 6
//         | New released unit cost   = 39
//         |
//         */

//         $oldUnitCost = (float) ($stock->unitCost ?? 0);

//         $additionalOverheadCost = max(
//             0,
//             (float) $additionalOverheadCost
//         );

//         $newUnitCost = $oldUnitCost + $additionalOverheadCost;

//         /*
//         |--------------------------------------------------------------------------
//         | Release reserved quantity
//         |--------------------------------------------------------------------------
//         */

//         $stock->release($remainingQty);

//         /*
//         |--------------------------------------------------------------------------
//         | Update stock cost
//         |--------------------------------------------------------------------------
//         |
//         | You requested the stock unit price itself to become the new price.
//         |
//         */

//         if ($additionalOverheadCost > 0) {
//             $stock->unitCost = $newUnitCost;

//             /*
//              * Keep total stock value consistent with the new unit cost.
//              */
//             $stock->totalValue =
//                 (float) $stock->quantity * $newUnitCost;

//             /*
//              * If bookValue represents current stock value in your system,
//              * keep it synchronized as well.
//              */
//             $stock->bookValue =
//                 (float) $stock->quantity * $newUnitCost;

//             $stock->save();
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Store overhead on reservation
//         |--------------------------------------------------------------------------
//         */

//         $reservation->additionalOverheadCost =
//             $additionalOverheadCost;

//         $reservation->save();

//         /*
//         |--------------------------------------------------------------------------
//         | Cancel / close reservation
//         |--------------------------------------------------------------------------
//         */

//         $reservation->cancel(Auth::id(), false);

//         /*
//         |--------------------------------------------------------------------------
//         | Ledger
//         |--------------------------------------------------------------------------
//         */

//         $this->ledgerService->recordTransaction([
//             'referenceNo' => $reservation->documentNo . '-REL',

//             'productId' => $stock->productId,
//             'sectorId' => $stock->sectorId,
//             'companyId' => $stock->companyId,
//             'stockId' => $stock->id,

//             'transactionDate' => now(),
//             'transactionType' => 'unreserved',

//             'documentType' => $reservation->documentType,
//             'documentId' => $reservation->documentId,

//             'inQty' => $remainingQty,
//             'outQty' => 0,

//             'uomId' => $stock->uomId,

//             /*
//              * IMPORTANT:
//              * Ledger gets new released cost.
//              */
//             'unitCost' => $newUnitCost,

//             'totalCost' => $remainingQty * $newUnitCost,

//             'batchNo' => $stock->batchNo,
//             'lotNo' => $stock->lotNo,

//             'remarks' => $additionalOverheadCost > 0
//                 ? "Reservation released. Previous unit cost: {$oldUnitCost}, additional overhead/kg: {$additionalOverheadCost}, new unit cost: {$newUnitCost}"
//                 : 'Reservation released',

//             'createdBy' => Auth::id(),
//         ]);

//         return true;
//     });
// }

    /**
     * Reserve stock for orders
     */
    public function reserveStock(int $stockId, array $data): StockReservation
    {
        return DB::transaction(function () use ($stockId, $data) {
            // Lock the row so concurrent reservations can't both stamp a batch.
            $stock = Stock::lockForUpdate()->findOrFail($stockId);

            // Batchless stock gets a batch the first time it is reserved.
            $stock = $this->ensureBatch($stock);

            if (($stock->stockPool ?? Stock::POOL_AVAILABLE) !== Stock::POOL_AVAILABLE) {
                throw new Exception("Stock is not in the available pool and cannot be reserved.");
            }

            $qty = (float) $data['reservedQty'];

            if ($stock->getAvailableQty() < $qty) {
                throw new Exception(
                    "Insufficient stock available for reservation. Available: {$stock->availableQty}"
                );
            }

            $stock->reserve($qty);

            $documentType = $this->resolveDocumentType($data['documentType'] ?? null);

            return StockReservation::create([
                'stockId' => $stock->id,
                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,

                'documentType' => $documentType,
                'documentId' => $data['documentId'],
                'documentNo' => $data['documentNo'],

                'reservedQty' => $qty,
                'pendingQty' => $qty,
                'status' => 'active',

                'requiredDate' => $data['requiredDate'] ?? null,
                'remarks' => $data['remarks'] ?? null,
                'createdBy' => Auth::id(),
                'expiresAt' => $data['expiryDate'] ?? now()->addDays(7),
            ]);
        });
    }

    /**
     * Release stock reservation
     */
    public function releaseReservation(
        int $reservationId,
        float $additionalOverheadCost = 0
    ): bool {
        return DB::transaction(function () use (
            $reservationId,
            $additionalOverheadCost
        ) {
            $reservation = StockReservation::query()
                ->with('stock')
                ->lockForUpdate()
                ->findOrFail($reservationId);

            if (!in_array(
                $reservation->status,
                ['active', 'partially_issued'],
                true
            )) {
                throw new Exception("Reservation is not active");
            }

            $stock = $reservation->stock;

            if (!$stock) {
                throw new Exception("Stock not found for this reservation");
            }

            // Batchless stock gets a batch when its reservation is released.
            // Done before any quantity/cost change so the ledger row below
            // records the batch.
            $stock = $this->ensureBatch($stock);

            $remainingQty = (float) $reservation->remainingQty;

            if ($remainingQty <= 0) {
                throw new Exception("No remaining reserved quantity to release");
            }

            /*
            |--------------------------------------------------------------------------
            | Cost calculation
            |--------------------------------------------------------------------------
            |
            | Example:
            | Existing unit cost       = 33
            | Additional overhead / kg = 6
            | New released unit cost   = 39
            |
            */

            $oldUnitCost = (float) ($stock->unitCost ?? 0);

            $additionalOverheadCost = max(
                0,
                (float) $additionalOverheadCost
            );

            $newUnitCost = $oldUnitCost + $additionalOverheadCost;

            /*
            |--------------------------------------------------------------------------
            | Release reserved quantity
            |--------------------------------------------------------------------------
            */

            $stock->release($remainingQty);

            /*
            |--------------------------------------------------------------------------
            | Update stock cost
            |--------------------------------------------------------------------------
            |
            | You requested the stock unit price itself to become the new price.
            |
            */

            if ($additionalOverheadCost > 0) {
                $stock->unitCost = $newUnitCost;

                /*
                 * Keep total stock value consistent with the new unit cost.
                 */
                $stock->totalValue =
                    (float) $stock->quantity * $newUnitCost;

                /*
                 * If bookValue represents current stock value in your system,
                 * keep it synchronized as well.
                 */
                $stock->bookValue =
                    (float) $stock->quantity * $newUnitCost;

                $stock->save();
            }

            /*
            |--------------------------------------------------------------------------
            | Store overhead on reservation
            |--------------------------------------------------------------------------
            */

            $reservation->additionalOverheadCost =
                $additionalOverheadCost;

            $reservation->save();

            /*
            |--------------------------------------------------------------------------
            | Cancel / close reservation
            |--------------------------------------------------------------------------
            */

            $reservation->cancel(Auth::id(), false);

            /*
            |--------------------------------------------------------------------------
            | Ledger
            |--------------------------------------------------------------------------
            */

            $this->ledgerService->recordTransaction([
                'referenceNo' => $reservation->documentNo . '-REL',

                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,
                'companyId' => $stock->companyId,
                'stockId' => $stock->id,

                'transactionDate' => now(),
                'transactionType' => 'unreserved',

                'documentType' => $reservation->documentType,
                'documentId' => $reservation->documentId,

                'inQty' => $remainingQty,
                'outQty' => 0,

                'uomId' => $stock->uomId,

                /*
                 * IMPORTANT:
                 * Ledger gets new released cost.
                 */
                'unitCost' => $newUnitCost,

                'totalCost' => $remainingQty * $newUnitCost,

                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,

                'remarks' => $additionalOverheadCost > 0
                    ? "Reservation released. Previous unit cost: {$oldUnitCost}, additional overhead/kg: {$additionalOverheadCost}, new unit cost: {$newUnitCost}"
                    : 'Reservation released',

                'createdBy' => Auth::id(),
            ]);

            return true;
        });
    }

    /**
     * Get stock summary by product
     */
    public function getStockSummary(int $productId, ?array $sectorIds = null): array
    {
        $query = Stock::where('productId', $productId);

        if ($sectorIds !== null) {
            if (count($sectorIds) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sectorId', $sectorIds);
            }
        }

        $stocks = $query->get();
        $availablePoolStocks = $stocks->where('stockPool', Stock::POOL_AVAILABLE);

        return [
            'totalQuantity' => $stocks->sum('quantity'),
            'reservedQuantity' => $availablePoolStocks->sum('reservedQty'),
            'availableQuantity' => $availablePoolStocks->sum('availableQty'),
            'inCustodyQuantity' => $stocks->where('stockPool', Stock::POOL_IN_CUSTODY)->sum('quantity'),
            'inTransitQuantity' => $stocks->sum('inTransitQty'),
            'totalValue' => $stocks->sum('totalValue'),
            'averageCost' => $stocks->sum('quantity') > 0 
                ? $stocks->sum('totalValue') / $stocks->sum('quantity') 
                : 0,
            'batchCount' => $stocks->whereNotNull('batchNo')->unique('batchNo')->count(),
        ];
    }

    /**
     * Get stock aging report
     */
public function getStockAging(?int $productId = null, ?int $sectorId = null): array
    {
        $query = Stock::with(['product', 'sector']);

        if ($productId) {
            $query->where('productId', $productId);
        }

        if ($sectorId) {
            $query->where('sectorId', $sectorId);
        }

        $stocks = $query->get();

        return $stocks->map(function ($stock) {
            $daysInStock = $stock->created_at->diffInDays(now());
            
            return [
                'product' => $stock->product->productName ?? $stock->product->name,
                'productCode' => $stock->product->productId ?? $stock->product->sku,
                'sector' => $stock->sector->name,
                'batchNo' => $stock->batchNo,
                'quantity' => $stock->quantity,
                'value' => $stock->totalValue,
                'daysInStock' => $daysInStock,
                'category' => $this->getAgingCategory($daysInStock),
                'lastMovement' => $stock->lastMovementAt,
            ];
        })->toArray();
    }

    protected function getAgingCategory(int $days): string
    {
        if ($days <= 30) return '0-30 days';
        if ($days <= 60) return '31-60 days';
        if ($days <= 90) return '61-90 days';
        if ($days <= 180) return '91-180 days';
        return '180+ days';
    }

    /**
     * Check and auto-expire reservations
     */
    public function checkExpiredReservations(): int
    {
        $expiredCount = 0;

        $reservations = StockReservation::expired()->get();

        foreach ($reservations as $reservation) {
            if ($reservation->checkExpiry()) {
                $expiredCount++;
            }
        }

        return $expiredCount;
    }

    /**
     * Convert operational quantity to product base (stock) UOM when needed.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function resolveStockQuantityAndUom(array $data, float $quantity, string $usage = 'purchase'): array
    {
        if (isset($data['baseQuantity'])) {
            $data['quantity'] = (float) $data['baseQuantity'];
            if (!empty($data['productId'])) {
                $product = Product::find($data['productId']);
                $data['uomId'] = $product?->unitId ?? ($data['uomId'] ?? null);
            }

            return $data;
        }

        if (!empty($data['productId']) && !empty($data['uomId'])) {
            $converted = app(UnitConversionService::class)->convert(
                (int) $data['productId'],
                (int) $data['uomId'],
                $quantity,
                isset($data['vendorId']) ? (int) $data['vendorId'] : null,
                $usage
            );
            $data['quantity'] = $converted['baseQuantity'];
            $data['uomId'] = $converted['baseUomId'];
            $data['baseQuantity'] = $converted['baseQuantity'];
            $data['conversionFactor'] = $converted['conversionFactor'];
        }

        return $data;
    }


    private function resolveDocumentType(?string $documentType): ?string
{
    if (!$documentType) {
        return null;
    }

    return match ($documentType) {
        'SalesOrder'    => \App\Models\SalesOrder::class,
        'WorkOrder'     => \App\Models\WorkOrder::class,
        'MaterialIssue' => \App\Models\MaterialIssue::class,
        'Transfer'      => \App\Models\StockTransfer::class,

        // already-normalized values pass through
        \App\Models\SalesOrder::class,
        \App\Models\WorkOrder::class,
        \App\Models\MaterialIssue::class,
        \App\Models\StockTransfer::class => $documentType,

        default => throw ValidationException::withMessages([
            'documentType' => ["Unsupported document type: {$documentType}"],
        ]),
    };
}
}