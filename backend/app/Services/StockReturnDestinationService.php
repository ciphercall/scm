<?php

namespace App\Services;

use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockLedger;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class StockReturnDestinationService
{
    public const DESTINATION_SOURCE_STORE = 'source_sector';

    public const DESTINATION_MAIN_STORE = 'main_inventory';

    public function __construct(
        protected StockPoolService $stockPoolService
    ) {
    }

    /**
     * Get all approved Main Stores.
     */
    public function listMainStores(): Collection
    {
        return Sector::query()
            ->where('storeType', 'Main Store')
            ->where('status', 'approved')
            ->orderBy('name')
            ->get([
                'id',
                'name',
                'storeType',
            ]);
    }

    /**
     * Resolve destination sector.
     */
    public function resolveDestinationSector(
        int $sourceSectorId,
        string $destination,
        ?int $mainSectorId = null
    ): int {
        if ($destination === self::DESTINATION_SOURCE_STORE) {
            return $sourceSectorId;
        }

        if ($destination !== self::DESTINATION_MAIN_STORE) {
            throw ValidationException::withMessages([
                'returnDestination' => [
                    'Return destination must be source_store or main_store.',
                ],
            ]);
        }

        $mainStores = $this->listMainStores();

        if ($mainStores->isEmpty()) {
            throw ValidationException::withMessages([
                'returnDestination' => [
                    'No approved main store is configured.',
                ],
            ]);
        }

        if ($mainSectorId !== null) {
            $selected = $mainStores->firstWhere(
                'id',
                (int) $mainSectorId
            );

            if (!$selected) {
                throw ValidationException::withMessages([
                    'mainSectorId' => [
                        'The selected main store is invalid.',
                    ],
                ]);
            }

            return (int) $selected->id;
        }

        if ($mainStores->count() > 1) {
            throw ValidationException::withMessages([
                'mainSectorId' => [
                    'Please select a main store.',
                ],
            ]);
        }

        return (int) $mainStores->first()->id;
    }

    /**
     * Resolve per-line destination.
     */
    public function resolveLineDestination(
        int $sourceSectorId,
        array $defaults,
        array $line = []
    ): array {
        $destination =
            $line['returnDestination']
            ?? $defaults['returnDestination']
            ?? self::DESTINATION_SOURCE_STORE;

        $mainSectorId = array_key_exists('mainSectorId', $line)
            ? ($line['mainSectorId'] !== null
                ? (int) $line['mainSectorId']
                : null)
            : ($defaults['mainSectorId'] ?? null);

        $returnSectorId = $this->resolveDestinationSector(
            $sourceSectorId,
            $destination,
            $mainSectorId
        );

        return [
            'returnDestination' => $destination,
            'mainSectorId' => $mainSectorId,
            'returnSectorId' => $returnSectorId,
        ];
    }

    /**
     * Build metadata for frontend picker.
     */
    public function buildMeta(int $sourceSectorId): array
    {
        $sourceSector = Sector::query()->findOrFail($sourceSectorId);

        $mainStores = $this->listMainStores();

        return [
            'sourceSector' => [
                'id' => (int) $sourceSector->id,
                'name' => $sourceSector->name,
                'storeType' => $sourceSector->storeType,
            ],

            'mainStores' => $mainStores
                ->map(fn (Sector $store) => [
                    'id' => (int) $store->id,
                    'name' => $store->name,
                    'storeType' => $store->storeType,
                ])
                ->values()
                ->all(),
        ];
    }

    /**
     * Move stock from pool to destination store.
     */
    public function releaseFromPoolToAvailable(
        Stock $fromPoolRow,
        float $qty,
        int $destinationSectorId,
        string $stockCondition,
        array $ledgerMeta = []
    ): Stock {
        if ($qty <= 0) {
            throw ValidationException::withMessages([
                'returnQty' => [
                    'Return quantity must be greater than zero.',
                ],
            ]);
        }

        // Two-condition model: 'used' stock only ever exists while custodied
        // (stockPool = in_custody). Anything released into the available pool
        // lands as 'good', regardless of the condition the caller passed in.
        $stockCondition = Stock::CONDITION_GOOD;

        if ((int) $fromPoolRow->sectorId === (int) $destinationSectorId) {
            return $this->stockPoolService->transferPool(
                $fromPoolRow,
                $qty,
                Stock::POOL_AVAILABLE,
                $stockCondition,
                $ledgerMeta
            );
        }

        $from = Stock::query()
            ->whereKey($fromPoolRow->id)
            ->lockForUpdate()
            ->firstOrFail();

        if ($from->getAvailableQty() < $qty) {
            throw ValidationException::withMessages([
                'quantity' => [
                    "Insufficient stock. Available: {$from->getAvailableQty()}, Required: {$qty}",
                ],
            ]);
        }

        $unitCost = (float) ($from->unitCost ?? 0);

        $valueMoved = $qty * $unitCost;

        $bookPerUnit = $from->quantity > 0
            ? (float) ($from->bookValue ?? $from->totalValue)
                / (float) $from->quantity
            : $unitCost;

        $bookMoved = $bookPerUnit * $qty;

        $from->deductQty($qty);

        $from->totalValue = max(
            0,
            (float) $from->totalValue - $valueMoved
        );

        if ($from->bookValue !== null) {
            $from->bookValue = max(
                0,
                (float) $from->bookValue - $bookMoved
            );
        }

        $from->save();

        $referenceNo =
            $ledgerMeta['referenceNo']
            ?? 'RETURN-' . $from->id . '-' . now()->format('YmdHis');

        $documentType = $ledgerMeta['documentType'] ?? null;
        $documentId = $ledgerMeta['documentId'] ?? null;
        $transactionDate =
            $ledgerMeta['transactionDate']
            ?? now()->toDateString();

        StockLedger::record([
            'referenceNo' => $referenceNo,
            'transactionType' => $ledgerMeta['transactionTypeOut'] ?? 'transfer_out',
            'productId' => $from->productId,
            'sectorId' => $from->sectorId,
            'companyId' => $from->companyId,
            'stockId' => $from->id,
            'transactionDate' => $transactionDate,
            'inQty' => 0,
            'outQty' => $qty,
            'unitCost' => $unitCost,
            'documentType' => $documentType,
            'documentId' => $documentId,
        ]);

        $destStock = $this->stockPoolService->addToAvailablePool([
            'productId' => $from->productId,
            'sectorId' => $destinationSectorId,
            'companyId' => $from->companyId,
            'quantity' => $qty,
            'unitCost' => $unitCost,
            'batchNo' => $from->batchNo,
            'lotNo' => $from->lotNo,
            'serialNo' => $from->serialNo,
            'manufactureDate' => $from->manufactureDate,
            'expiryDate' => $from->expiryDate,
            'uom' => $from->uom,
            'stockCondition' => $stockCondition,
            'acquiredAt' => $from->acquiredAt,
            'originalUnitCost' => $from->originalUnitCost ?? $unitCost,
        ]);

        StockLedger::record([
            'referenceNo' => $referenceNo,
            'transactionType' => $ledgerMeta['transactionTypeIn'] ?? 'return_in',
            'productId' => $from->productId,
            'sectorId' => $destinationSectorId,
            'companyId' => $from->companyId,
            'stockId' => $destStock->id,
            'transactionDate' => $transactionDate,
            'inQty' => $qty,
            'outQty' => 0,
            'unitCost' => $unitCost,
            'documentType' => $documentType,
            'documentId' => $documentId,
        ]);

        return $destStock->fresh();
    }
}