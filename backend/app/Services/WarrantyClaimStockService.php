<?php

namespace App\Services;

use App\Models\Stock;
use App\Models\WarrantyClaim;
use App\Models\WarrantyClaimItem;
use App\Models\WarrantyClaimReturnItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WarrantyClaimStockService
{
    public function __construct(
        protected StockPoolService $stockPoolService,
        protected StockReturnDestinationService $returnDestinationService
    ) {
    }

    public function syncItems(WarrantyClaim $claim, array $items): void
    {
        if ($claim->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Stock items can only be changed on draft claims.'],
            ]);
        }

        $claim->items()->delete();

        foreach ($items as $line) {
            $stock = Stock::query()->whereKey($line['stockId'])->firstOrFail();

            WarrantyClaimItem::query()->create([
                'warrantyClaimId' => $claim->id,
                'stockId' => $stock->id,
                'productId' => $stock->productId,
                'qty' => (float) ($line['qty'] ?? 1),
                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,
                'serialNo' => $stock->serialNo,
            ]);

            // Per-serial registry: serials pulled onto a warranty claim.
            if (!empty($stock->serialNo)) {
                app(ProductSerialService::class)->register((int) $stock->productId, (string) $stock->serialNo, [
                    'companyId' => $stock->companyId,
                    'sectorId' => $stock->sectorId,
                    'stockId' => $stock->id,
                    'stockCondition' => $stock->stockCondition,
                    'batchNo' => $stock->batchNo,
                    'lotNo' => $stock->lotNo,
                ]);
            }
        }
    }

    public function holdOnSubmit(WarrantyClaim $claim): void
    {
        DB::transaction(function () use ($claim) {
            foreach ($claim->items as $item) {
                $stock = Stock::query()->whereKey($item->stockId)->lockForUpdate()->firstOrFail();

                $holdStock = $this->stockPoolService->transferPool(
                    $stock,
                    (float) $item->qty,
                    Stock::POOL_WARRANTY_HOLD,
                    $stock->stockCondition ?? Stock::CONDITION_GOOD,
                    [
                        'referenceNo' => $claim->claimNo,
                        'documentType' => WarrantyClaim::class,
                        'documentId' => $claim->id,
                    ]
                );

                $item->update(['holdStockId' => $holdStock->id]);
            }
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function releaseHold(WarrantyClaim $claim, bool $returnToAvailable = true, array $payload = [], ?int $userId = null): void
    {
        if (!$returnToAvailable) {
            DB::transaction(function () use ($claim) {
                foreach ($claim->items as $item) {
                    if (!$item->holdStockId) {
                        continue;
                    }

                    $holdStock = Stock::query()->whereKey($item->holdStockId)->lockForUpdate()->first();
                    if (!$holdStock || (float) $holdStock->availableQty <= 0) {
                        continue;
                    }

                    $holdStock->deductQty((float) $item->qty);
                    $holdStock->save();
                    $item->update(['holdStockId' => null]);

                    // Per-serial registry: claim resolved without restock —
                    // the serialized units stay with the vendor.
                    if (!empty($item->serialNo)) {
                        app(ProductSerialService::class)->transition(
                            (int) $item->productId,
                            (string) $item->serialNo,
                            \App\Models\ProductSerial::STATUS_VENDOR_RETURNED
                        );
                    }
                }
            });

            return;
        }

        $claim->loadMissing(['items.stock', 'items.holdStock']);

        $defaults = [
            'returnDestination' => $payload['returnDestination'] ?? StockReturnDestinationService::DESTINATION_SOURCE_SECTOR,
            'mainSectorId' => $payload['mainSectorId'] ?? null,
        ];

        $linePayloads = collect($payload['items'] ?? [])->keyBy(fn ($line) => (int) ($line['id'] ?? 0));

        DB::transaction(function () use ($claim, $defaults, $linePayloads, $userId) {
            foreach ($claim->items as $item) {
                if (!$item->holdStockId) {
                    continue;
                }

                $holdStock = Stock::query()->whereKey($item->holdStockId)->lockForUpdate()->first();
                if (!$holdStock || (float) $holdStock->availableQty <= 0) {
                    continue;
                }

                $line = $linePayloads->get((int) $item->id, []);
                $returnQty = (float) ($line['returnQty'] ?? $item->qty);

                if ($returnQty <= 0 || $returnQty > (float) $item->qty) {
                    throw ValidationException::withMessages([
                        'returnQty' => ["Invalid return quantity for warranty claim item #{$item->id}."],
                    ]);
                }

                $sourceSectorId = (int) $holdStock->sectorId;
                $resolved = $this->returnDestinationService->resolveLineDestination(
                    
                    $sourceSectorId,
                    $defaults,
                    $line
                );

                // Two-condition model: stock released back into the available
                // pool is always 'good' — 'used' only exists while custodied
                // (in_custody pool), regardless of the hold row's condition.
                $stockCondition = Stock::CONDITION_GOOD;

                $this->returnDestinationService->releaseFromPoolToAvailable(
                    $holdStock,
                    $returnQty,
                    $resolved['returnSectorId'],
                    $stockCondition,
                    [
                        'referenceNo' => $claim->claimNo,
                        'documentType' => WarrantyClaim::class,
                        'documentId' => $claim->id,
                    ]
                );

                if ($userId) {
                    WarrantyClaimReturnItem::query()->create([
                        'warrantyClaimId' => $claim->id,
                        'warrantyClaimItemId' => $item->id,
                        'returnQty' => $returnQty,
                        'returnSectorId' => $resolved['returnSectorId'],
                        'returnDestination' => $resolved['returnDestination'],
                        'stockCondition' => $stockCondition,
                        'returnedBy' => $userId,
                        'returnedAt' => now(),
                        'remarks' => $line['remarks'] ?? null,
                    ]);
                }

                $item->update(['holdStockId' => null]);
            }
        });
    }

    public function getReturnHistory(WarrantyClaim $claim)
    {
        return WarrantyClaimReturnItem::query()
            ->where('warrantyClaimId', $claim->id)
            ->with(['warrantyClaimItem.product', 'returnSector', 'returnedByUser'])
            ->orderByDesc('returnedAt')
            ->get();
    }
}
