<?php

namespace App\Services;

use App\Models\MaterialIssue;
use App\Models\MaterialIssueItem;
use App\Models\MaterialReturn;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\StockLedger;
use App\Services\Integration\TransportVehicleEnsureService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustodyService
{
    public function __construct(
        protected StockService $stockService,
        protected StockPoolService $stockPoolService,
        protected TransportVehicleEnsureService $transportEnsureService
    ) {
    }

    // public function assign(array $data): StockCustodyAssignment
    // {
    //     return DB::transaction(function () use ($data) {
    //         $qty = (float) ($data['assignedQty'] ?? $data['quantity'] ?? 0);
    //         if ($qty <= 0) {
    //             throw ValidationException::withMessages(['assignedQty' => ['Quantity must be greater than zero.']]);
    //         }

    //         $stock = Stock::query()->whereKey($data['stockId'])->lockForUpdate()->firstOrFail();
    //         $stock->loadMissing('product');
    //         $skipDeduction = (bool) ($data['skipStockDeduction'] ?? false);
    //         // Hybrid default: move good available → sector used available, then custody that used row.
    //         $hybridSectorUsed = (bool) ($data['hybridSectorUsed'] ?? !$skipDeduction);
    //         $uomId = isset($data['uomId']) && is_numeric($data['uomId']) ? (int) $data['uomId'] : null;

    //         if (!$uomId && $stock->product?->unitId) {
    //             $uomId = (int) $stock->product->unitId;
    //         }
    //         $baseQty = $qty;

    //         if ($uomId && $stock->productId) {
    //             $baseQty = (float) app(UnitConversionService::class)->operationalToBase(
    //                 (int) $stock->productId,
    //                 $uomId,
    //                 $qty,
    //                 'issue'
    //             )['baseQuantity'];
    //         }

    //         $custodyStock = $stock;

    //         if (!$skipDeduction && $hybridSectorUsed) {
    //             if (($stock->stockCondition ?? Stock::CONDITION_GOOD) !== Stock::CONDITION_GOOD
    //                 || ($stock->stockPool ?? Stock::POOL_AVAILABLE) !== Stock::POOL_AVAILABLE
    //             ) {
    //                 throw ValidationException::withMessages([
    //                     'stockId' => ['Entity assignment requires a good available stock row.'],
    //                 ]);
    //             }

    //             if ($stock->getAvailableQty() < $baseQty) {
    //                 throw ValidationException::withMessages([
    //                     'assignedQty' => ['Insufficient available stock for custody assignment.'],
    //                 ]);
    //             }

    //             $removePayload = [
    //                 'stockId' => $stock->id,
    //                 'quantity' => $qty,
    //                 'transactionType' => 'issue',
    //                 'referenceNo' => $data['referenceNo'] ?? 'CUSTODY-' . now()->format('YmdHis'),
    //                 'documentType' => $data['sourceDocumentType'] ?? StockCustodyAssignment::class,
    //                 'documentId' => $data['sourceDocumentId'] ?? null,
    //                 'usage' => 'issue',
    //                 'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
    //             ];

    //             if ($uomId) {
    //                 $removePayload['uomId'] = $uomId;
    //             } else {
    //                 $removePayload['quantity'] = $baseQty;
    //             }

    //             $this->stockService->removeStock($removePayload);

    //             $usedPayload = [
    //                 'productId' => $stock->productId,
    //                 'sectorId' => $stock->sectorId,
    //                 'companyId' => $stock->companyId,
    //                 'quantity' => $baseQty,
    //                 'unitCost' => (float) ($stock->unitCost ?? 0),
    //                 'batchNo' => $stock->batchNo,
    //                 'lotNo' => $stock->lotNo,
    //                 'serialNo' => $stock->serialNo,
    //                 'stockCondition' => Stock::CONDITION_USED,
    //                 'stockPool' => Stock::POOL_AVAILABLE,
    //                 'transactionType' => 'return_in',
    //                 'referenceNo' => $data['referenceNo'] ?? 'CUSTODY-USED-' . now()->format('YmdHis'),
    //                 'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
    //                 'usage' => 'issue',
    //             ];

    //             $custodyStock = $this->stockService->addStock($usedPayload);
    //         } elseif (!$skipDeduction) {
    //             if ($stock->getAvailableQty() < $baseQty) {
    //                 throw ValidationException::withMessages([
    //                     'assignedQty' => ['Insufficient available stock for custody assignment.'],
    //                 ]);
    //             }

    //             $removePayload = [
    //                 'stockId' => $stock->id,
    //                 'quantity' => $qty,
    //                 'transactionType' => 'issue',
    //                 'referenceNo' => $data['referenceNo'] ?? 'CUSTODY-' . now()->format('YmdHis'),
    //                 'documentType' => $data['sourceDocumentType'] ?? StockCustodyAssignment::class,
    //                 'documentId' => $data['sourceDocumentId'] ?? null,
    //                 'usage' => 'issue',
    //                 'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
    //             ];

    //             if ($uomId) {
    //                 $removePayload['uomId'] = $uomId;
    //             } else {
    //                 $removePayload['quantity'] = $baseQty;
    //             }

    //             $this->stockService->removeStock($removePayload);
    //         }

    //         $bookPerUnit = (float) ($data['unitCost'] ?? $custodyStock->unitCost ?? 0);

    //         return StockCustodyAssignment::query()->create([
    //             'companyId' => $data['companyId'] ?? $custodyStock->companyId,
    //             'custodyType' => $data['custodyType'],
    //             'custodyHolderId' => $data['custodyHolderId'],
    //             'productId' => $custodyStock->productId,
    //             'sectorId' => $custodyStock->sectorId,
    //             'stockId' => $custodyStock->id,
    //             'batchNo' => $custodyStock->batchNo,
    //             'lotNo' => $custodyStock->lotNo,
    //             'serialNo' => $custodyStock->serialNo,
    //             'assignedQty' => $qty,
    //             'returnedQty' => 0,
    //             'uomId' => $uomId,
    //             'unitCost' => (float) $custodyStock->unitCost,
    //             'bookValue' => $bookPerUnit * $qty,
    //             'stockCondition' => $custodyStock->stockCondition ?? Stock::CONDITION_USED,
    //             'status' => 'active',
    //             'assignedAt' => $data['assignedAt'] ?? now(),
    //             'expectedReturnAt' => $data['expectedReturnAt'] ?? null,
    //             'sourceDocumentType' => $data['sourceDocumentType'] ?? null,
    //             'sourceDocumentId' => $data['sourceDocumentId'] ?? null,
    //             'assignedBy' => $data['assignedBy'],
    //             'remarks' => $data['remarks'] ?? null,
    //         ]);
    //     });
    // }

    /**
     * Record previously unrecorded entity belongings: credit sector used available
     * (no good-stock deduction), then open custody on that used row.
     */
    // public function recordUnrecordedEntityStock(array $data): StockCustodyAssignment
    // {
    //     return DB::transaction(function () use ($data) {
    //         $qty = (float) ($data['assignedQty'] ?? $data['quantity'] ?? 0);
    //         if ($qty <= 0) {
    //             throw ValidationException::withMessages(['assignedQty' => ['Quantity must be greater than zero.']]);
    //         }

    //         $sectorId = (int) ($data['sectorId'] ?? 0);
    //         $productId = (int) ($data['productId'] ?? 0);
    //         if ($sectorId <= 0 || $productId <= 0) {
    //             throw ValidationException::withMessages([
    //                 'sectorId' => ['sectorId and productId are required.'],
    //             ]);
    //         }

    //         $companyId = (int) ($data['companyId'] ?? 0);
    //         if ($companyId <= 0) {
    //             $companyId = (int) (\App\Models\Sector::query()->whereKey($sectorId)->value('companyId') ?? 0);
    //         }
    //         if ($companyId <= 0) {
    //             throw ValidationException::withMessages([
    //                 'sectorId' => ['The selected sector is not linked to a company.'],
    //             ]);
    //         }

    //         $uomId = isset($data['uomId']) && is_numeric($data['uomId']) ? (int) $data['uomId'] : null;
    //         $baseQty = $qty;
    //         if ($uomId) {
    //             $baseQty = (float) app(UnitConversionService::class)->operationalToBase(
    //                 $productId,
    //                 $uomId,
    //                 $qty,
    //                 'issue'
    //             )['baseQuantity'];
    //         }

    //         $batchNo = isset($data['batchNo']) && $data['batchNo'] !== ''
    //             ? (string) $data['batchNo']
    //             : null;

    //         $usedStock = $this->stockService->addStock([
    //             'productId' => $productId,
    //             'sectorId' => $sectorId,
    //             'companyId' => $companyId,
    //             'quantity' => $baseQty,
    //             'unitCost' => (float) ($data['unitCost'] ?? 0),
    //             'batchNo' => $batchNo,
    //             'lotNo' => $data['lotNo'] ?? null,
    //             'serialNo' => $data['serialNo'] ?? null,
    //             'stockCondition' => Stock::CONDITION_USED,
    //             'stockPool' => Stock::POOL_AVAILABLE,
    //             'transactionType' => 'adjustment_in',
    //             'referenceNo' => $data['referenceNo'] ?? 'ENTITY-RECORD-' . now()->format('YmdHis'),
    //             'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
    //             'usage' => 'issue',
    //         ]);

    //         return $this->assign([
    //             'companyId' => $companyId,
    //             'custodyType' => $data['custodyType'],
    //             'custodyHolderId' => $data['custodyHolderId'],
    //             'stockId' => $usedStock->id,
    //             'assignedQty' => $qty,
    //             'uomId' => $uomId,
    //             'assignedBy' => $data['assignedBy'],
    //             'remarks' => $data['remarks'] ?? 'Recorded unrecorded entity stock',
    //             'expectedReturnAt' => $data['expectedReturnAt'] ?? null,
    //             'sourceDocumentType' => $data['sourceDocumentType'] ?? null,
    //             'sourceDocumentId' => $data['sourceDocumentId'] ?? null,
    //             'skipStockDeduction' => true,
    //             'hybridSectorUsed' => false,
    //         ]);
    //     });
    // }

    public function assign(array $data): StockCustodyAssignment
    {
        return DB::transaction(function () use ($data) {
            $qty = (float) ($data['assignedQty'] ?? $data['quantity'] ?? 0);
            if ($qty <= 0) {
                throw ValidationException::withMessages(['assignedQty' => ['Quantity must be greater than zero.']]);
            }

            $stock = Stock::query()->whereKey($data['stockId'])->lockForUpdate()->first();
            if (! $stock) {
                if (Stock::withTrashed()->whereKey($data['stockId'])->exists()) {
                    throw ValidationException::withMessages([
                        'stockId' => ['The selected stock row has been removed and cannot be used for a custody assignment.'],
                    ]);
                }
                throw ValidationException::withMessages([
                    'stockId' => ['No matching stock row found for the custody assignment.'],
                ]);
            }
            $stock->loadMissing('product');
            $skipDeduction = (bool) ($data['skipStockDeduction'] ?? false);
            // 'hybridSectorUsed' is still accepted for backward compatibility
            // but no longer changes behavior — deduction always parks stock in
            // the used/in_custody pool.
            $uomId = isset($data['uomId']) && is_numeric($data['uomId']) ? (int) $data['uomId'] : null;

            if (!$uomId && $stock->product?->unitId) {
                $uomId = (int) $stock->product->unitId;
            }
            $baseQty = $qty;

            if ($uomId && $stock->productId) {
                $baseQty = (float) app(UnitConversionService::class)->operationalToBase(
                    (int) $stock->productId,
                    $uomId,
                    $qty,
                    'issue'
                )['baseQuantity'];
            }

            $custodyStock = $stock;

            if (!$skipDeduction) {
                // Source must be good + available: `used` stock is always
                // custodied and must be returned to stock (good) before it can
                // be assigned again.
                if (($stock->stockPool ?? Stock::POOL_AVAILABLE) !== Stock::POOL_AVAILABLE
                    || ($stock->stockCondition ?? Stock::CONDITION_GOOD) !== Stock::CONDITION_GOOD
                ) {
                    throw ValidationException::withMessages([
                        'stockId' => ['Entity assignment requires a good available stock row. Used (custodied) stock must be returned to stock first.'],
                    ]);
                }

                if ($stock->getAvailableQty() < $baseQty) {
                    throw ValidationException::withMessages([
                        'assignedQty' => ['Insufficient available stock for custody assignment.'],
                    ]);
                }

                $removePayload = [
                    'stockId' => $stock->id,
                    'quantity' => $qty,
                    'transactionType' => 'custody_out',
                    'referenceNo' => $data['referenceNo'] ?? 'CUSTODY-' . now()->format('YmdHis'),
                    'documentType' => $data['sourceDocumentType'] ?? StockCustodyAssignment::class,
                    'documentId' => $data['sourceDocumentId'] ?? null,
                    'usage' => 'issue',
                    'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
                ];

                if ($uomId) {
                    $removePayload['uomId'] = $uomId;
                } else {
                    $removePayload['quantity'] = $baseQty;
                }

                $this->stockService->removeStock($removePayload);

                $usedPayload = [
                    'productId' => $stock->productId,
                    'sectorId' => $stock->sectorId,
                    'companyId' => $stock->companyId,
                    'quantity' => $baseQty,
                    'unitCost' => (float) ($stock->unitCost ?? 0),
                    'batchNo' => $stock->batchNo,
                    'lotNo' => $stock->lotNo,
                    'serialNo' => $stock->serialNo,
                    'stockCondition' => Stock::CONDITION_USED,
                    'stockPool' => Stock::POOL_IN_CUSTODY,
                    'status' => 'reserved',
                    'transactionType' => 'custody_in',
                    'referenceNo' => $data['referenceNo'] ?? 'CUSTODY-USED-' . now()->format('YmdHis'),
                    'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
                    'usage' => 'issue',
                ];

                $custodyStock = $this->stockService->addStock($usedPayload);
            } elseif (($stock->stockPool ?? null) !== Stock::POOL_IN_CUSTODY) {
                // skipStockDeduction on a row that still sits in a live pool
                // (legacy same-sector used reuse, holder transfer, backfill):
                // move the assigned quantity into the in_custody pool so the
                // row stops counting as available stock.
                if (!in_array($stock->stockPool ?? null, [Stock::POOL_AVAILABLE], true)) {
                    throw ValidationException::withMessages([
                        'stockId' => ['Only available or in-custody stock rows can back a custody assignment.'],
                    ]);
                }

                if ($stock->getAvailableQty() < $baseQty) {
                    throw ValidationException::withMessages([
                        'assignedQty' => ['Insufficient available stock for custody assignment.'],
                    ]);
                }

                $custodyStock = $this->stockPoolService->transferPool(
                    $stock,
                    $baseQty,
                    Stock::POOL_IN_CUSTODY,
                    Stock::CONDITION_USED,
                    [
                        'referenceNo' => $data['referenceNo'] ?? 'CUSTODY-' . now()->format('YmdHis'),
                        'documentType' => $data['sourceDocumentType'] ?? StockCustodyAssignment::class,
                        'documentId' => $data['sourceDocumentId'] ?? null,
                        'transactionTypeOut' => 'custody_out',
                        'transactionTypeIn' => 'custody_in',
                        'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
                    ]
                );
            }

            // Fallback price resolution if cost is 0
            $bookPerUnit = (float) ($data['unitCost'] ?? $custodyStock->unitCost ?? 0);
            if ($bookPerUnit <= 0 && $custodyStock->product) {
                $bookPerUnit = (float) (
                    $custodyStock->product->purchasePrice
                    ?? $custodyStock->product->basePrice
                    ?? $custodyStock->product->price
                    ?? $custodyStock->product->lastPurchasePrice
                    ?? 0
                );
            }

            $assignment = StockCustodyAssignment::query()->create([
                'companyId' => $data['companyId'] ?? $custodyStock->companyId,
                'custodyType' => $data['custodyType'],
                'custodyHolderId' => $data['custodyHolderId'],
                'productId' => $custodyStock->productId,
                'sectorId' => $custodyStock->sectorId,
                'stockId' => $custodyStock->id,
                'batchNo' => $custodyStock->batchNo,
                'lotNo' => $custodyStock->lotNo,
                'serialNo' => $custodyStock->serialNo,
                'assignedQty' => $qty,
                'returnedQty' => 0,
                'uomId' => $uomId,
                'unitCost' => $bookPerUnit, // Saves resolved unitCost instead of 0
                'bookValue' => $bookPerUnit * $qty,
                'stockCondition' => $custodyStock->stockCondition ?? Stock::CONDITION_USED,
                'status' => 'active',
                'assignedAt' => $data['assignedAt'] ?? now(),
                'expectedReturnAt' => $data['expectedReturnAt'] ?? null,
                'sourceDocumentType' => $data['sourceDocumentType'] ?? null,
                'sourceDocumentId' => $data['sourceDocumentId'] ?? null,
                'assignedBy' => $data['assignedBy'],
                'remarks' => $data['remarks'] ?? null,
            ]);

            // Per-serial registry: custody-held serials (location/status were
            // already pointed at the in_custody stock row by the stock sync).
            if (!empty($custodyStock->serialNo)) {
                app(ProductSerialService::class)->register((int) $custodyStock->productId, (string) $custodyStock->serialNo, [
                    'companyId' => $assignment->companyId,
                    'sectorId' => $custodyStock->sectorId,
                    'stockId' => $custodyStock->id,
                    'stockCondition' => $custodyStock->stockCondition,
                    'batchNo' => $custodyStock->batchNo,
                    'lotNo' => $custodyStock->lotNo,
                    'status' => \App\Models\ProductSerial::STATUS_IN_CUSTODY,
                ]);
            }

            return $assignment;
        });
    }

    public function recordUnrecordedEntityStock(array $data): StockCustodyAssignment
    {
        return DB::transaction(function () use ($data) {
            $qty = (float) ($data['assignedQty'] ?? $data['quantity'] ?? 0);
            if ($qty <= 0) {
                throw ValidationException::withMessages(['assignedQty' => ['Quantity must be greater than zero.']]);
            }

            $sectorId = (int) ($data['sectorId'] ?? 0);
            $productId = (int) ($data['productId'] ?? 0);
            if ($sectorId <= 0 || $productId <= 0) {
                throw ValidationException::withMessages([
                    'sectorId' => ['sectorId and productId are required.'],
                ]);
            }

            $companyId = (int) ($data['companyId'] ?? 0);
            if ($companyId <= 0) {
                $companyId = (int) (\App\Models\Sector::query()->whereKey($sectorId)->value('companyId') ?? 0);
            }
            if ($companyId <= 0) {
                throw ValidationException::withMessages([
                    'sectorId' => ['The selected sector is not linked to a company.'],
                ]);
            }

            // The opening balance for a holder+product may only be settled
            // once: if any non-deleted assignment was ever booked — even one
            // that is now fully returned or drained — re-recording would
            // double-count belongings that already entered the books.
            // $holderIds = ($data['custodyType'] ?? null) === 'vehicle'
            //     ? $this->transportEnsureService->custodyHolderIds((int) $data['custodyHolderId'], $companyId)
            //     : [(int) $data['custodyHolderId']];

            // $hasPriorCustody = StockCustodyAssignment::query()
            //     ->where('companyId', $companyId)
            //     ->where('custodyType', $data['custodyType'])
            //     ->whereIn('custodyHolderId', $holderIds)
            //     ->where('productId', $productId)
            //     ->exists();

            // if ($hasPriorCustody) {
            //     throw ValidationException::withMessages([
            //         'productId' => ['Custody for this product on this entity was already recorded and later settled — the opening balance cannot be re-recorded.'],
            //     ]);
            // }

            $uomId = isset($data['uomId']) && is_numeric($data['uomId']) ? (int) $data['uomId'] : null;
            $baseQty = $qty;
            if ($uomId) {
                $baseQty = (float) app(UnitConversionService::class)->operationalToBase(
                    $productId,
                    $uomId,
                    $qty,
                    'issue'
                )['baseQuantity'];
            }

            $batchNo = isset($data['batchNo']) && $data['batchNo'] !== ''
                ? (string) $data['batchNo']
                : null;

            // Resolve unit cost from input or master product catalog
            $unitCost = (float) ($data['unitCost'] ?? 0);
            if ($unitCost <= 0) {
                $product = \App\Models\Product::query()->find($productId);
                if ($product) {
                    $unitCost = (float) (
                        $product->unitCost
                        ?? $product->unit_cost
                        ?? $product->lastPurchasePrice
                        ?? $product->last_purchase_price
                        ?? $product->averageCost
                        ?? $product->average_cost
                        ?? 0
                    );
                }
            }

            $usedStock = $this->stockService->addStock([
                'productId' => $productId,
                'sectorId' => $sectorId,
                'companyId' => $companyId,
                'quantity' => $baseQty,
                'unitCost' => $unitCost,
                'batchNo' => $batchNo,
                'lotNo' => $data['lotNo'] ?? null,
                'serialNo' => $data['serialNo'] ?? null,
                'stockCondition' => Stock::CONDITION_USED,
                'stockPool' => Stock::POOL_IN_CUSTODY,
                'status' => 'reserved',
                'transactionType' => 'custody_in',
                'referenceNo' => $data['referenceNo'] ?? 'ENTITY-RECORD-' . now()->format('YmdHis'),
                'createdBy' => $data['assignedBy'] ?? $data['createdBy'] ?? null,
                'usage' => 'issue',
            ]);

            return $this->assign([
                'companyId' => $companyId,
                'custodyType' => $data['custodyType'],
                'custodyHolderId' => $data['custodyHolderId'],
                'stockId' => $usedStock->id,
                'assignedQty' => $qty,
                'uomId' => $uomId,
                'unitCost' => $unitCost,
                'assignedBy' => $data['assignedBy'],
                'remarks' => $data['remarks'] ?? 'Recorded unrecorded entity stock',
                'expectedReturnAt' => $data['expectedReturnAt'] ?? null,
                'sourceDocumentType' => $data['sourceDocumentType'] ?? null,
                'sourceDocumentId' => $data['sourceDocumentId'] ?? null,
                'skipStockDeduction' => true,
                'hybridSectorUsed' => false,
            ]);
        });
    }

    public function update(StockCustodyAssignment $assignment, array $data): StockCustodyAssignment
    {
        $assignment->update(collect($data)->only([
            'expectedReturnAt', 'remarks',
        ])->filter(fn ($v) => $v !== null)->all());

        return $assignment->fresh();
    }

    public function returnQty(
        StockCustodyAssignment $assignment,
        float $qty,
        ?int $returnSectorId,
        int $userId,
        bool $skipStockCredit = false,
        ?string $returnCondition = null,
        ?string $returnPool = null
    ): StockCustodyAssignment {
        if ($qty <= 0 || $qty > $assignment->balanceQty()) {
            throw ValidationException::withMessages([
                'returnQty' => ['Invalid return quantity.'],
            ]);
        }

        return DB::transaction(function () use ($assignment, $qty, $returnSectorId, $userId, $skipStockCredit, $returnCondition, $returnPool) {
            $sectorId = $returnSectorId ?? $assignment->sectorId;

            if (!$skipStockCredit) {
                $custodyStock = $assignment->stockId
                    ? Stock::query()->whereKey($assignment->stockId)->lockForUpdate()->first()
                    : null;

                if ($custodyStock && $custodyStock->stockPool === Stock::POOL_IN_CUSTODY) {
                    // Move the returned quantity out of the in_custody pool and
                    // back into the sector's available stock.
                    $uomId = $this->resolveAssignmentUomId($assignment);
                    $baseQty = $qty;
                    if ($uomId) {
                        $baseQty = (float) app(UnitConversionService::class)->operationalToBase(
                            (int) $assignment->productId,
                            $uomId,
                            $qty,
                            'issue'
                        )['baseQuantity'];
                    }

                    // Custody returns are always `good`; physically damaged or
                    // unusable items land in the quarantine pool instead of the
                    // available pool (inspection decides via $returnPool).
                    $toCondition = $returnCondition ?? Stock::CONDITION_GOOD;
                    $toPool = $returnPool ?? Stock::POOL_AVAILABLE;
                    $inType = $toPool === Stock::POOL_QUARANTINE ? 'quarantine_in' : 'return_in';
                    $referenceNo = 'CUSTODY-RET-' . $assignment->id;

                    if ((int) $custodyStock->sectorId === (int) $sectorId) {
                        $this->stockPoolService->transferPool(
                            $custodyStock,
                            $baseQty,
                            $toPool,
                            $toCondition,
                            [
                                'referenceNo' => $referenceNo,
                                'documentType' => StockCustodyAssignment::class,
                                'documentId' => $assignment->id,
                                'transactionTypeOut' => 'custody_out',
                                'transactionTypeIn' => $inType,
                                'createdBy' => $userId,
                            ]
                        );
                    } else {
                        $this->stockService->removeStock([
                            'stockId' => $custodyStock->id,
                            'quantity' => $baseQty,
                            'transactionType' => 'custody_out',
                            'referenceNo' => $referenceNo,
                            'documentType' => StockCustodyAssignment::class,
                            'documentId' => $assignment->id,
                            'createdBy' => $userId,
                            'usage' => 'issue',
                        ]);

                        $restockPayload = [
                            'productId' => $assignment->productId,
                            'sectorId' => $sectorId,
                            'companyId' => $assignment->companyId,
                            'quantity' => $qty,
                            'unitCost' => (float) $assignment->unitCost,
                            'batchNo' => $assignment->batchNo,
                            'lotNo' => $assignment->lotNo,
                            'serialNo' => $custodyStock->serialNo ?? $assignment->serialNo,
                            'stockCondition' => $toCondition,
                            'stockPool' => $toPool,
                            'transactionType' => $inType,
                            'referenceNo' => $referenceNo,
                            'createdBy' => $userId,
                            'usage' => 'issue',
                        ];

                        if ($uomId) {
                            $restockPayload['uomId'] = $uomId;
                        }

                        $this->stockService->addStock($restockPayload);
                    }
                }
                // Legacy rows (custody backed by a used/available row, or a
                // missing backing row) already have the quantity sitting in the
                // available pool — crediting again would double-count it.
            }

            $assignment->returnedQty = (float) $assignment->returnedQty + $qty;
            $assignment->status = $assignment->balanceQty() <= 0 ? 'returned' : 'partially_returned';
            if ($assignment->balanceQty() <= 0) {
                $assignment->returnedAt = now();
            }
            $assignment->save();

            return $assignment->fresh(['product', 'sector']);
        });
    }

    public function transferHolder(StockCustodyAssignment $assignment, string $newType, int $newHolderId, ?int $userId = null): StockCustodyAssignment
    {
        $qty = $assignment->balanceQty();
        if ($qty <= 0) {
            throw ValidationException::withMessages(['status' => ['No active quantity to transfer.']]);
        }

        $userId = $userId ?? (int) $assignment->assignedBy;

        return DB::transaction(function () use ($assignment, $newType, $newHolderId, $userId, $qty) {
            // Custody may only change holder through a real return: the stock
            // leaves custody (used -> good + available) and is immediately
            // re-assigned to the new holder (good -> used + in_custody).
            $this->returnQty(
                $assignment,
                $qty,
                (int) $assignment->sectorId,
                $userId,
                skipStockCredit: false,
                returnCondition: Stock::CONDITION_GOOD,
                returnPool: Stock::POOL_AVAILABLE
            );

            // The returned quantity now sits on the good + available row that
            // shares the custody row's identity (product/sector/batch/lot).
            $goodRow = Stock::query()
                ->where('companyId', $assignment->companyId)
                ->where('productId', $assignment->productId)
                ->where('sectorId', $assignment->sectorId)
                ->where('batchNo', $assignment->batchNo !== '' ? $assignment->batchNo : null)
                ->where('lotNo', $assignment->lotNo !== '' ? $assignment->lotNo : null)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->lockForUpdate()
                ->first();

            if (!$goodRow || $goodRow->getAvailableQty() <= 0) {
                throw ValidationException::withMessages([
                    'stockId' => ['The returned stock row could not be located for re-assignment.'],
                ]);
            }

            $transferPayload = [
                'companyId' => $assignment->companyId,
                'custodyType' => $newType,
                'custodyHolderId' => $newHolderId,
                'stockId' => $goodRow->id,
                'assignedQty' => $qty,
                'unitCost' => (float) $assignment->unitCost,
                'assignedBy' => $userId,
                'remarks' => 'Holder transfer from assignment #' . $assignment->id,
                'sourceDocumentType' => StockCustodyAssignment::class,
                'sourceDocumentId' => $assignment->id,
            ];

            $uomId = $this->resolveAssignmentUomId($assignment);
            if ($uomId) {
                $transferPayload['uomId'] = $uomId;
            }

            return $this->assign($transferPayload);
        });
    }

    private function resolveAssignmentUomId(StockCustodyAssignment $assignment): ?int
    {
        if ($assignment->sourceDocumentType === MaterialIssue::class && $assignment->sourceDocumentId) {
            $issueItemQuery = MaterialIssueItem::query()
                ->where('issueId', $assignment->sourceDocumentId)
                ->where('productId', $assignment->productId);

            if ($assignment->stockId) {
                $issueItemQuery->where('stockId', $assignment->stockId);
            }

            $issueItem = $issueItemQuery->orderByDesc('id')->first();

            if ($issueItem?->uomId) {
                return (int) $issueItem->uomId;
            }
        }

        if ($assignment->uomId) {
            return (int) $assignment->uomId;
        }

        $assignment->loadMissing('product');

        return $assignment->product?->unitId ? (int) $assignment->product->unitId : null;
    }

    public function assignFromMaterialIssue(MaterialIssue $issue, int $userId): void
    {
        if ($issue->issueType !== 'employee' || !$issue->requestedBy) {
            return;
        }

        foreach ($issue->items as $item) {
            if ((float) $item->issuedQty <= 0) {
                continue;
            }

            $this->assign([
                'companyId' => $issue->companyId,
                'custodyType' => 'user',
                'custodyHolderId' => $issue->requestedBy,
                'stockId' => $item->stockId,
                'assignedQty' => (float) $item->issuedQty,
                'uomId' => $item->uomId,
                'unitCost' => (float) ($item->unitCost ?? 0),
                'assignedBy' => $userId,
                'sourceDocumentType' => MaterialIssue::class,
                'sourceDocumentId' => $issue->id,
                'referenceNo' => $issue->issueNo,
                'skipStockDeduction' => true,
            ]);
        }
    }

    public function returnFromMaterialReturn(MaterialReturn $materialReturn, int $userId): void
    {
        $issue = $materialReturn->originalIssue;
        if (!$issue) {
            return;
        }

        $materialReturn->loadMissing(['items.issueItem']);

        foreach ($materialReturn->items as $returnItem) {
            $acceptedQty = (float) $returnItem->acceptedQty;
            if ($acceptedQty <= 0) {
                continue;
            }

            $assignment = StockCustodyAssignment::query()
                ->where('sourceDocumentType', MaterialIssue::class)
                ->where('sourceDocumentId', $issue->id)
                ->where('productId', $returnItem->productId)
                ->whereIn('status', ['active', 'partially_returned'])
                ->orderBy('id')
                ->lockForUpdate()
                ->first();

            if (!$assignment) {
                continue;
            }

            $this->returnQty(
                $assignment,
                min($acceptedQty, $assignment->balanceQty()),
                $materialReturn->sectorId,
                $userId,
                skipStockCredit: true
            );
        }
    }

    /**
     * Called after a stock row is reduced by an adjustment. If that row is an
     * in_custody row, reduce the matching custody line(s) so holders' balances
     * (Vehicle Stock / User Stock) stay in step with stock.
     * Does NOT touch stock: the caller has already reduced it.
     *
     * @return float  qty that could not be matched to a custody line
     */
    public function reduceForStockAdjustment(
        Stock $stock,
        float $qty,
        ?int $userId = null,
        ?string $referenceNo = null,
        ?int $assignmentId = null
    ): float {
        if ($qty <= 0 || ($stock->stockPool ?? null) !== Stock::POOL_IN_CUSTODY) {
            return 0.0;
        }

        return DB::transaction(function () use ($stock, $qty, $referenceNo, $assignmentId) {
            $lines = StockCustodyAssignment::query()
                ->where('stockId', $stock->id)
                ->whereIn('status', ['active', 'partially_returned'])
                ->when($assignmentId, fn ($q) => $q->whereKey($assignmentId))
                ->orderByDesc('id')          // newest line first
                ->lockForUpdate()
                ->get();

            $remaining = $qty;

            foreach ($lines as $line) {
                if ($remaining <= 0) {
                    break;
                }

                $take = min($remaining, (float) $line->balanceQty());
                if ($take <= 0) {
                    continue;
                }

                $line->assignedQty = (float) $line->assignedQty - $take;
                $line->bookValue = (float) $line->unitCost * (float) $line->assignedQty;
                $line->remarks = trim(($line->remarks ? $line->remarks . ' | ' : '')
                    . "Reduced {$take} by stock adjustment" . ($referenceNo ? " {$referenceNo}" : ''));

                if ($line->balanceQty() <= 0) {
                    $line->status = 'returned';
                    $line->returnedAt = $line->returnedAt ?? now();
                }

                $line->save();
                $remaining -= $take;
            }

            if ($remaining > 0) {
                \Log::warning('Stock adjustment exceeded custody balance', [
                    'stockId' => $stock->id, 'unmatchedQty' => $remaining, 'ref' => $referenceNo,
                ]);
            }

            return $remaining;
        });
    }

}
