<?php

namespace App\Services;

use App\Models\Stock;
use App\Models\StockLedger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockPoolService
{
    public function findOrCreatePoolRow(Stock $source, string $toPool, ?string $toCondition = null): Stock
    {
        $condition = $toCondition ?? $source->stockCondition ?? Stock::CONDITION_GOOD;
        $batchNo = $source->batchNo !== '' ? $source->batchNo : null;
        $lotNo = $source->lotNo !== '' ? $source->lotNo : null;

        $stock = Stock::query()
            ->where('companyId', $source->companyId)
            ->where('productId', $source->productId)
            ->where('sectorId', $source->sectorId)
            ->where('batchNo', $batchNo)
            ->where('lotNo', $lotNo)
            ->where('stockCondition', $condition)
            ->where('stockPool', $toPool)
            ->lockForUpdate()
            ->first();

        if ($stock) {
            // A pool row may have been created by an older flow with the
            // wrong status. Keep the display/status consistent with the
            // authoritative stockPool value.
            $expectedStatus = match ($toPool) {
                Stock::POOL_AVAILABLE => 'available',
                Stock::POOL_QUARANTINE => 'quarantine',
                Stock::POOL_QC_FAILED => 'in_qc',
                Stock::POOL_IN_CUSTODY => 'reserved',
                default => $stock->status,
            };

            if ($expectedStatus && $stock->status !== $expectedStatus) {
                $stock->status = $expectedStatus;
                $stock->save();
            }

            return $stock;
        }

        return Stock::query()->create([
            'productId' => $source->productId,
            'sectorId' => $source->sectorId,
            'companyId' => $source->companyId,
            'batchNo' => $batchNo,
            'lotNo' => $lotNo,
            'serialNo' => $source->serialNo,
            'manufactureDate' => $source->manufactureDate,
            'expiryDate' => $source->expiryDate,
            'uomId' => $source->uomId,
            'quantity' => 0,
            'reservedQty' => 0,
            'availableQty' => 0,
            'unitCost' => $source->unitCost,
            'totalValue' => 0,
            'status' => match ($toPool) {
                Stock::POOL_AVAILABLE => 'available',
                Stock::POOL_QUARANTINE => 'quarantine',
                Stock::POOL_QC_FAILED => 'in_qc',
                Stock::POOL_IN_CUSTODY => 'reserved',
                default => 'available',
            },
            'stockCondition' => $condition,
            'stockPool' => $toPool,
            'acquiredAt' => $source->acquiredAt,
            'originalUnitCost' => $source->originalUnitCost ?? $source->unitCost,
            'bookValue' => 0,
        ]);
    }

    public function transferPool(
        Stock $from,
        float $qty,
        string $toPool,
        ?string $toCondition = null,
        array $ledgerMeta = []
    ): Stock {
        if ($qty <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Transfer quantity must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($from, $qty, $toPool, $toCondition, $ledgerMeta) {
            $from = Stock::query()->whereKey($from->id)->lockForUpdate()->firstOrFail();

            if ($from->getAvailableQty() < $qty) {
                throw ValidationException::withMessages([
                    'quantity' => ["Insufficient stock. Available: {$from->getAvailableQty()}, Required: {$qty}"],
                ]);
            }

            $unitCost = (float) ($from->unitCost ?? 0);
            $valueMoved = $qty * $unitCost;
            $bookPerUnit = $from->quantity > 0
                ? (float) ($from->bookValue ?? $from->totalValue) / (float) $from->quantity
                : $unitCost;
            $bookMoved = $bookPerUnit * $qty;

            $from->deductQty($qty);
            $from->status = match ($from->stockPool) {
                Stock::POOL_AVAILABLE => 'available',
                Stock::POOL_QUARANTINE => 'quarantine',
                Stock::POOL_QC_FAILED => 'in_qc',
                Stock::POOL_IN_CUSTODY => 'reserved',
                default => $from->status,
            };
            $from->totalValue = max(0, (float) $from->totalValue - $valueMoved);
            if ($from->bookValue !== null) {
                $from->bookValue = max(0, (float) $from->bookValue - $bookMoved);
            }
            $from->save();

            $to = $this->findOrCreatePoolRow($from, $toPool, $toCondition);
            $to->addQty($qty, $unitCost);
            $to->status = match ($toPool) {
                Stock::POOL_AVAILABLE => 'available',
                Stock::POOL_QUARANTINE => 'quarantine',
                Stock::POOL_QC_FAILED => 'in_qc',
                Stock::POOL_IN_CUSTODY => 'reserved',
                default => $to->status,
            };
            if ($to->bookValue === null) {
                $to->bookValue = $bookMoved;
            } else {
                $to->bookValue = (float) $to->bookValue + $bookMoved;
            }
            if (!$to->acquiredAt && $from->acquiredAt) {
                $to->acquiredAt = $from->acquiredAt;
            }
            if (!$to->originalUnitCost) {
                $to->originalUnitCost = $from->originalUnitCost ?? $from->unitCost;
            }
            $to->lastMovementAt = now();
            $to->lastMovementType = $ledgerMeta['transactionType'] ?? 'pool_transfer';
            $to->save();

            // Per-serial registry: the source row's serials moved with the
            // quantity into this pool row (same semantics as the serialNo
            // blob copy on pool rows) — repoint them even when the pool row
            // pre-existed and the observer didn't see a serial change.
            if (!empty($from->serialNo)) {
                app(ProductSerialService::class)->syncListToStock($to, (string) $from->serialNo);
            }

            $referenceNo = $ledgerMeta['referenceNo'] ?? 'POOL-' . $from->id . '-' . now()->format('YmdHis');
            $documentType = $ledgerMeta['documentType'] ?? null;
            $documentId = $ledgerMeta['documentId'] ?? null;
            $outType = $ledgerMeta['transactionTypeOut'] ?? 'transfer_out';
            $inType  = $ledgerMeta['transactionTypeIn'] ?? 'transfer_in';

            StockLedger::record(array_merge([
                'referenceNo' => $referenceNo,
                'transactionType' => $outType,
                'productId' => $from->productId,
                'sectorId' => $from->sectorId,
                'companyId' => $from->companyId,
                'stockId' => $from->id,
                'transactionDate' => now()->toDateString(),
                'inQty' => 0,
                'outQty' => $qty,
                'unitCost' => $unitCost,
                'documentType' => $documentType,
                'documentId' => $documentId,
            ], $ledgerMeta));

            StockLedger::record(array_merge([
                'referenceNo' => $referenceNo,
                'transactionType' => $inType,
                'productId' => $to->productId,
                'sectorId' => $to->sectorId,
                'companyId' => $to->companyId,
                'stockId' => $to->id,
                'transactionDate' => now()->toDateString(),
                'inQty' => $qty,
                'outQty' => 0,
                'unitCost' => $unitCost,
                'documentType' => $documentType,
                'documentId' => $documentId,
            ], $ledgerMeta));

            return $to->fresh();
        });
    }

    /**
     * Credit quantity into a target pool using an existing stock row as the identity template.
     * Used when quantity already left the available pool (e.g. vehicle custody) and should
     * enter quarantine without another available-pool deduction.
     */
    public function addToPool(
        Stock $source,
        float $qty,
        string $toPool,
        ?string $toCondition = null,
        array $ledgerMeta = []
    ): Stock {
        if ($qty <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($source, $qty, $toPool, $toCondition, $ledgerMeta) {
            $source = Stock::query()->whereKey($source->id)->lockForUpdate()->firstOrFail();
            $unitCost = (float) ($source->unitCost ?? 0);
            $to = $this->findOrCreatePoolRow($source, $toPool, $toCondition);
            $to->addQty($qty, $unitCost);
            $to->status = match ($toPool) {
                Stock::POOL_AVAILABLE => 'available',
                Stock::POOL_QUARANTINE => 'quarantine',
                Stock::POOL_QC_FAILED => 'in_qc',
                Stock::POOL_IN_CUSTODY => 'reserved',
                default => $to->status,
            };
            if ($to->bookValue === null) {
                $to->bookValue = $qty * $unitCost;
            } else {
                $to->bookValue = (float) $to->bookValue + ($qty * $unitCost);
            }
            if (!$to->acquiredAt && $source->acquiredAt) {
                $to->acquiredAt = $source->acquiredAt;
            }
            if (!$to->originalUnitCost) {
                $to->originalUnitCost = $source->originalUnitCost ?? $source->unitCost;
            }
            $to->lastMovementAt = now();
            $to->lastMovementType = $ledgerMeta['transactionType'] ?? 'pool_credit';
            $to->save();

            // Per-serial registry: serials move with the credited quantity —
            // same hook as transferPool for pre-existing pool rows.
            if (!empty($source->serialNo)) {
                app(ProductSerialService::class)->syncListToStock($to, (string) $source->serialNo);
            }

            $referenceNo = $ledgerMeta['referenceNo'] ?? 'POOL-IN-' . $to->id . '-' . now()->format('YmdHis');

            StockLedger::record(array_merge([
                'referenceNo' => $referenceNo,
                'transactionType' => $ledgerMeta['transactionType'] ?? 'transfer_in',
                'productId' => $to->productId,
                'sectorId' => $to->sectorId,
                'companyId' => $to->companyId,
                'stockId' => $to->id,
                'transactionDate' => now()->toDateString(),
                'inQty' => $qty,
                'outQty' => 0,
                'unitCost' => $unitCost,
                'documentType' => $ledgerMeta['documentType'] ?? null,
                'documentId' => $ledgerMeta['documentId'] ?? null,
            ], $ledgerMeta));

            return $to->fresh();
        });
    }

    public function addToAvailablePool(array $data): Stock
    {
        // `used` stock can never enter the available pool — it only exists
        // while custodied (in_custody) behind a custody assignment. Reject it
        // here so callers see a readable error instead of SQLSTATE 23514 from
        // stocks_used_requires_in_custody_chk.
        if (($data['stockCondition'] ?? Stock::CONDITION_GOOD) === Stock::CONDITION_USED) {
            throw ValidationException::withMessages([
                'stockCondition' => [
                    "'used' stock cannot enter the available pool; it must land 'in_custody' behind a custody assignment.",
                ],
            ]);
        }

        $batchNo = isset($data['batchNo']) && $data['batchNo'] !== '' ? $data['batchNo'] : null;
        $lotNo = isset($data['lotNo']) && $data['lotNo'] !== '' ? $data['lotNo'] : null;

        $stock = Stock::query()
            ->where('productId', $data['productId'])
            ->where('sectorId', $data['sectorId'])
            ->where('companyId', $data['companyId'])
            ->where('batchNo', $batchNo)
            ->where('lotNo', $lotNo)
            ->where('stockCondition', $data['stockCondition'] ?? Stock::CONDITION_GOOD)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->lockForUpdate()
            ->first();

        if (!$stock) {
            $stock = Stock::query()->create([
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
                'status' => 'available',
                'stockCondition' => $data['stockCondition'] ?? Stock::CONDITION_GOOD,
                'stockPool' => Stock::POOL_AVAILABLE,
                'acquiredAt' => $data['acquiredAt'] ?? now()->toDateString(),
                'originalUnitCost' => $data['originalUnitCost'] ?? $data['unitCost'] ?? 0,
                'bookValue' => 0,
            ]);
        }

        $qty = (float) ($data['quantity'] ?? 0);
        $unitCost = (float) ($data['unitCost'] ?? $stock->unitCost ?? 0);

        if (!$stock->acquiredAt) {
            $stock->acquiredAt = $data['acquiredAt'] ?? now()->toDateString();
        }
        if (!$stock->originalUnitCost) {
            $stock->originalUnitCost = $unitCost;
        }

        $stock->addQty($qty, $unitCost);
        $stock->bookValue = (float) ($stock->bookValue ?? 0) + ($qty * $unitCost);
        $stock->save();

        // Per-serial registry: explode the serial list carried by this
        // landing write — matches the StockService::addStock hook.
        if (!empty($data['serialNo'])) {
            app(ProductSerialService::class)->syncListToStock($stock, (string) $data['serialNo']);
        }

        return $stock->fresh();
    }
}
