<?php

namespace App\Services;

use App\Models\CreditNote;
use App\Models\GoodsReceiveNote;
use App\Models\QcFailedItem;
use App\Models\QcInspection;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\VendorReturn;
use App\Models\VendorReturnItem;
use Exception;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class VendorReturnService
{
    public function __construct(
        protected StockService $stockService,
        protected StockReturnDestinationService $returnDestinationService,
    ) {
    }

    /**
     * Create a draft vendor return from a QC inspection, including a line for failed quantity when available.
     */
    public function createFromQcInspection(QcInspection $inspection): VendorReturn
    {
        return DB::transaction(function () use ($inspection) {
            $inspection->loadMissing('purchaseOrder', 'grn', 'grnItem', 'purchaseOrderItem');

            $vendorId = $inspection->getAttribute('vendorId')
                ?? $inspection->purchaseOrder?->vendorId
                ?? $inspection->grn?->vendorId;

            if (! $vendorId) {
                throw ValidationException::withMessages([
                    'qcInspection' => ['Could not resolve vendor for this inspection (set vendor on PO/GRN or inspection).'],
                ]);
            }

            $vr = VendorReturn::query()->create([
                'returnNo' => VendorReturn::generateReturnNo(),
                'companyId' => $inspection->companyId,
                'sectorId' => $inspection->sectorId,
                'vendorId' => $vendorId,
                'qcInspectionId' => $inspection->id,
                'grnId' => $inspection->grnId,
                'poId' => $inspection->poId,
                'returnDate' => now()->toDateString(),
                'returnReason' => 'quality_issue',
                'createdBy' => auth()->id(),
            ]);

            $failedQty = max(0.0, (float) ($inspection->failedQty ?? 0));
            if ($failedQty > 0 && $inspection->productId) {
                $unitPrice = (float) (
                    $inspection->grnItem?->unitPrice
                    ?? $inspection->purchaseOrderItem?->unitPrice
                    ?? 0
                );

                $vr->items()->create([
                    'productId' => $inspection->productId,
                    'quantity' => $failedQty,
                    'uomId' => $inspection->uomId,
                    'uom' => $inspection->uom,
                    'grnItemId' => $inspection->grnItemId,
                    'poItemId' => $inspection->poItemId,
                    'unitPrice' => $unitPrice,
                    'totalValue' => $failedQty * $unitPrice,
                    'batchNo' => $inspection->batchNo,
                    'lotNo' => $inspection->lotNo,
                ]);
            }

            $vr->calculateTotals();

            if ($failedQty > 0 && $inspection->productId) {
                QcFailedItem::query()
                    ->where('qcInspectionId', $inspection->id)
                    ->where('productId', $inspection->productId)
                    ->whereNull('vendorReturnId')
                    ->where('status', QcFailedItem::STATUS_PENDING)
                    ->update([
                        'vendorReturnId' => $vr->id,
                        'status' => QcFailedItem::STATUS_RETURN_DRAFT,
                        'updatedBy' => auth()->id(),
                    ]);
            }

            return $vr->fresh(['items.product', 'vendor', 'sector', 'company']);
        });
    }

    public function createFromQcFailedItem(QcFailedItem $item, array $destination, array $payload = []): VendorReturn
    {
        return DB::transaction(function () use ($item, $destination, $payload) {
            $item->loadMissing('inspection', 'purchaseOrder', 'grnItem', 'purchaseOrderItem');

            $quantity = $item->remainingQty;
            $unitPrice = (float) ($item->unitCost ?? $item->grnItem?->unitPrice ?? $item->purchaseOrderItem?->unitPrice ?? 0);

            $vr = VendorReturn::query()->create([
                'returnNo' => VendorReturn::generateReturnNo(),
                'companyId' => $item->companyId,
                'sectorId' => $item->sectorId,
                'vendorId' => $item->vendorId,
                'qcInspectionId' => $item->qcInspectionId,
                'qcChunkLogId' => $item->qcChunkLogId,
                'grnId' => $item->inspection?->grnId,
                'poId' => $item->poId,
                'returnDate' => now()->toDateString(),
                'returnReason' => 'quality_issue',
                'expectedResolution' => $payload['expectedResolution'] ?? 'replacement',
                'replacementReceiveDestination' => $destination['returnDestination'],
                'replacementMainSectorId' => $destination['returnDestination'] === StockReturnDestinationService::DESTINATION_MAIN_STORE
                    ? $destination['returnSectorId']
                    : null,
                'description' => $payload['description'] ?? $payload['remarks'] ?? null,
                'createdBy' => auth()->id(),
            ]);

            $vr->items()->create([
                'productId' => $item->productId,
                'quantity' => $quantity,
                'uomId' => $item->uomId,
                'uom' => $item->uom,
                'grnItemId' => $item->grnItemId,
                'poItemId' => $item->poItemId,
                'unitPrice' => $unitPrice,
                'totalValue' => $quantity * $unitPrice,
                'batchNo' => $item->batchNo,
                'lotNo' => $item->lotNo,
            ]);

            $vr->calculateTotals();

            return $vr->fresh(['items.product', 'vendor', 'sector', 'company', 'qcInspection']);
        });
    }

    public function update(int $id, array $data): VendorReturn|false
    {
        $vr = VendorReturn::query()->find($id);
        if (! $vr) {
            return false;
        }

        if (isset($data['status'])) {
            $vr->status = $data['status'];
            $vr->save();
        }

        return $vr->fresh(['items', 'vendor']);
    }

    public function delete(int $id): bool
    {
        $vr = VendorReturn::query()->find($id);

        if (! $vr) {
            return false;
        }

        $vr->delete();

        return true;
    }

    public function submit(VendorReturn $return): VendorReturn
    {
        $return->update(['status' => 'pending_approval']);
        $this->syncLinkedQcFailedItems($return);

        return $return;
    }

    public function approve(VendorReturn $return, int $userId): VendorReturn
    {
        return DB::transaction(function () use ($return, $userId) {
            $this->deductStock($return->loadMissing('items'), $userId);
            $return->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);
            $this->syncLinkedQcFailedItems($return);

            return $return;
        });
    }

    public function ship(VendorReturn $return, array $shipmentData): VendorReturn
    {
        $return->update(array_merge($shipmentData, ['status' => 'shipped', 'shipmentDate' => now()]));
        $this->syncLinkedQcFailedItems($return);

        return $return;
    }

    public function markReceivedByVendor(VendorReturn $return): VendorReturn
    {
        $return->update(['status' => 'received_by_vendor', 'vendorReceivedDate' => now()]);
        $this->syncLinkedQcFailedItems($return);

        return $return;
    }

    public function resolveCreditNote(VendorReturn $return, CreditNote $creditNote): VendorReturn
    {
        $return->update([
            'creditNoteId' => $creditNote->id,
            'actualResolution' => 'credit_note',
            'status' => 'credit_received',
        ]);

        return $this->close($return);
    }

    public function resolveReplacement(VendorReturn $return, GoodsReceiveNote $grn): VendorReturn
    {
        $return->update([
            'actualResolution' => 'replacement',
            'status' => 'replacement_received',
            'replacementGrnId' => $grn->id,
        ]);

        return $this->close($return);
    }

    public function receiveReplacement(VendorReturn $return, array $payload, int $userId): VendorReturn
    {
        return DB::transaction(function () use ($return, $payload, $userId) {
            $return->loadMissing('items');

            if ($return->expectedResolution !== 'replacement') {
                throw ValidationException::withMessages([
                    'expectedResolution' => ['This vendor return is not configured for replacement receipt.'],
                ]);
            }

            if (! in_array($return->status, ['shipped', 'received_by_vendor', 'approved'], true)) {
                throw ValidationException::withMessages([
                    'status' => ['Replacement can only be received after the return is approved and shipped or acknowledged by the vendor.'],
                ]);
            }

            $destination = $this->returnDestinationService->resolveLineDestination(
                (int) $return->sectorId,
                [
                    'returnDestination' => $return->replacementReceiveDestination
                        ?? StockReturnDestinationService::DESTINATION_SOURCE_STORE,
                    'mainSectorId' => $return->replacementMainSectorId,
                ],
                $payload
            );

            foreach ($return->items as $item) {
                $quantity = (float) ($payload['quantity'] ?? $item->quantity);

                if ($quantity <= 0) {
                    continue;
                }

                $sourceKey = sprintf('vendor_return:%d:item:%d:replacement_in', $return->id, $item->id);

                if (StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
                    continue;
                }

                $this->stockService->addStock([
                    'productId' => $item->productId,
                    'sectorId' => $destination['returnSectorId'],
                    'companyId' => $return->companyId,
                    'batchNo' => $payload['batchNo'] ?? $item->batchNo,
                    'lotNo' => $payload['lotNo'] ?? $item->lotNo,
                    'quantity' => $quantity,
                    'uomId' => $this->resolveReturnItemUomId($return, $item),
                    'usage' => 'purchase',
                    'vendorId' => $return->vendorId,
                    'unitCost' => (float) ($item->unitPrice ?? 0),
                    'stockPool' => Stock::POOL_AVAILABLE,
                    'stockCondition' => Stock::CONDITION_GOOD,
                    'referenceNo' => $return->returnNo,
                    'sourceKey' => $sourceKey,
                    'transactionType' => 'vendor_return_replacement_in',
                    'documentType' => VendorReturn::class,
                    'documentId' => $return->id,
                    'vendorId' => $return->vendorId,
                    'transactionDate' => now(),
                    'createdBy' => $userId,
                    'remarks' => 'Replacement received from vendor',
                ]);
            }

            if (! empty($payload['replacementGrnId'])) {
                $return->replacementGrnId = (int) $payload['replacementGrnId'];
            }

            $return->update([
                'status' => 'replacement_received',
                'actualResolution' => 'replacement',
            ]);

            $this->syncLinkedQcFailedItems($return);

            return $this->close($return);
        });
    }

    public function close(VendorReturn $return): VendorReturn
    {
        $pendingResolutionStatuses = ['approved', 'shipped', 'received_by_vendor'];

        if (
            $return->expectedResolution === 'replacement'
            && in_array($return->status, $pendingResolutionStatuses, true)
        ) {
            throw ValidationException::withMessages([
                'status' => ['Receive replacement stock before closing this return.'],
            ]);
        }

        if (
            $return->expectedResolution === 'credit_note'
            && in_array($return->status, $pendingResolutionStatuses, true)
        ) {
            throw ValidationException::withMessages([
                'status' => ['Link a credit note before closing this return.'],
            ]);
        }

        $return->update(['status' => 'closed']);
        $this->updateVendorRating($return);
        $this->syncLinkedQcFailedItems($return);

        return $return;
    }

    public function cancel(VendorReturn $return): VendorReturn
    {
        return DB::transaction(function () use ($return) {
            $return->loadMissing('items');

            if ($this->usesQcFailedPool($return)) {
                $this->reverseQcFailedDeduction($return);
            }

            $return->update(['status' => 'cancelled']);
            $this->syncLinkedQcFailedItems($return);

            return $return;
        });
    }

    private function reverseQcFailedDeduction(VendorReturn $return): void
    {
        $userId = auth()->id() ?? $return->approvedBy ?? $return->createdBy ?? 1;

        foreach ($return->items as $item) {
            $deductKey = sprintf('vendor_return:%d:item:%d:deduct', $return->id, $item->id);

            if (! StockLedger::query()->where('sourceKey', $deductKey)->exists()) {
                continue;
            }

            $reversalKey = sprintf('vendor_return:%d:item:%d:deduct_reversal', $return->id, $item->id);

            if (StockLedger::query()->where('sourceKey', $reversalKey)->exists()) {
                continue;
            }

            $quantity = (float) $item->quantity;

            if ($quantity <= 0) {
                continue;
            }

            $this->stockService->addStock([
                'productId' => $item->productId,
                'sectorId' => $return->sectorId,
                'companyId' => $return->companyId,
                'batchNo' => $item->batchNo,
                'lotNo' => $item->lotNo,
                'quantity' => $quantity,
                'uomId' => $this->resolveReturnItemUomId($return, $item),
                'usage' => 'purchase',
                'vendorId' => $return->vendorId,
                'unitCost' => (float) ($item->unitPrice ?? 0),
                'stockPool' => Stock::POOL_QC_FAILED,
                'stockCondition' => Stock::CONDITION_GOOD,
                'status' => 'in_qc',
                'referenceNo' => $return->returnNo,
                'sourceKey' => $reversalKey,
                'transactionType' => 'return_out_reversal',
                'documentType' => VendorReturn::class,
                'documentId' => $return->id,
                'vendorId' => $return->vendorId,
                'transactionDate' => now(),
                'createdBy' => $userId,
                'remarks' => 'Vendor return cancelled — QC failed stock restored',
            ]);
        }
    }

    public function deductStock(VendorReturn $return, int $userId): void
    {
        foreach ($return->items as $item) {
            $quantity = (float) $item->quantity;

            if ($quantity <= 0) {
                continue;
            }

            $sourceKey = sprintf('vendor_return:%d:item:%d:deduct', $return->id, $item->id);

            if (StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
                continue;
            }

            $stock = $this->resolveStockForReturnItem($return, $item, $quantity);
            $poolLabel = $this->usesQcFailedPool($return) ? 'QC failed' : 'available';
            $uomId = $this->resolveReturnItemUomId($return, $item);

            $removePayload = [
                'stockId' => $stock->id,
                'quantity' => $quantity,
                'uomId' => $uomId,
                'usage' => 'purchase',
                'vendorId' => $return->vendorId,
                'referenceNo' => $return->returnNo,
                'sourceKey' => $sourceKey,
                'transactionType' => 'return_out',
                'documentType' => VendorReturn::class,
                'documentId' => $return->id,
                'transactionDate' => $return->returnDate ?? now(),
                'createdBy' => $userId,
                'lastMovementType' => 'vendor_return_out',
                'remarks' => $return->returnReason,
                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,
            ];

            if ((float) ($item->unitPrice ?? 0) > 0) {
                $removePayload['unitCost'] = (float) $item->unitPrice;
            }

            try {
                $this->stockService->removeStock($removePayload);
            } catch (QueryException $exception) {
                if ($this->isUniqueViolation($exception)) {
                    continue;
                }

                throw $exception;
            } catch (Exception $exception) {
                if (str_contains(strtolower($exception->getMessage()), 'insufficient')) {
                    throw ValidationException::withMessages([
                        'quantity' => ["Vendor return quantity cannot exceed {$poolLabel} sector stock."],
                    ]);
                }

                throw $exception;
            }

            // Per-serial registry: the serials on the returned stock left to
            // the vendor. The linked QC-failed item's serial list is the more
            // precise source when this return came from a QC failure.
            $serialSource = $this->usesQcFailedPool($return)
                ? ($this->findLinkedQcFailedItem($return, $item)?->serialNo ?? $stock->serialNo)
                : $stock->serialNo;
            if (!empty($serialSource)) {
                app(ProductSerialService::class)->transition(
                    (int) $item->productId,
                    (string) $serialSource,
                    \App\Models\ProductSerial::STATUS_VENDOR_RETURNED
                );
            }
        }
    }

    private function usesQcFailedPool(VendorReturn $return): bool
    {
        if (strcasecmp((string) $return->returnReason, 'quality_issue') === 0) {
            return true;
        }

        if ($return->qcChunkLogId) {
            return true;
        }

        if (QcFailedItem::query()->where('vendorReturnId', $return->id)->exists()) {
            return true;
        }

        if ($return->qcInspectionId) {
            return QcFailedItem::query()->where('qcInspectionId', $return->qcInspectionId)->exists();
        }

        return false;
    }

    private function resolveStockForReturnItem(VendorReturn $return, VendorReturnItem $item, float $quantity): Stock
    {
        $baseQty = $this->vendorReturnBaseQuantity($return, $item, $quantity);
        $usesQcFailed = $this->usesQcFailedPool($return);
        $primaryPool = $usesQcFailed ? Stock::POOL_QC_FAILED : Stock::POOL_AVAILABLE;
        $alternatePool = $usesQcFailed ? Stock::POOL_AVAILABLE : Stock::POOL_QC_FAILED;
        $primaryLabel = $primaryPool;
        $alternateLabel = $alternatePool;

        if ($usesQcFailed) {
            $failedItem = $this->findLinkedQcFailedItem($return, $item);

            if ($failedItem?->stockId) {
                $linkedStock = Stock::query()->lockForUpdate()->find($failedItem->stockId);

                if (! $linkedStock) {
                    throw ValidationException::withMessages([
                        'stock' => [sprintf(
                            'Linked QC failed stock (stockId=%d) was not found for productId=%d in sectorId=%d (pool=%s).',
                            (int) $failedItem->stockId,
                            (int) $item->productId,
                            (int) $return->sectorId,
                            $primaryLabel
                        )],
                    ]);
                }

                $available = $linkedStock->getAvailableQty();
                if ($available < $baseQty) {
                    throw ValidationException::withMessages([
                        'quantity' => [sprintf(
                            'Vendor return quantity cannot exceed QC failed sector stock (productId=%d, available=%.4f, required=%.4f).',
                            (int) $item->productId,
                            $available,
                            $baseQty
                        )],
                    ]);
                }

                return $linkedStock;
            }
        }

        $batchNo = $this->normalizeNullableString($item->batchNo);
        $lotNo = $this->normalizeNullableString($item->lotNo);

        $primaryResult = $this->findStockInPool($return, $item, $primaryPool, $batchNo, $lotNo, $baseQty);
        if ($primaryResult['stock'] instanceof Stock) {
            return $primaryResult['stock'];
        }

        $alternateResult = $this->findStockInPool($return, $item, $alternatePool, $batchNo, $lotNo, $baseQty);
        if ($alternateResult['stock'] instanceof Stock) {
            return $alternateResult['stock'];
        }

        if ($primaryResult['shortfall'] !== null) {
            throw ValidationException::withMessages([
                'quantity' => [sprintf(
                    'Vendor return quantity cannot exceed %s sector stock (productId=%d, available=%.4f, required=%.4f).',
                    $primaryLabel,
                    (int) $item->productId,
                    $primaryResult['shortfall'],
                    $baseQty
                )],
            ]);
        }

        if ($alternateResult['shortfall'] !== null) {
            throw ValidationException::withMessages([
                'quantity' => [sprintf(
                    'Vendor return quantity cannot exceed %s sector stock (productId=%d, available=%.4f, required=%.4f).',
                    $alternateLabel,
                    (int) $item->productId,
                    $alternateResult['shortfall'],
                    $baseQty
                )],
            ]);
        }

        throw ValidationException::withMessages([
            'stock' => [$this->stockNotFoundMessage(
                $return,
                $item,
                $primaryLabel,
                $batchNo,
                $lotNo,
                $alternateLabel,
                $primaryResult['nearestQty'] ?? $alternateResult['nearestQty'] ?? null
            )],
        ]);
    }

    /**
     * Match cascade within one pool: exact batch+lot → batch only → product/sector FIFO.
     *
     * @return array{stock: ?Stock, shortfall: ?float, nearestQty: ?float}
     */
    private function findStockInPool(
        VendorReturn $return,
        VendorReturnItem $item,
        string $stockPool,
        ?string $batchNo,
        ?string $lotNo,
        float $baseQty
    ): array {
        $baseQuery = Stock::query()
            ->where('companyId', $return->companyId)
            ->where('sectorId', $return->sectorId)
            ->where('productId', $item->productId)
            ->where('stockPool', $stockPool);

        $nearestQty = null;

        if ($batchNo !== null) {
            // 1) Exact batch + lot (when lot provided)
            $exactQuery = (clone $baseQuery)->where('batchNo', $batchNo);
            if ($lotNo !== null) {
                $exactQuery->where('lotNo', $lotNo);
            }

            $exact = $exactQuery->lockForUpdate()->first();
            if ($exact) {
                if ($exact->getAvailableQty() >= $baseQty) {
                    return ['stock' => $exact, 'shortfall' => null, 'nearestQty' => null];
                }

                return [
                    'stock' => null,
                    'shortfall' => $exact->getAvailableQty(),
                    'nearestQty' => $exact->getAvailableQty(),
                ];
            }

            // 2) Same batch, any lot (only when a lot was requested and exact missed)
            if ($lotNo !== null) {
                $batchOnly = (clone $baseQuery)
                    ->where('batchNo', $batchNo)
                    ->lockForUpdate()
                    ->orderByRaw('"expiryDate" ASC NULLS LAST')
                    ->orderBy('id')
                    ->get();

                if ($batchOnly->isNotEmpty()) {
                    $nearestQty = (float) $batchOnly->max(fn (Stock $row) => $row->getAvailableQty());
                    $match = $batchOnly->first(fn (Stock $row) => $row->getAvailableQty() >= $baseQty);
                    if ($match) {
                        return ['stock' => $match, 'shortfall' => null, 'nearestQty' => null];
                    }

                    return [
                        'stock' => null,
                        'shortfall' => $nearestQty,
                        'nearestQty' => $nearestQty,
                    ];
                }
            }
        }

        // 3) Product + sector FIFO in this pool (any batch/lot)
        $candidates = (clone $baseQuery)
            ->lockForUpdate()
            ->orderByRaw('"expiryDate" ASC NULLS LAST')
            ->orderBy('id')
            ->get();

        if ($candidates->isEmpty()) {
            return ['stock' => null, 'shortfall' => null, 'nearestQty' => $nearestQty];
        }

        $nearestQty = (float) $candidates->max(fn (Stock $row) => $row->getAvailableQty());
        $stock = $candidates->first(fn (Stock $candidate) => $candidate->getAvailableQty() >= $baseQty);

        if ($stock) {
            return ['stock' => $stock, 'shortfall' => null, 'nearestQty' => null];
        }

        return [
            'stock' => null,
            'shortfall' => $nearestQty,
            'nearestQty' => $nearestQty,
        ];
    }

    private function findLinkedQcFailedItem(VendorReturn $return, VendorReturnItem $item): ?QcFailedItem
    {
        $base = QcFailedItem::query()->where('productId', $item->productId);

        $scopes = [];

        if ($return->qcChunkLogId) {
            $scopes[] = fn ($q) => $q->where('qcChunkLogId', $return->qcChunkLogId);
        }

        $scopes[] = fn ($q) => $q->where('vendorReturnId', $return->id);

        if ($return->qcInspectionId) {
            $scopes[] = fn ($q) => $q->where('qcInspectionId', $return->qcInspectionId);
        }

        foreach ($scopes as $applyScope) {
            $withStock = $applyScope((clone $base)->whereNotNull('stockId'))->first();
            if ($withStock) {
                return $withStock;
            }
        }

        foreach ($scopes as $applyScope) {
            $any = $applyScope(clone $base)->first();
            if ($any) {
                return $any;
            }
        }

        return null;
    }

    private function stockNotFoundMessage(
        VendorReturn $return,
        VendorReturnItem $item,
        string $poolLabel,
        ?string $batchNo,
        ?string $lotNo,
        ?string $alsoCheckedPool = null,
        ?float $nearestQty = null
    ): string {
        $parts = [
            sprintf('Sector stock was not found for productId=%d', (int) $item->productId),
            sprintf('sectorId=%d', (int) $return->sectorId),
            sprintf('pool=%s', $poolLabel),
        ];

        if ($alsoCheckedPool !== null) {
            $parts[] = sprintf('alsoCheckedPool=%s', $alsoCheckedPool);
        }

        if ($batchNo !== null) {
            $parts[] = sprintf('batchNo=%s', $batchNo);
        }
        if ($lotNo !== null) {
            $parts[] = sprintf('lotNo=%s', $lotNo);
        }
        if ($nearestQty !== null) {
            $parts[] = sprintf('nearestPoolQty=%.4f', $nearestQty);
        }

        return implode(', ', $parts) . '.';
    }

    private function resolveReturnItemUomId(VendorReturn $return, VendorReturnItem $item): ?int
    {
        if ($item->uomId) {
            return (int) $item->uomId;
        }

        return app(UomResolverService::class)->resolveUomId(
            null,
            $item->uom ?? null,
            (int) $item->productId,
            (int) $return->companyId
        );
    }

    private function vendorReturnBaseQuantity(VendorReturn $return, VendorReturnItem $item, float $quantity): float
    {
        if ($quantity <= 0) {
            return 0.0;
        }

        $uomId = $this->resolveReturnItemUomId($return, $item);

        if (!$uomId) {
            return $quantity;
        }

        return (float) app(UnitConversionService::class)->operationalToBase(
            (int) $item->productId,
            $uomId,
            $quantity,
            'purchase',
            (int) $return->vendorId
        )['baseQuantity'];
    }

    private function syncLinkedQcFailedItems(VendorReturn $return): void
    {
        app(QcFailedItemService::class)->syncStatusFromVendorReturn($return->fresh());
    }

    private function normalizeNullableString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    private function isUniqueViolation(QueryException $exception): bool
    {
        $sqlState = (string) ($exception->errorInfo[0] ?? $exception->getCode());

        return in_array($sqlState, ['23505', '23000'], true)
            || str_contains(strtolower($exception->getMessage()), 'unique');
    }

    public function updateVendorRating(VendorReturn $return): void
    {
        // Reserved for future vendor scorecard integration (no `rating` column on vendors today).
    }

    public function getReturnsByVendor(int $vendorId): Collection
    {
        return VendorReturn::where('vendorId', $vendorId)->get();
    }

    public function getReturnAnalytics(array $filters): array
    {
        return [
            'total_returns' => VendorReturn::where($filters)->count(),
            'total_value' => VendorReturn::where($filters)->sum('totalValue'),
        ];
    }
}
