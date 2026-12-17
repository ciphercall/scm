<?php

namespace App\Services;

use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Models\WorkOrderStock;
use App\Models\WorkOrderStockMovement;
use App\Models\ProductionOutput;
use App\Models\ProductionByproduct;
use App\Models\ProductionWastage;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\Company;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Exception;

class ProductionService
{
    private const OUTPUT_STATUS_DRAFT = 'draft';
    private const OUTPUT_STATUS_POSTED = 'posted';
    private const OUTPUT_STATUS_CANCELLED = 'cancelled';
    private const OUTPUT_STATUS_REVERSED = 'reversed';

    private $stockService;

    public function __construct(
        StockService $stockService,
        private WorkOrderLocalStockService $localStockService
    ) {
        $this->stockService = $stockService;
    }

    //  OUTPUT MANAGEMENT
   
    public function recordOutput(WorkOrder $wo, array $data): ProductionOutput
    {
        $this->assertWorkOrderCanAcceptOutput($wo);

        return DB::transaction(function () use ($wo, $data) {
            $payload = $this->prepareOutputPayload($wo, $data);

            $payload['outputNo'] = $this->generateOutputNo();
            $payload['status'] = self::OUTPUT_STATUS_DRAFT;
            $payload['producedBy'] = auth()->id() ?? $data['producedBy'] ?? 1;
            $payload['createdBy'] = auth()->id() ?? $data['createdBy'] ?? 1;

            // Draft creation intentionally has NO stock/material/work-order side effects.
            return ProductionOutput::create($payload)
                ->fresh(['workOrder', 'product', 'sector', 'destinationSector']);
        });
    }

    /**
     * Update a production output while it is still draft.
     * Posted/cancelled outputs are immutable.
     */
    public function updateDraft(
        ProductionOutput $output,
        WorkOrder $wo,
        array $data
    ): ProductionOutput {
        return DB::transaction(function () use ($output, $wo, $data) {
            $lockedOutput = ProductionOutput::query()
                ->lockForUpdate()
                ->findOrFail($output->id);

            if ($lockedOutput->status !== self::OUTPUT_STATUS_DRAFT) {
                throw new Exception('Only draft production outputs can be edited.');
            }

            $this->assertWorkOrderCanAcceptOutput($wo);

            $payload = $this->prepareOutputPayload(
                $wo,
                $data,
                $lockedOutput
            );

            $payload['updatedBy'] = auth()->id() ?? $lockedOutput->updatedBy;

            // Never allow status/output number to be changed through edit.
            unset($payload['status'], $payload['outputNo'], $payload['createdBy']);

            $lockedOutput->update($payload);

            return $lockedOutput->fresh([
                'workOrder',
                'product',
                'sector',
                'destinationSector',
            ]);
        });
    }

    /**
     * Finalize a draft production output.
     *
     * This is the ONLY place where production output affects:
     * - raw-material consumption
     * - finished-goods stock
     * - production cost
     * - work-order progress/cost
     */
public function postOutput(ProductionOutput $output): ProductionOutput
{
    /*
    |--------------------------------------------------------------------------
    | Complete production posting transaction first
    |--------------------------------------------------------------------------
    */
    $postedOutput = DB::transaction(function () use ($output) {

        $lockedOutput = ProductionOutput::query()
            ->lockForUpdate()
            ->findOrFail($output->id);

        if ($lockedOutput->status !== self::OUTPUT_STATUS_DRAFT) {
            throw new Exception(
                'Only draft production outputs can be posted.'
            );
        }

        $wo = WorkOrder::query()
            ->lockForUpdate()
            ->findOrFail($lockedOutput->workOrderId);

        $this->assertWorkOrderCanAcceptOutput($wo);

        /*
        |--------------------------------------------------------------------------
        | Posting requires local material stock to be ready
        |--------------------------------------------------------------------------
        */
        $this->localStockService
            ->assertReadyForOutput($wo);

        /*
        |--------------------------------------------------------------------------
        | 1. Consume raw materials
        |--------------------------------------------------------------------------
        */
        $consumedMaterialCost =
            $this->recordRawMaterialConsumptionForOutput(
                $wo,
                $lockedOutput
            );

        /*
        |--------------------------------------------------------------------------
        | 2. Finalize output cost
        |--------------------------------------------------------------------------
        */
        $labourCost =
            (float) ($lockedOutput->labourCost ?? 0);

        $overheadShare =
            $this->resolveOverheadShare(
                $wo,
                $lockedOutput
            );

        $lockedOutput->totalCost =
            $consumedMaterialCost
            + $labourCost
            + $overheadShare;

        $lockedOutput->unitCost =
            (float) $lockedOutput->goodQty > 0.0001
                ? $lockedOutput->totalCost
                    / (float) $lockedOutput->goodQty
                : (float) $lockedOutput->unitCost;

        /*
        |--------------------------------------------------------------------------
        | Mark production output as posted
        |--------------------------------------------------------------------------
        */
        $lockedOutput->status =
            self::OUTPUT_STATUS_POSTED;

        $lockedOutput->updatedBy =
            auth()->id()
            ?? $lockedOutput->updatedBy;

        $lockedOutput->save();

        /*
        |--------------------------------------------------------------------------
        | 3. Add finished goods to stock
        |--------------------------------------------------------------------------
        */
        if (
            (float) $lockedOutput->goodQty
            > 0.0001
        ) {
            $this->createStockFromOutput(
                $lockedOutput
            );
        }

        /*
        |--------------------------------------------------------------------------
        | 4. Update work-order progress and cost
        |--------------------------------------------------------------------------
        */
        $wo->completedQty =
            (float) $wo->completedQty
            + (float) $lockedOutput->goodQty;

        $wo->rejectedQty =
            (float) $wo->rejectedQty
            + (float) $lockedOutput->rejectQty;

        $wo->reworkedQty =
            (float) $wo->reworkedQty
            + (float) $lockedOutput->reworkQty;

        $wo->actualMaterialCost =
            (float) $wo->actualMaterialCost
            + $consumedMaterialCost;

        $wo->actualLaborCost =
            (float) $wo->actualLaborCost
            + $labourCost;

        $wo->calculateCosts();
        $wo->save();

        /*
        |--------------------------------------------------------------------------
        | IMPORTANT
        |--------------------------------------------------------------------------
        |
        | Do NOT call LabourBillAutoPoster::queue() here anymore.
        | Labour posting happens after this transaction commits.
        |
        */

        return $lockedOutput->fresh([
            'workOrder',
            'product',
            'sector',
            'destinationSector',
        ]);
    });


    /*
    |--------------------------------------------------------------------------
    | Post labour bill AFTER production transaction commit
    |--------------------------------------------------------------------------
    |
    | If Accounts posting fails:
    |
    | - Production remains posted
    | - Material consumption remains posted
    | - Finished stock remains posted
    | - Work order remains updated
    | - Error reason comes back in labourBillPosting
    |
    */
    $labourResult = app(
        \App\Services\LabourBillAutoPoster::class
    )->postNow(
        'Production',
        $postedOutput
    );


    /*
    |--------------------------------------------------------------------------
    | Add labour posting result to API response
    |--------------------------------------------------------------------------
    */
    $postedOutput->setAttribute(
        'labourBillPosting',
        $labourResult
    );


    return $postedOutput;
}
    

    /**
     * Cancel a draft only. Because draft has never touched stock/materials,
     * cancellation requires no stock reversal.
     */
    public function cancelDraft(ProductionOutput $output, ?string $reason = null): ProductionOutput
    {
        return DB::transaction(function () use ($output, $reason) {
            $lockedOutput = ProductionOutput::query()
                ->lockForUpdate()
                ->findOrFail($output->id);

            if ($lockedOutput->status !== self::OUTPUT_STATUS_DRAFT) {
                throw new Exception('Only draft production outputs can be cancelled.');
            }

            $lockedOutput->status = self::OUTPUT_STATUS_CANCELLED;
            $lockedOutput->updatedBy = auth()->id() ?? $lockedOutput->updatedBy;

            if ($reason !== null && trim($reason) !== '') {
                $lockedOutput->remarks = trim(implode("\n", array_filter([
                    $lockedOutput->remarks,
                    'Cancellation reason: ' . trim($reason),
                ])));
            }

            $lockedOutput->save();

            return $lockedOutput->fresh([
                'workOrder',
                'product',
                'sector',
                'destinationSector',
            ]);
        });
    }

    /**
     * Build normalized output data without creating any stock/accounting side effects.
     */
    private function prepareOutputPayload(
        WorkOrder $wo,
        array $data,
        ?ProductionOutput $existing = null
    ): array {
        $payload = $data;

        $payload['workOrderId'] = $wo->id;
        $payload['companyId'] = $wo->companyId;
        $payload['productId'] = $data['productId'] ?? $wo->productId;
        $payload['sectorId'] = $data['sectorId'] ?? $wo->sectorId;
        $payload['destinationSectorId'] =
            $data['destinationSectorId']
            ?? $payload['sectorId']
            ?? $wo->sectorId;

        $payload['goodQty'] = (float) ($data['goodQty'] ?? 0);
        $payload['rejectQty'] = $this->resolveRejectQty($data);
        $payload['reworkQty'] = (float) ($data['reworkQty'] ?? 0);
        $payload['quantity'] = (float) (
            $data['quantity']
            ?? (
                $payload['goodQty']
                + $payload['rejectQty']
                + $payload['reworkQty']
            )
        );

        $payload['batchNo'] = $this->resolveBatchNo(
            $data['batchNo'] ?? $existing?->batchNo,
            $data['outputDate'] ?? $existing?->outputDate,
            $existing?->id
        );

        $payload['unitCost'] = (float) ($data['unitCost'] ?? $existing?->unitCost ?? 0);
        $payload['totalCost'] = (float) ($data['totalCost'] ?? $existing?->totalCost ?? 0);

        $resolvedUomId = isset($data['uomId']) && is_numeric($data['uomId'])
            ? (int) $data['uomId']
            : app(UomResolverService::class)->resolveUomId(
                null,
                $data['uom'] ?? $existing?->uom,
                (int) $payload['productId'],
                (int) $payload['companyId']
            );

        $conversionFactor = 1.0;
        $baseTotalQty = (float) $payload['quantity'];
        $baseGoodQty = (float) $payload['goodQty'];

        if ($resolvedUomId) {
            $payload['uomId'] = $resolvedUomId;

            $totalConverted = app(UnitConversionService::class)
                ->operationalToBase(
                    (int) $payload['productId'],
                    $resolvedUomId,
                    (float) $payload['quantity'],
                    'issue'
                );

            $conversionFactor =
                (float) ($totalConverted['conversionFactor'] ?? 1);

            $baseTotalQty =
                (float) ($totalConverted['baseQuantity'] ?? $payload['quantity']);

            $baseGoodQty =
                (float) $payload['goodQty'] * $conversionFactor;
        }

        $payload['conversionFactor'] = $conversionFactor;
        $payload['baseTotalQty'] = $baseTotalQty;
        $payload['baseGoodQty'] = $baseGoodQty;

        return $payload;
    }

    private function assertWorkOrderCanAcceptOutput(WorkOrder $wo): void
    {
        $wo->loadMissing('company');

        if (in_array($wo->status, ['completed', 'closed'], true)) {
            throw new Exception('Completed or closed work orders cannot be modified.');
        }

        if ($wo->status !== 'in_progress') {
            throw new Exception(
                'Production output can only be created, edited, or posted for an in-progress work order.'
            );
        }
    }

    /**
     * Read-only cost preview for a would-be production output.
     * Mirrors the posting math — cumulative-share raw-material consumption over the
     * oldest FIFO in-movement layers, plus labour and overhead share — without
     * persisting anything, so the form can show the unit cost before submit.
     */
    public function previewOutputCost(WorkOrder $wo, array $data): array
    {
        $wo->loadMissing(['items.product', 'localStocks']);

        $productId = (int) ($data['productId'] ?? $wo->productId);
        $goodQty = (float) ($data['goodQty'] ?? 0);
        $rejectQty = (float) ($data['rejectQty'] ?? 0);
        $reworkQty = (float) ($data['reworkQty'] ?? 0);
        $quantity = (float) ($data['quantity'] ?? ($goodQty + $rejectQty + $reworkQty));

        $uomId = isset($data['uomId']) && is_numeric($data['uomId'])
            ? (int) $data['uomId']
            : app(UomResolverService::class)->resolveUomId(
                null,
                $data['uom'] ?? $wo->uom,
                $productId,
                (int) $wo->companyId
            );

        $baseTotalQty = $quantity;
        if ($uomId) {
            $converted = app(UnitConversionService::class)->operationalToBase(
                $productId,
                $uomId,
                $quantity,
                'issue'
            );
            $baseTotalQty = (float) ($converted['baseQuantity'] ?? $quantity);
        }

        $plannedBaseQty = $this->resolvePlannedBaseQty($wo);
        $usedBaseBefore = $this->resolveUsedOutputTotalBase($wo);
        $cumulativeShare = $plannedBaseQty > 0.0001
            ? min(1.0, ($usedBaseBefore + $baseTotalQty) / $plannedBaseQty)
            : 1.0;

        $materialCost = 0.0;
        $breakdown = [];

        foreach ($wo->items->groupBy('productId') as $itemProductId => $items) {
            $local = $wo->localStocks->firstWhere('productId', (int) $itemProductId);
            if (! $local) {
                continue;
            }

            $productBaseRequired = (float) $items->sum(fn (WorkOrderItem $item) => $this->workOrderItemBaseQty($item));
            if ($productBaseRequired <= 0.0001) {
                continue;
            }

            $consumedBefore = (float) $local->consumedQty;
            $availableBase = max(0.0, (float) $local->quantity - (float) $local->returnedQty - $consumedBefore);
            $targetProductBase = $productBaseRequired * $cumulativeShare;
            $toConsumeBase = min($availableBase, max(0.0, $targetProductBase - $consumedBefore));

            if ($toConsumeBase <= 0.0001) {
                continue;
            }

            $productCost = 0.0;
            foreach ($this->localStockService->peekFifoLayers($local, $toConsumeBase) as $layer) {
                $productCost += $layer['qty'] * $layer['unitCost'];
            }

            $materialCost += $productCost;
            $firstItem = $items->first();
            $breakdown[] = [
                'productId' => (int) $itemProductId,
                'productName' => $firstItem?->product?->productName ?? $firstItem?->product?->name ?? null,
                'consumeBaseQty' => round($toConsumeBase, 4),
                'cost' => round($productCost, 4),
            ];
        }

        $labourCost = (float) ($data['labourCost'] ?? 0);
        $overheadShare = $plannedBaseQty > 0.0001
            ? (float) $wo->actualOverheadCost * ($baseTotalQty / $plannedBaseQty)
            : (float) $wo->actualOverheadCost;

        $totalCost = $materialCost + $labourCost + $overheadShare;

        return [
            'materialCost' => round($materialCost, 4),
            'labourCost' => round($labourCost, 4),
            'overheadShare' => round($overheadShare, 4),
            'totalCost' => round($totalCost, 4),
            'unitCost' => $goodQty > 0.0001 ? round($totalCost / $goodQty, 4) : 0.0,
            'goodQty' => $goodQty,
            'baseTotalQty' => round($baseTotalQty, 4),
            'breakdown' => $breakdown,
        ];
    }

    public function reverseOutput(ProductionOutput $output, ?string $reason = null): ProductionOutput
    {
        if ($output->status === self::OUTPUT_STATUS_REVERSED) {
            throw new Exception('Production output already reversed.');
        }

        $output->loadMissing('workOrder');

        if ($output->workOrder && in_array($output->workOrder->status, ['completed', 'closed'], true)) {
            throw new Exception('Completed or closed work orders cannot be modified.');
        }

        DB::transaction(function () use ($output, $reason) {
            $wasPostedToStock = StockLedger::query()
                ->where('referenceNo', $output->outputNo)
                ->where('transactionType', 'production_in')
                ->where('documentType', ProductionOutput::class)
                ->where('documentId', $output->id)
                ->exists();

            if ($wasPostedToStock && (float) $output->goodQty > 0) {
                $this->reverseStockFromOutput($output, $reason);
            }

            $consumedCostReversed = $this->reverseRawMaterialConsumptionForOutput($output);

            $workOrder = $output->workOrder;

            if ($workOrder) {
                $workOrder->completedQty = max(0, (float) $workOrder->completedQty - (float) $output->goodQty);
                $workOrder->rejectedQty = max(0, (float) $workOrder->rejectedQty - (float) $output->rejectQty);
                $workOrder->reworkedQty = max(0, (float) $workOrder->reworkedQty - (float) $output->reworkQty);
                $workOrder->actualMaterialCost = max(0, (float) $workOrder->actualMaterialCost - $consumedCostReversed);
                $workOrder->actualLaborCost = max(0, (float) $workOrder->actualLaborCost - (float) $output->labourCost);
                $workOrder->calculateCosts();

                $totalProduced = (float) $workOrder->completedQty
                    + (float) $workOrder->rejectedQty
                    + (float) $workOrder->reworkedQty;

                if ($workOrder->status === 'completed' && $totalProduced < $workOrder->plannedQty) {
                    $workOrder->status = 'in_progress';
                }

                $workOrder->save();
            }

            $output->status = self::OUTPUT_STATUS_REVERSED;
            $output->updatedBy = auth()->id() ?? $output->updatedBy;
            $output->remarks = trim(implode("\n", array_filter([
                $output->remarks,
                $reason ? "Reversal reason: {$reason}" : null,
            ])));
            $output->save();
        });

        return $output->fresh(['workOrder', 'product', 'sector', 'destinationSector']);
    }

    public function createStockFromOutput(ProductionOutput $output): Stock
    {
        $unitCost = $this->resolveOutputUnitCost($output);
        $totalCost = (float) $output->goodQty * $unitCost;

        $shouldPersistCosts = $unitCost > 0
            && (
                abs((float) $output->unitCost - $unitCost) > 0.000001
                || abs((float) $output->totalCost - $totalCost) > 0.000001
            );

        if ($shouldPersistCosts) {
            $output->forceFill([
                'unitCost' => $unitCost,
                'totalCost' => $totalCost,
            ])->save();
        }

        return $this->stockService->addStock($this->buildOutputStockPayload($output, $unitCost));
    }

    /**
     * Record the raw materials consumed for one production output.
     *
     * Updates WorkOrderStock.consumedQty, WorkOrderItem.consumedQty,
     * creates WorkOrderStockMovement rows, and writes a non-live-balance
     * StockLedger 'production_out' entry so the production consumption is
     * visible in the ledger without re-reducing the stock that was already
     * removed from the sector at top-up/release.
     */
    private function recordRawMaterialConsumptionForOutput(WorkOrder $wo, ProductionOutput $output): float
    {
        $wo->loadMissing(['items', 'localStocks']);

        if ($wo->items->isEmpty()) {
            return 0.0;
        }

        $outputTotalBase = $this->resolveOutputTotalBaseQty($output);
        if ($outputTotalBase <= 0.0001) {
            return 0.0;
        }

        $plannedBaseQty = $this->resolvePlannedBaseQty($wo);
        $usedBaseBefore = $this->resolveUsedOutputTotalBase($wo, $output);
        $totalAfterThis = $usedBaseBefore + $outputTotalBase;

        $cumulativeShare = $plannedBaseQty > 0.0001
            ? min(1.0, $totalAfterThis / $plannedBaseQty)
            : 1.0;

        $totalMaterialCost = 0.0;

        foreach ($wo->items->groupBy('productId') as $productId => $items) {
            $local = $wo->localStocks->firstWhere('productId', (int) $productId);
            if (!$local) {
                continue;
            }

            $productBaseRequired = (float) $items->sum(fn (WorkOrderItem $item) => $this->workOrderItemBaseQty($item));
            if ($productBaseRequired <= 0.0001) {
                continue;
            }

            $consumedBefore = (float) $local->consumedQty;
            $returned = (float) $local->returnedQty;
            $availableBase = max(0.0, (float) $local->quantity - $returned - $consumedBefore);

            $targetProductBase = $productBaseRequired * $cumulativeShare;
            $toConsumeBase = min($availableBase, max(0.0, $targetProductBase - $consumedBefore));

            if ($toConsumeBase <= 0.0001) {
                continue;
            }

            $local->consumedQty = $consumedBefore + $toConsumeBase;
            $local->save();

            $userId = auth()->id() ?? $output->createdBy;

            $layers = $this->localStockService->consumeFromWorkOrderStockMovements(
                $local,
                $toConsumeBase,
                WorkOrderStockMovement::REASON_CONSUME_OUTPUT,
                $output->id,
                $userId
            );

            foreach ($layers as $layer) {
                $qty = $layer['qty'];
                $unitCost = $layer['unitCost'];
                $ledgerCost = $qty * $unitCost;

                $this->recordProductionOutLedger($output, $local, $qty, $unitCost, $ledgerCost);

                $totalMaterialCost += $ledgerCost;
            }

            $this->distributeConsumedQtyToItems($items, $toConsumeBase);
        }

        return $totalMaterialCost;
    }

    /**
     * Roll back raw-material consumption for a reversed output.
     */
    private function reverseRawMaterialConsumptionForOutput(ProductionOutput $output): float
    {
        $wo = $output->workOrder;
        if (!$wo) {
            return 0.0;
        }

        $wo->loadMissing(['items', 'localStocks']);
        $output->loadMissing('workOrder');

        $movements = WorkOrderStockMovement::query()
            ->where('productionOutputId', $output->id)
            ->where('reason', WorkOrderStockMovement::REASON_CONSUME_OUTPUT)
            ->where('direction', 'out')
            ->get();

        if ($movements->isEmpty()) {
            return 0.0;
        }

        $totalCostReversed = 0.0;

        foreach ($movements as $movement) {
            $local = $wo->localStocks->firstWhere('productId', (int) $movement->productId);
            if (!$local) {
                continue;
            }

            $consumed = (float) $local->consumedQty;
            $toReverse = (float) $movement->qty;

            if ($toReverse > $consumed + 0.0001) {
                $toReverse = $consumed;
            }

            if ($toReverse <= 0.0001) {
                continue;
            }

            $local->consumedQty = max(0.0, $consumed - $toReverse);
            $local->save();

            $userId = auth()->id() ?? $output->updatedBy;

            if ($movement->sourceMovementId && $movement->unitCost > 0.0001) {
                $this->localStockService->restoreToWorkOrderStockMovements(
                    $local,
                    $toReverse,
                    $output->id,
                    $userId
                );

                $this->recordProductionOutLedger(
                    $output,
                    $local,
                    $toReverse,
                    $movement->unitCost,
                    $toReverse * $movement->unitCost,
                    true
                );

                $totalCostReversed += $toReverse * $movement->unitCost;
            } else {
                WorkOrderStockMovement::create([
                    'workOrderStockId' => $local->id,
                    'workOrderId' => $wo->id,
                    'productId' => $local->productId,
                    'productionOutputId' => $output->id,
                    'qty' => $toReverse,
                    'direction' => 'in',
                    'reason' => WorkOrderStockMovement::REASON_CONSUME_REVERSE,
                    'createdBy' => $userId,
                ]);

                $this->recordProductionOutLedger(
                    $output,
                    $local,
                    $toReverse,
                    0,
                    0,
                    true
                );

                $totalCostReversed += StockLedger::query()
                    ->where('documentType', ProductionOutput::class)
                    ->where('documentId', $output->id)
                    ->where('productId', $movement->productId)
                    ->where('transactionType', 'production_out')
                    ->where('outQty', '>', 0)
                    ->sum('totalCost');
            }

            $items = $wo->items->where('productId', (int) $movement->productId);
            $this->distributeReversedConsumedQtyToItems($items, $toReverse);
        }

        return $totalCostReversed;
    }

    private function recordProductionOutLedger(
        ProductionOutput $output,
        WorkOrderStock $local,
        float $toConsumeBase,
        float $unitCostBase,
        float $totalCost,
        bool $isReversal = false
    ): void {
        $uomResolver = app(UomResolverService::class);
        $productBaseUomId = $local->product?->unitId
            ?: $uomResolver->resolveUomId(null, null, $local->productId, $local->companyId);

        app(StockLedgerService::class)->recordTransaction(
            $isReversal
                ? [
                    'referenceNo' => $output->outputNo,
                    'sourceKey' => sprintf('po-rev:%d:%d:%s', $output->id, $local->productId, uniqid('', true)),
                    'productId' => $local->productId,
                    'sectorId' => $local->sectorId ?? $output->sectorId,
                    'companyId' => $local->companyId ?? $output->companyId,
                    'transactionDate' => now()->toDateString(),
                    'transactionType' => 'production_out',
                    'documentType' => ProductionOutput::class,
                    'documentId' => $output->id,
                    'inQty' => $toConsumeBase,
                    'outQty' => 0,
                    'unitCost' => $unitCostBase,
                    'totalCost' => $totalCost,
                    'uomId' => $productBaseUomId,
                    'stockPool' => Stock::POOL_WIP,
                    'lastMovementType' => 'production_output_reversal',
                    'remarks' => 'Reversal of raw material consumed for production output',
                    'createdBy' => $output->producedBy ?? $output->createdBy,
                ]
                : [
                    'referenceNo' => $output->outputNo,
                    'sourceKey' => sprintf('po:%d:%d:%s', $output->id, $local->productId, uniqid('', true)),
                    'productId' => $local->productId,
                    'sectorId' => $local->sectorId ?? $output->sectorId,
                    'companyId' => $local->companyId ?? $output->companyId,
                    'transactionDate' => $output->outputDate,
                    'transactionType' => 'production_out',
                    'documentType' => ProductionOutput::class,
                    'documentId' => $output->id,
                    'quantity' => $toConsumeBase,
                    'unitCost' => $unitCostBase,
                    'totalCost' => $totalCost,
                    'uomId' => $productBaseUomId,
                    'stockPool' => Stock::POOL_WIP,
                    'lastMovementType' => 'production_output',
                    'remarks' => 'Raw material consumed for production output',
                    'createdBy' => $output->producedBy ?? $output->createdBy,
                ]
        );
    }

    private function distributeConsumedQtyToItems(Collection $items, float $toConsumeBase): void
    {
        $productBaseRequired = (float) $items->sum(fn (WorkOrderItem $item) => $this->workOrderItemBaseQty($item));
        if ($productBaseRequired <= 0.0001) {
            return;
        }

        foreach ($items as $item) {
            $itemBase = $this->workOrderItemBaseQty($item);
            $shareBase = $toConsumeBase * ($itemBase / $productBaseRequired);
            $factor = (float) ($item->conversionFactor ?: 1);
            $consumedOp = $factor > 0.0001 ? $shareBase / $factor : $shareBase;

            $item->consumedQty = (float) $item->consumedQty + $consumedOp;
            $item->status = $this->resolveWorkOrderItemStatus($item);
            $item->save();
        }
    }

    private function distributeReversedConsumedQtyToItems(Collection $items, float $toReverseBase): void
    {
        $productBaseRequired = (float) $items->sum(fn (WorkOrderItem $item) => $this->workOrderItemBaseQty($item));
        if ($productBaseRequired <= 0.0001) {
            return;
        }

        foreach ($items as $item) {
            $itemBase = $this->workOrderItemBaseQty($item);
            $shareBase = $toReverseBase * ($itemBase / $productBaseRequired);
            $factor = (float) ($item->conversionFactor ?: 1);
            $consumedOp = $factor > 0.0001 ? $shareBase / $factor : $shareBase;

            $item->consumedQty = max(0.0, (float) $item->consumedQty - $consumedOp);
            $item->status = $this->resolveWorkOrderItemStatus($item);
            $item->save();
        }
    }

    private function resolveWorkOrderItemStatus(WorkOrderItem $item): string
    {
        $issued = (float) $item->issuedQty;
        $consumed = (float) $item->consumedQty;
        $returned = (float) $item->returnedQty;
        $required = (float) $item->requiredQty;

        if ($consumed + $returned >= $required - 0.0001) {
            return 'consumed';
        }

        if ($consumed > 0.0001 || $returned > 0.0001) {
            return 'issued';
        }

        if ($issued > 0.0001) {
            return 'issued';
        }

        return (float) $item->allocatedQty > 0.0001 ? 'allocated' : 'pending';
    }

    private function resolveOutputTotalBaseQty(ProductionOutput $output): float
    {
        if ((float) $output->baseTotalQty > 0.0001) {
            return (float) $output->baseTotalQty;
        }

        $good = (float) ($output->baseGoodQty ?? 0);

        if ($good <= 0.0001 && (float) $output->goodQty > 0.0001) {
            $good = (float) $this->toBaseQty(
                (int) $output->productId,
                (int) ($output->uomId ?? 0),
                (float) $output->goodQty
            );
        }

        $reject = (float) $this->toBaseQty(
            (int) $output->productId,
            (int) ($output->uomId ?? 0),
            (float) $output->rejectQty
        );

        $rework = (float) $this->toBaseQty(
            (int) $output->productId,
            (int) ($output->uomId ?? 0),
            (float) $output->reworkQty
        );

        return max(0.0, $good + $reject + $rework);
    }

    private function resolvePlannedBaseQty(WorkOrder $wo): float
    {
        $uomId = (int) app(UomResolverService::class)->resolveUomId(
            null,
            $wo->uom,
            (int) $wo->productId,
            (int) $wo->companyId
        );

        return $this->toBaseQty((int) $wo->productId, $uomId, (float) $wo->plannedQty);
    }

    public function remainingOutputCapacity(WorkOrder $wo): array
    {
        $plannedBase = $this->resolvePlannedBaseQty($wo);
        $usedBase = $this->resolveUsedOutputTotalBase($wo);
        $remaining = max(0.0, $plannedBase - $usedBase);

        return [
            'planned' => $plannedBase,
            'used' => $usedBase,
            'remaining' => $remaining,
        ];
    }

    private function resolveUsedOutputTotalBase(WorkOrder $wo, ?ProductionOutput $exclude = null): float
    {
        $query = ProductionOutput::query()
            ->where('workOrderId', $wo->id)
            ->where('status', self::OUTPUT_STATUS_POSTED);

        if ($exclude) {
            $query->where('id', '!=', $exclude->id);
        }

        $sumBaseTotal = (float) $query->sum('baseTotalQty');

        if ($sumBaseTotal > 0.0001) {
            return $sumBaseTotal;
        }

        // Fallback for older outputs that do not have baseTotalQty filled.
        $total = 0.0;
        foreach ($query->get() as $output) {
            $total += $this->resolveOutputTotalBaseQty($output);
        }

        return $total;
    }

    private function resolveOverheadShare(WorkOrder $wo, ProductionOutput $output): float
    {
        $plannedBase = $this->resolvePlannedBaseQty($wo);
        $outputBase = $this->resolveOutputTotalBaseQty($output);

        if ($plannedBase <= 0.0001) {
            return (float) $wo->actualOverheadCost;
        }

        return (float) $wo->actualOverheadCost * ($outputBase / $plannedBase);
    }

    private function workOrderItemBaseQty(WorkOrderItem $item): float
    {
        if ((float) $item->baseQuantity > 0.0001) {
            return (float) $item->baseQuantity;
        }

        $factor = (float) ($item->conversionFactor ?: 1);

        return (float) $item->requiredQty * $factor;
    }

    private function workOrderItemBaseCost(WorkOrderItem $item): float
    {
        $baseQty = $this->workOrderItemBaseQty($item);
        if ($baseQty <= 0.0001) {
            return (float) $item->unitCost;
        }

        return (float) $item->totalCost / $baseQty;
    }

    private function toBaseQty(int $productId, int $uomId, float $qty): float
    {
        if ($uomId <= 0 || $qty <= 0.0001) {
            return $qty;
        }

        $converted = app(UnitConversionService::class)->operationalToBase(
            $productId,
            $uomId,
            $qty,
            'issue'
        );

        return (float) ($converted['baseQuantity'] ?? $qty);
    }

    //  BYPRODUCTS
   
    public function recordByproduct(WorkOrder $wo, array $data): ProductionByproduct
    {
        $data['workOrderId'] = $wo->id;
        $data['sectorId'] = $data['sectorId'] ?? $wo->sectorId;
        $data['receivedBy'] = $data['receivedBy'] ?? auth()->id();
        $data['outputDate'] = $data['outputDate'] ?? now()->toDateString();
        $data['disposition'] = $data['disposition'] ?? 'stock';

        if (!empty($data['uom']) && empty($data['uomId'])) {
            $data['uomId'] = app(UomResolverService::class)->resolveUomId(
                null,
                $data['uom'],
                (int) ($data['productId'] ?? 0),
                (int) $wo->companyId
            );
        }

        // The production_byproducts table stores the unit name, not the numeric uomId,
        // and does not have a companyId column (company comes via the work order).
        if (!empty($data['uomId']) && empty($data['uom'])) {
            $data['uom'] = \App\Models\Unit::find($data['uomId'])?->name;
        }
        unset($data['uomId'], $data['companyId']);

        $bp = ProductionByproduct::create($data);

        if ($bp->disposition === 'stock') {
            $this->stockByproduct($bp);
        }

        return $bp;
    }

    public function disposeByproduct(ProductionByproduct $bp, string $disposition): ProductionByproduct
    {
        $allowed = ['stock', 'sale', 'waste', 'recycle', 'other'];
        if (!in_array($disposition, $allowed)) {
            throw new Exception("Invalid disposition type: $disposition");
        }

        if ($bp->disposition === 'stock' && $disposition !== 'stock') {
            throw new Exception('Byproduct already posted to stock. Reverse the stock transaction before changing disposition.');
        }

        $bp->update([
            'disposition' => $disposition,
            'status' => match ($disposition) {
                'stock' => 'received',
                'sale' => 'sold',
                'waste' => 'disposed',
                'recycle' => 'recycled',
                default => 'received',
            }
        ]);

        if ($disposition === 'stock' && $bp->status === 'received') {
            $this->stockByproduct($bp);
        }

        return $bp;
    }

    public function stockByproduct(ProductionByproduct $bp): ?Stock
    {
        if ($bp->disposition !== 'stock') {
            throw new Exception("Byproduct disposition is not stock");
        }

        $alreadyPosted = StockLedger::query()
            ->where('documentType', ProductionByproduct::class)
            ->where('documentId', $bp->id)
            ->where('transactionType', 'production_in')
            ->exists();

        if ($alreadyPosted) {
            return null;
        }

        $quantity = (float) $bp->quantity;
        $unitCost = $quantity > 0.0001 ? ((float) $bp->estimatedValue / $quantity) : 0;

        $resolvedUomId = $bp->uomId
            ?: app(UomResolverService::class)->resolveUomId(
                null,
                $bp->uom,
                (int) $bp->productId,
                (int) ($bp->workOrder?->companyId ?? $bp->companyId)
            );

        return $this->stockService->addStock([
            'companyId' => $bp->companyId ?? $bp->workOrder?->companyId,
            'productId' => $bp->productId,
            'sectorId' => $bp->sectorId,
            'quantity' => $quantity,
            'uomId' => $resolvedUomId,
            'batchNo' => $bp->batchNo,
            'lotNo' => $bp->lotNo,
            'unitCost' => $unitCost,
            'totalCost' => (float) $bp->estimatedValue,
            'transactionType' => 'production_in',
            'documentType' => ProductionByproduct::class,
            'documentId' => $bp->id,
            'referenceNo' => $bp->batchNo ?: ('BYPROD-' . $bp->id),
            'stockCondition' => Stock::CONDITION_GOOD,
            'stockPool' => Stock::POOL_AVAILABLE,
            'lastMovementType' => 'byproduct',
            'transactionDate' => $bp->outputDate?->toDateString() ?? now()->toDateString(),
            'acquiredAt' => $bp->outputDate?->toDateString() ?? now()->toDateString(),
            'createdBy' => $bp->receivedBy ?? auth()->id(),
        ]);
    }

    //  WASTAGE
   
    public function recordWastage(WorkOrder $wo, array $data): ProductionWastage
    {
        $wo->loadMissing('localStocks', 'items');

        $productId = (int) ($data['productId'] ?? 0);
        $quantity = (float) ($data['quantity'] ?? 0);
        $uom = $data['uom'] ?? null;
        $uomId = (int) ($data['uomId'] ?? 0)
            ?: app(UomResolverService::class)->resolveUomId(null, $uom, $productId, (int) $wo->companyId);

        // production_wastages table stores the unit name, not the numeric uomId.
        if (empty($data['uom']) && !empty($uomId)) {
            $data['uom'] = \App\Models\Unit::find($uomId)?->name;
        }
        unset($data['uomId']);

        // The table requires a wastage type; default to 'other' when not supplied.
        $data['wastageType'] = $data['wastageType'] ?? 'other';

        $baseQty = $this->toBaseQty($productId, $uomId, $quantity);

        $local = $wo->localStocks->firstWhere('productId', $productId);
        if ($local) {
            $onHand = max((float) $local->quantity - (float) $local->returnedQty - (float) $local->consumedQty, 0);

            if ($baseQty > $onHand + 0.0001) {
                throw new Exception(sprintf(
                    'Wastage quantity (%.4f) exceeds available local stock (%.4f).',
                    $baseQty,
                    $onHand
                ));
            }

            $local->quantity = (float) $local->quantity - $baseQty;
            $local->save();

            WorkOrderStockMovement::create([
                'workOrderStockId' => $local->id,
                'workOrderId' => $wo->id,
                'productId' => $productId,
                'qty' => $baseQty,
                'direction' => 'out',
                'reason' => WorkOrderStockMovement::REASON_WASTAGE,
                'createdBy' => auth()->id() ?? $data['reportedBy'],
            ]);
        }

        $unitCost = (float) ($data['estimatedValue'] ?? 0) / max($quantity, 0.0001);

        app(StockLedgerService::class)->recordTransaction([
            'referenceNo' => $data['referenceNo'] ?? ('WASTE-' . time()),
            'sourceKey' => sprintf('wo:%d:waste:%d:%s', $wo->id, $productId, uniqid('', true)),
            'productId' => $productId,
            'sectorId' => $local?->sectorId ?? $wo->sectorId,
            'companyId' => $wo->companyId,
            'transactionDate' => $data['wastageDate'] ?? now()->toDateString(),
            'transactionType' => 'wastage',
            'documentType' => ProductionWastage::class,
            'documentId' => null,
            'quantity' => $baseQty,
            'unitCost' => $unitCost,
            'totalCost' => (float) ($data['estimatedValue'] ?? 0),
            'uomId' => $uomId,
            'stockPool' => Stock::POOL_WIP,
            'lastMovementType' => 'wastage',
            'remarks' => $data['reason'] ?? 'Production wastage',
            'createdBy' => auth()->id() ?? $data['reportedBy'],
        ]);

        $data['workOrderId'] = $wo->id;
        $data['reportedBy'] = $data['reportedBy'] ?? auth()->id();

        return ProductionWastage::create($data);
    }

    public function calculateWastageVariance(WorkOrder $wo): array
    {
        $totalWastage = DB::table('production_wastages')
            ->where('workOrderId', $wo->id)
            ->sum('quantity');

        $producedQty = $wo->producedQty;
        return [
            'producedQty' => $producedQty,
            'wastageQty' => $totalWastage,
            'variancePercent' => $producedQty ? ($totalWastage / $producedQty * 100) : 0,
        ];
    }

    //  REPORTS
   
    public function getDailyProduction(int $sectorId, \DateTime $date): Collection
    {
        return ProductionOutput::where('sectorId', $sectorId)
            ->where('status', self::OUTPUT_STATUS_POSTED)
            ->whereDate('outputDate', $date)
            ->get();
    }

    public function getYieldAnalysis(int $bomId, array $dateRange): array
    {
        $start = $dateRange['start'] ?? now()->startOfMonth();
        $end = $dateRange['end'] ?? now()->endOfMonth();

        $outputs = ProductionOutput::whereHas('workOrder', function ($query) use ($bomId) {
                $query->where('bomId', $bomId);
            })
            ->where('status', self::OUTPUT_STATUS_POSTED)
            ->whereBetween('outputDate', [$start, $end])
            ->get();

        $goodQty = $outputs->sum('goodQty');
        $rejectQty = $outputs->sum('rejectQty');
        $totalProduced = $goodQty + $rejectQty;

        return [
            'totalProduced' => $totalProduced,
            'goodQty' => $goodQty,
            'rejectQty' => $rejectQty,
            'yieldPercent' => $totalProduced ? ($goodQty / $totalProduced * 100) : 0,
        ];
    }

    public function getProductionEfficiency(array $filters): array
    {
        $query = ProductionOutput::query()
            ->where('status', self::OUTPUT_STATUS_POSTED);

        if (!empty($filters['sectorId'])) {
            $query->where('sectorId', $filters['sectorId']);
        }
        if (!empty($filters['startDate'])) {
            $query->whereDate('outputDate', '>=', $filters['startDate']);
        }
        if (!empty($filters['endDate'])) {
            $query->whereDate('outputDate', '<=', $filters['endDate']);
        }

        $outputs = $query->get();
        $totalTime = $outputs->sum('productionTime') ?: 1; // hours
        $totalQty = $outputs->sum('quantity');

        return [
            'totalQty' => $totalQty,
            'totalTime' => $totalTime,
            'efficiency' => $totalQty / $totalTime,
        ];
    }

    public function getByproductReport(array $filters): Collection
    {
        $query = ProductionByproduct::query();

        if (!empty($filters['startDate'])) {
            $query->whereDate('outputDate', '>=', $filters['startDate']);
        }
        if (!empty($filters['endDate'])) {
            $query->whereDate('outputDate', '<=', $filters['endDate']);
        }
        if (!empty($filters['sectorId'])) {
            $query->where('sectorId', $filters['sectorId']);
        }

        return $query->get();
    }

    public function getWastageReport(array $filters): Collection
    {
        $query = ProductionWastage::query();

        if (!empty($filters['startDate'])) {
            $query->whereDate('created_at', '>=', $filters['startDate']);
        }
        if (!empty($filters['endDate'])) {
            $query->whereDate('created_at', '<=', $filters['endDate']);
        }
        if (!empty($filters['sectorId'])) {
            $query->where('sectorId', $filters['sectorId']);
        }

        return $query->get();
    }

    //  OUTPUT NUMBER GENERATOR
   
public function generateOutputNo(): string
{
    return DB::transaction(function () {
        $year = now()->format('y');
        $month = now()->format('m');
        $prefix = "OUT-{$year}{$month}";
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = ProductionOutput::withTrashed()
            ->where('outputNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $nextSequence = $last
            ? ((int) substr($last->outputNo, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
    });
}

public function generateBatchNo($outputDate = null): string
{
    $date = $outputDate instanceof Carbon
        ? $outputDate
        : Carbon::parse($outputDate ?: now()->toDateString());
    $prefix = 'BP-' . $date->format('ymd');

    return DB::transaction(function () use ($prefix) {
        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = ProductionOutput::withTrashed()
            ->where('batchNo', 'like', $prefix . '%')
            ->orderByDesc('batchNo')
            ->lockForUpdate()
            ->first();

        $nextSequence = 1;
        if ($last && is_string($last->batchNo) && strlen($last->batchNo) >= strlen($prefix) + 3) {
            $nextSequence = ((int) substr($last->batchNo, -3)) + 1;
        }

        if ($nextSequence > 999) {
            throw new Exception("Daily production batch sequence for {$prefix} is exhausted (001-999).");
        }

        return $prefix . str_pad((string) $nextSequence, 3, '0', STR_PAD_LEFT);
    });
}

private function resolveBatchNo(?string $batchNo, $outputDate, ?int $excludeOutputId = null): string
{
    $trimmed = trim((string) $batchNo);
    if ($trimmed === '') {
        return $this->generateBatchNo($outputDate);
    }

    $duplicateQuery = ProductionOutput::query()
        ->where('batchNo', $trimmed);

    if ($excludeOutputId) {
        $duplicateQuery->where('id', '!=', $excludeOutputId);
    }

    $duplicate = $duplicateQuery->exists();

    if ($duplicate) {
        throw new Exception("Batch number {$trimmed} is already in use.");
    }

    return $trimmed;
}

    private function reverseStockFromOutput(ProductionOutput $output, ?string $reason = null): void
    {
        $stock = $this->findOutputStock($output);

        if (!$stock) {
            throw new Exception('Finished-goods stock entry for this production output could not be found.');
        }

        $outputUomId = $output->uomId ?? app(UomResolverService::class)->resolveUomId(
            null,
            $output->uom,
            (int) $output->productId,
            (int) $output->companyId
        );

        $baseQty = (float) $output->goodQty;
        if ($outputUomId) {
            $baseQty = (float) app(UnitConversionService::class)->operationalToBase(
                (int) $output->productId,
                (int) $outputUomId,
                (float) $output->goodQty,
                'issue'
            )['baseQuantity'];
        }

        if ((float) $stock->availableQty + 0.0001 < $baseQty) {
            throw new Exception('Cannot reverse production output because the finished-goods stock is no longer fully available.');
        }

        $this->stockService->removeStock([
            'stockId' => $stock->id,
            'quantity' => (float) $output->goodQty,
            'uomId' => $outputUomId ?: null,
            'usage' => 'issue',
            'referenceNo' => $output->outputNo,
            'transactionType' => 'adjustment_out',
            'lastMovementType' => 'production_output_reversal',
            'transactionDate' => now()->toDateString(),
            'remarks' => $reason ? "Production output reversal: {$reason}" : 'Production output reversal',
            'createdBy' => $output->producedBy ?? $output->createdBy,
        ]);
    }

    private function buildOutputStockPayload(ProductionOutput $output, ?float $resolvedUnitCost = null): array
    {
        $unitCost = $resolvedUnitCost ?? (float) $output->unitCost;

        return [
            'referenceNo' => $output->outputNo,
            'transactionType' => 'production_in',
            'lastMovementType' => 'production_output',
            'transactionDate' => $output->outputDate,
            'documentType' => ProductionOutput::class,
            'documentId' => $output->id,
            'companyId' => $output->companyId,
            'productId' => $output->productId,
            'sectorId' => $this->resolveStockSectorId($output),
            'quantity' => (float) $output->goodQty,
            'uomId' => $output->uomId ?? app(UomResolverService::class)->resolveUomId(
                null,
                $output->uom,
                (int) $output->productId,
                (int) $output->companyId
            ),
            'usage' => 'issue',
            'batchNo' => $output->batchNo,
            'lotNo' => $output->lotNo,
            'manufactureDate' => $output->manufactureDate,
            'expiryDate' => $output->expiryDate,
            'unitCost' => $unitCost,
            'createdBy' => $output->producedBy ?? $output->createdBy,
            'status' => 'available',
            'remarks' => $output->remarks,
        ];
    }

    private function resolveOutputUnitCost(ProductionOutput $output): float
    {
        $explicitUnitCost = (float) $output->unitCost;
        if ($explicitUnitCost > 0) {
            return $explicitUnitCost;
        }

        $goodQty = (float) $output->goodQty;
        $outputTotalCost = (float) $output->totalCost;
        if ($goodQty > 0 && $outputTotalCost > 0) {
            return $outputTotalCost / $goodQty;
        }

        $output->loadMissing('workOrder');
        $workOrder = $output->workOrder;

        if (!$workOrder) {
            return 0.0;
        }

        $totalWorkOrderCost = (float) $workOrder->totalActualCost;
        if ($totalWorkOrderCost <= 0) {
            $totalWorkOrderCost =
                (float) $workOrder->actualMaterialCost +
                (float) $workOrder->actualLaborCost +
                (float) $workOrder->actualOverheadCost;
        }

        if ($totalWorkOrderCost <= 0) {
            $totalWorkOrderCost = (float) $workOrder->items()->sum('totalCost');
        }

        if ($totalWorkOrderCost <= 0) {
            return 0.0;
        }

        $totalGoodQty = (float) ProductionOutput::query()
            ->where('workOrderId', $workOrder->id)
            ->where('status', self::OUTPUT_STATUS_POSTED)
            ->sum('goodQty');

        if ($totalGoodQty <= 0) {
            $totalGoodQty = (float) $workOrder->completedQty;
        }

        if ($totalGoodQty <= 0) {
            $totalGoodQty = $goodQty;
        }

        if ($totalGoodQty <= 0) {
            return 0.0;
        }

        return $totalWorkOrderCost / $totalGoodQty;
    }

    private function findOutputStock(ProductionOutput $output): ?Stock
    {
        // Finished-goods output stock lives in the available pool; guard
        // against matching an in_custody row that shares batch/lot.
        $query = Stock::query()
            ->where('companyId', $output->companyId)
            ->where('productId', $output->productId)
            ->where('sectorId', $this->resolveStockSectorId($output))
            ->where('stockPool', Stock::POOL_AVAILABLE);

        if ($output->batchNo !== null) {
            $query->where('batchNo', $output->batchNo);
        } else {
            $query->whereNull('batchNo');
        }

        if ($output->lotNo !== null) {
            $query->where('lotNo', $output->lotNo);
        } else {
            $query->whereNull('lotNo');
        }

        return $query->first();
    }

    private function resolveStockSectorId(ProductionOutput $output): int
    {
        return (int) ($output->destinationSectorId ?: $output->sectorId);
    }

    private function resolveRejectQty(array $data): float
    {
        return (float) ($data['rejectQty'] ?? $data['rejectedQty'] ?? 0);
    }
}