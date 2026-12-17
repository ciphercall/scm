<?php

namespace App\Services;

use App\Models\Bom;
use App\Models\Company;
use App\Models\MaterialIssue;
use App\Models\ProductionOutput;
use App\Models\StockLedger;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use Exception;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class WorkOrderService
{
    private const STATUS_DRAFT = 'draft';

    private const STATUS_PENDING_APPROVAL = 'pending_approval';

    private const STATUS_APPROVED = 'approved';

    private const STATUS_RELEASED = 'released';

    private const STATUS_MATERIALS_ALLOCATED = 'materials_allocated';

    private const STATUS_IN_PROGRESS = 'in_progress';

    private const STATUS_ON_HOLD = 'on_hold';

    private const STATUS_COMPLETED = 'completed';

    private const STATUS_CLOSED = 'closed';

    private const STATUS_CANCELLED = 'cancelled';

    private $productionService;

    private WorkOrderLocalStockService $localStockService;

    public function __construct(ProductionService $productionService, WorkOrderLocalStockService $localStockService)
    {
        $this->productionService = $productionService;
        $this->localStockService = $localStockService;
    }

    // crud

    public function create(array $data): WorkOrder
    {
        return DB::transaction(function () use ($data) {

            $company = Company::findOrFail($data['companyId']);

            $data['workOrderNo'] = $this->generateWorkOrderNo();
            $data['destinationSectorId'] = $data['destinationSectorId'] ?? $data['sectorId'];

            $wo = WorkOrder::create($data);

            return $wo;
        });
    }

    public function createFromBom(Bom $bom, float $qty, array $additionalData): WorkOrder
    {
        return DB::transaction(function () use ($bom, $qty, $additionalData) {

            $company = $bom->company;
            $destinationSectorId = $additionalData['destinationSectorId'] ?? $additionalData['sectorId'];
            $estimatedOverheadCost = (float) ($additionalData['estimatedOverheadCost'] ?? $bom->overheadCost ?? 0);

            $wo = WorkOrder::create([
                'workOrderNo' => $this->generateWorkOrderNo(),
                'companyId' => $company->id,
                'sectorId' => $additionalData['sectorId'],
                'destinationSectorId' => $destinationSectorId,
                'bomId' => $bom->id,
                'productId' => $bom->productId,
                'plannedQty' => $qty,
                'uom' => $additionalData['uom'] ?? $bom->outputUom ?? null,
                'productionType' => $additionalData['productionType'] ?? null,
                'plannedStartDate' => $additionalData['plannedStartDate'],
                'plannedEndDate' => $additionalData['plannedEndDate'],
                'instructions' => $additionalData['instructions'] ?? null,
                'remarks' => $additionalData['remarks'] ?? null,
                'createdBy' => auth()->id() ?? 1,
                'estimatedMaterialCost' => (float) ($bom->materialCost ?? 0),
                'estimatedLaborCost' => (float) ($bom->laborCost ?? 0),
                'estimatedOverheadCost' => $estimatedOverheadCost,
                'totalEstimatedCost' => (float) ($bom->materialCost ?? 0) + (float) ($bom->laborCost ?? 0) + $estimatedOverheadCost,
            ]);

            // Phase G3a perf: build the row set in one pass and bulk-insert via
            // createMany() instead of one INSERT per BOM item.
            $rows = [];
            foreach ($bom->items as $item) {
                $requiredQty = ($item->quantityWithScrap / $bom->outputQty) * $qty;
                $rows[] = [
                    'bomItemId' => $item->id,
                    'productId' => $item->productId,
                    'requiredQty' => $requiredQty,
                    'uomId' => $item->uomId,
                    'conversionFactor' => (float) ($item->conversionFactor ?? 1),
                    'baseQuantity' => (float) (($item->requiredQty ?? 0) * (float) ($item->conversionFactor ?? 1)),
                    'unitCost' => $item->unitCost,
                    'totalCost' => $requiredQty * $item->unitCost,
                    'destinationSectorId' => $destinationSectorId,
                ];
            }
            if (! empty($rows)) {
                $wo->items()->createMany($rows);
            }

            return $wo->fresh(['items.product', 'product', 'sector']);
        });
    }

    public function update(WorkOrder $wo, array $data): WorkOrder
    {
        if ($wo->status !== self::STATUS_DRAFT) {
            throw new Exception('Only draft WO can be updated.');
        }

        $data['updatedBy'] = $data['updatedBy'] ?? auth()->id();
        $data['destinationSectorId'] = $data['destinationSectorId'] ?? $data['sectorId'] ?? $wo->sectorId;
        $wo->update($data);
        $wo->refresh();

        // Recompute total estimated cost if any estimate component changed.
        if (array_intersect_key($data, array_flip(['estimatedMaterialCost', 'estimatedLaborCost', 'estimatedOverheadCost']))) {
            $wo->totalEstimatedCost = (float) ($wo->estimatedMaterialCost ?? 0)
                + (float) ($wo->estimatedLaborCost ?? 0)
                + (float) ($wo->estimatedOverheadCost ?? 0);
            $wo->save();
        }

        // Enforce the destination-sector invariant on all work-order line items.
        $wo->items()->update(['destinationSectorId' => $wo->sectorId]);

        return $wo->fresh();
    }

    public function updateItem(WorkOrderItem $item, array $data): WorkOrderItem
    {
        $workOrder = $item->workOrder;
        if ($workOrder && $this->isImmutableStatus($workOrder->status)) {
            throw new Exception('Completed or closed work orders cannot be modified.');
        }

        $allowed = ['requiredQty', 'allocatedQty', 'issuedQty', 'consumedQty', 'returnedQty', 'uomId', 'conversionFactor', 'baseQuantity', 'unitCost', 'totalCost', 'status', 'extraItemReason'];
        $payload = array_intersect_key($data, array_flip($allowed));

        if ($workOrder) {
            $payload['destinationSectorId'] = $workOrder->sectorId;
        }

        if (empty($payload)) {
            return $item;
        }

        return DB::transaction(function () use ($item, $payload, $workOrder) {
            // Recompute base quantity when inputs that define it are touched.
            if (
                array_key_exists('requiredQty', $payload)
                || array_key_exists('conversionFactor', $payload)
                || array_key_exists('uomId', $payload)
            ) {
                $requiredQty = (float) ($payload['requiredQty'] ?? $item->requiredQty);
                $factor = (float) ($payload['conversionFactor'] ?? $item->conversionFactor ?? 1);
                $payload['baseQuantity'] = $requiredQty * $factor;
                $payload['totalCost'] = $requiredQty * ((float) ($payload['unitCost'] ?? $item->unitCost ?? 0));
            }

            if (
                $workOrder
                && array_key_exists('issuedQty', $payload)
                && $workOrder->localStocks()->exists()
            ) {
                $this->localStockService->syncIssuedPlan(
                    $workOrder,
                    $item,
                    (float) $payload['issuedQty']
                );
            }

            $item->update($payload);

            return $item->fresh();
        });
    }

    public function addItem(WorkOrder $wo, array $data): WorkOrderItem
    {
        if ($wo->status !== self::STATUS_IN_PROGRESS) {
            throw new Exception('Extra items can only be added when the work order is in progress.');
        }

        return DB::transaction(function () use ($wo, $data) {
            $issuedQty = (float) ($data['issuedQty'] ?? 0);
            $product = \App\Models\Product::findOrFail($data['productId']);
            $uomId = (int) ($data['uomId'] ?? $product->unitId ?? 0);
            $conversionFactor = (float) ($data['conversionFactor'] ?? 1);
            $baseQuantity = $issuedQty * $conversionFactor;

            $local = \App\Models\WorkOrderStock::query()->firstOrCreate(
                [
                    'workOrderId' => $wo->id,
                    'productId' => $data['productId'],
                ],
                [
                    'companyId' => $wo->companyId,
                    'sectorId' => $wo->sectorId,
                    'quantity' => 0,
                    'issuedToProductionQty' => 0,
                    'consumedQty' => 0,
                    'returnedQty' => 0,
                ]
            );

            if ($baseQuantity > (float) $local->quantity + 0.0001) {
                throw new Exception(
                    'Cannot set issued qty above local work-order stock. Top up or request materials first.'
                );
            }

            $item = $wo->items()->create([
                'productId' => $data['productId'],
                'requiredQty' => $data['requiredQty'],
                'issuedQty' => $issuedQty,
                'uomId' => $uomId,
                'conversionFactor' => $conversionFactor,
                'baseQuantity' => (float) $data['requiredQty'] * $conversionFactor,
                'sectorId' => $wo->sectorId,
                'destinationSectorId' => $wo->sectorId,
                'isExtraItem' => true,
                'extraItemReason' => $data['extraItemReason'],
                'status' => 'pending',
            ]);

            // Track who added this extra item (when = created_at). Set directly so it
            // works even if the column is not in WorkOrderItem::$fillable.
            $item->extraItemAddedBy = auth()->id();
            $item->save();

            if ($issuedQty > 0) {
                $this->localStockService->syncIssuedPlan($wo, $item, $issuedQty);
            }

            return $item;
        });
    }

    public function delete(WorkOrder $wo): bool
    {
        if ($wo->status !== self::STATUS_DRAFT) {
            throw new Exception('Only draft WO can be deleted.');
        }

        return (bool) $wo->delete();
    }

    // WORKFLOW

    public function submit(WorkOrder $wo): WorkOrder
    {
        if ($wo->status !== self::STATUS_DRAFT) {
            throw new Exception('Invalid state transition.');
        }

        $wo->update([
            'status' => self::STATUS_PENDING_APPROVAL,
            'submittedBy' => auth()->id(),
        ]);

        return $wo;
    }

    public function approve(WorkOrder $wo, int $userId): WorkOrder
    {
        if ($wo->status !== self::STATUS_PENDING_APPROVAL) {
            throw new Exception('WO not pending approval.');
        }

        $wo->update([
            'status' => self::STATUS_APPROVED,
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);

        return $wo;
    }

    public function release(WorkOrder $wo, int $userId): WorkOrder
    {
        if ($wo->status !== self::STATUS_APPROVED) {
            throw new Exception('WO must be approved.');
        }

        return DB::transaction(function () use ($wo, $userId) {
            $wo->update([
                'status' => self::STATUS_RELEASED,
                'releasedBy' => $userId,
                'releasedAt' => now(),
            ]);

            $this->localStockService->fundOnRelease($wo->fresh('items'), $userId);

            return $wo->fresh(['items', 'localStocks.product']);
        });
    }

    public function start(WorkOrder $wo): WorkOrder
    {
        if (! in_array($wo->status, [self::STATUS_RELEASED, self::STATUS_MATERIALS_ALLOCATED], true)) {
            throw new Exception('Cannot start.');
        }

        $wo->update([
            'status' => self::STATUS_IN_PROGRESS,
            'actualStartDate' => now(),
            'startedAt' => now(),
        ]);

        return $wo;
    }

    public function hold(WorkOrder $wo, string $reason): WorkOrder
    {
        if ($wo->status !== self::STATUS_IN_PROGRESS) {
            throw new Exception('Only in-progress work orders can be put on hold.');
        }

        $wo->update([
            'status' => self::STATUS_ON_HOLD,
            'remarks' => $reason,
        ]);

        return $wo;
    }

    public function resume(WorkOrder $wo): WorkOrder
    {
        if ($wo->status !== self::STATUS_ON_HOLD) {
            throw new Exception('Only on-hold work orders can be resumed.');
        }

        $wo->update(['status' => self::STATUS_IN_PROGRESS]);

        return $wo;
    }

    public function completeIfFullyProduced(WorkOrder $wo): WorkOrder
{
    $wo->refresh();

    if ($wo->status !== self::STATUS_IN_PROGRESS) {
        return $wo;
    }

    $totalProduced = (float) $wo->completedQty
        + (float) $wo->rejectedQty
        + (float) $wo->reworkedQty;

    if ($totalProduced + 0.0001 < (float) $wo->plannedQty) {
        return $wo;
    }

    return $this->complete($wo);
}

public function complete(WorkOrder $wo, ?int $userId = null, bool $allowShort = false): WorkOrder
    {
        if ($wo->status === self::STATUS_CLOSED) {
            throw new Exception('Closed work orders cannot be completed.');
        }

        if ($wo->status === self::STATUS_COMPLETED) {
            return $wo->fresh();
        }

        $totalProduced = (float) $wo->completedQty
            + (float) $wo->rejectedQty
            + (float) $wo->reworkedQty;

        // if ($totalProduced < $wo->plannedQty) {
        //     throw new Exception('Production not fully completed.');
        // }
        if (! $allowShort && $totalProduced < $wo->plannedQty) {
        throw new Exception('Production not fully completed.');
    }

        $userId = $userId ?? auth()->id();

        return DB::transaction(function () use ($wo, $userId) {
            $wo->refresh();

            if ($wo->status === self::STATUS_COMPLETED) {
                return $wo->fresh();
            }

            if ($wo->status === self::STATUS_CLOSED) {
                throw new Exception('Closed work orders cannot be completed.');
            }

            $outputs = ProductionOutput::query()
            ->where('workOrderId', $wo->id)
            ->where('status', 'posted')          // was: ->where('status', '!=', 'reversed')
            ->where('goodQty', '>', 0)
            ->get();

            foreach ($outputs as $output) {
                $alreadyPosted = StockLedger::query()
                    ->where('referenceNo', $output->outputNo)
                    ->where('transactionType', 'production_in')
                    ->where('documentType', ProductionOutput::class)
                    ->where('documentId', $output->id)
                    ->exists();

                if ($alreadyPosted) {
                    continue;
                }

                $this->productionService->createStockFromOutput($output);
            }

            $this->localStockService->finalizeConsumeOnComplete($wo, $userId);

            $wo->update([
                'status' => self::STATUS_COMPLETED,
                'actualEndDate' => $wo->actualEndDate ?? now(),
                'completedAt' => $wo->completedAt ?? now(),
            ]);

            // Return any leftover local stock to the source sector after completion.
            $this->localStockService->returnUnused($wo, $userId);

            return $wo->fresh();
        });
    }

    public function close(WorkOrder $wo): WorkOrder
    {
        if ($wo->status !== self::STATUS_COMPLETED) {
            throw new Exception('WO must be completed first.');
        }

        $wo->update(['status' => self::STATUS_CLOSED]);

        return $wo;
    }

    public function cancel(WorkOrder $wo, string $reason): WorkOrder
    {
        $this->ensureMutable($wo);

         $draftOutputs = ProductionOutput::query()
        ->where('workOrderId', $wo->id)
        ->where('status', 'draft')
        ->pluck('outputNo');

    if ($draftOutputs->isNotEmpty()) {
        throw new Exception(
            'Cancel the production output first (' . $draftOutputs->implode(', ') . ') before cancelling this work order.'
        );
    }

    $postedOutputs = ProductionOutput::query()
        ->where('workOrderId', $wo->id)
        ->where('status', 'posted')
        ->pluck('outputNo');

    if ($postedOutputs->isNotEmpty()) {
        throw new Exception(
            'Posted production output exists (' . $postedOutputs->implode(', ') . '). Reverse it first before cancelling this work order.'
        );
    }

    return DB::transaction(function () use ($wo, $reason) {
            $this->localStockService->restoreOnCancel($wo, auth()->id());

            $wo->update([
                'status' => self::STATUS_CANCELLED,
                'remarks' => $reason,
            ]);

            return $wo->fresh(['items', 'localStocks']);
        });
    }

    public function getLocalStockService(): WorkOrderLocalStockService
    {
        return $this->localStockService;
    }

    // material

    public function allocateMaterials(WorkOrder $wo): WorkOrder
    {
        if (! in_array($wo->status, [self::STATUS_RELEASED, self::STATUS_MATERIALS_ALLOCATED], true)) {
            throw new Exception('Materials can only be allocated for released work orders.');
        }

        return DB::transaction(function () use ($wo) {
            foreach ($wo->items as $item) {
                $item->allocatedQty = $item->requiredQty;
                $item->status = 'allocated';
                $item->save();
            }

            $wo->update(['status' => self::STATUS_MATERIALS_ALLOCATED]);

            return $wo->fresh('items');
        });
    }

    public function releaseMaterials(WorkOrder $wo, ?int $sourceSectorId = null): WorkOrder
    {
        if ($wo->status !== self::STATUS_MATERIALS_ALLOCATED) {
            throw new Exception('Materials can only be released after allocation.');
        }

        $sourceSectorId = $sourceSectorId ?? $wo->sectorId;

        return DB::transaction(function () use ($wo, $sourceSectorId) {
            $wo->loadMissing(['localStocks.product', 'items.product']);

            // Top up any product whose local stock is still short before releasing it.
            $topUpRows = [];
            foreach ($wo->items as $item) {
                $local = $wo->localStocks->firstWhere('productId', $item->productId);
                $localQty = $local ? (float) $local->quantity : 0.0;
                $requiredBase = $this->localStockService->itemBaseQuantity($item);

                if ($localQty < $requiredBase - 0.0001) {
                    $factor = (float) ($item->conversionFactor ?: 1);
                    $shortfallBase = $requiredBase - $localQty;
                    $qty = $factor > 0.0001 ? $shortfallBase / $factor : $shortfallBase;

                    $topUpRows[] = [
                        'productId' => (int) $item->productId,
                        'qty' => $qty,
                    ];
                }
            }

            if (! empty($topUpRows)) {
                $this->localStockService->topUp($wo, $topUpRows, auth()->id(), $sourceSectorId);
                $wo->loadMissing('localStocks');
            }

            $shortfallProducts = [];

            foreach ($wo->items as $item) {
                $local = $wo->localStocks->firstWhere('productId', $item->productId);
                $localQty = $local ? (float) $local->quantity : 0.0;
                $requiredBase = $this->localStockService->itemBaseQuantity($item);

                if ($localQty < $requiredBase - 0.0001) {
                    $shortfallProducts[] = $item->product?->productName ?? ('Product #'.$item->productId);

                    continue;
                }

                $item->status = 'issued';
                $item->issuedQty = (float) $item->allocatedQty;
                $item->save();

                if ($wo->localStocks()->exists()) {
                    $this->localStockService->syncIssuedPlan($wo, $item, (float) $item->issuedQty, auth()->id());
                }
            }

            if (! empty($shortfallProducts)) {
                throw new Exception(
                    'Cannot release materials; the following products still have a local stock shortfall: '
                    .implode(', ', $shortfallProducts)
                    .'. Top up or request materials first.'
                );
            }

            return $wo->fresh('items', 'localStocks');
        });
    }

    public function createMaterialIssue(WorkOrder $wo): MaterialIssue
    {
        if (! in_array($wo->status, [self::STATUS_MATERIALS_ALLOCATED, self::STATUS_IN_PROGRESS], true)) {
            throw new Exception('Material issue can only be created after materials are allocated.');
        }

        return MaterialIssue::create([
            'workOrderId' => $wo->id,
            'issueDate' => now(),
            'issuedBy' => auth()->id() ?? 1,
        ]);
    }

    public function consumeMaterials(WorkOrder $wo, array $consumedItems): WorkOrder
    {
        if ($wo->status !== self::STATUS_IN_PROGRESS) {
            throw new Exception('Materials can only be consumed when the work order is in progress.');
        }

        return DB::transaction(function () use ($wo, $consumedItems) {
            foreach ($consumedItems as $data) {
                $item = $wo->items()->findOrFail($data['itemId']);
                $qty = (float) $data['qty'];

                $remainingIssuedQty = $this->getRemainingIssuedQty($item);

                if ($qty > $remainingIssuedQty + 0.0001) {
                    throw new Exception("Cannot consume more than the remaining issued quantity for work-order item {$item->id}.");
                }

                $item->consumedQty = (float) $item->consumedQty + $qty;
                $item->status = $this->resolveMaterialStatus($item);
                $item->save();
            }

            return $wo->fresh('items');
        });
    }

    public function returnMaterials(WorkOrder $wo, array $items): WorkOrder
    {
        if ($wo->status !== self::STATUS_IN_PROGRESS) {
            throw new Exception('Materials can only be returned when the work order is in progress.');
        }

        return DB::transaction(function () use ($wo, $items) {
            foreach ($items as $data) {
                $item = $wo->items()->findOrFail($data['itemId']);
                $qty = (float) $data['qty'];

                $remainingIssuedQty = $this->getRemainingIssuedQty($item);

                if ($qty > $remainingIssuedQty + 0.0001) {
                    throw new Exception("Cannot return more than the remaining issued quantity for work-order item {$item->id}.");
                }

                $item->returnedQty = (float) $item->returnedQty + $qty;
                $item->status = $this->resolveMaterialStatus($item);
                $item->save();
            }

            return $wo->fresh('items');
        });
    }

    // PRODUCTION

    public function recordOutput(WorkOrder $wo, array $outputData): ProductionOutput
    {
        $this->ensureMutable($wo);

        return $this->productionService->recordOutput($wo, $outputData);
    }

    public function getOutputs(WorkOrder $wo): Collection
    {
        return ProductionOutput::where('workOrderId', $wo->id)
            ->with(['product', 'sector'])
            ->latest()
            ->get();
    }

    public function recordScrap(WorkOrder $wo, array $scrapData): void
    {
        $this->ensureMutable($wo);

        $wo->scrapQty += $scrapData['scrapQty'];
        $wo->save();
    }

    public function calculateActualCosts(WorkOrder $wo): array
    {
        $materialCost = $wo->items()->sum('totalCost');

        $wo->actualMaterialCost = $materialCost;
        $wo->totalActualCost =
            $wo->actualMaterialCost +
            $wo->actualLaborCost +
            $wo->actualOverheadCost;

        $wo->save();

        return [
            'materialCost' => $materialCost,
            'totalActualCost' => $wo->totalActualCost,
        ];
    }

    // QUERIES

    public function getPendingWorkOrders(): Collection
    {
        return WorkOrder::where('status', self::STATUS_PENDING_APPROVAL)->get();
    }

    public function getInProgressWorkOrders(): Collection
    {
        return WorkOrder::where('status', self::STATUS_IN_PROGRESS)->get();
    }

    public function getWorkOrdersByProduct(int $productId): Collection
    {
        return WorkOrder::where('productId', $productId)->get();
    }

    public function getSchedule(array $dateRange): Collection
    {
        return WorkOrder::whereBetween('plannedStartDate', $dateRange)->get();
    }

    // REPORTS

    public function getProductionAnalytics(array $filters): array
    {
        $totalProduced = WorkOrder::sum('completedQty');
        $totalScrap = WorkOrder::sum('scrapQty');

        return [
            'totalProduced' => $totalProduced,
            'totalScrap' => $totalScrap,
            'scrapRate' => $totalProduced > 0
                ? ($totalScrap / $totalProduced) * 100
                : 0,
        ];
    }

    public function getAnalytics(array $filters): array
    {
        return $this->getProductionAnalytics($filters);
    }

    public function getVarianceReport(WorkOrder $wo): array
    {
        $estimated = $wo->totalEstimatedCost;
        $actual = $wo->totalActualCost;

        return [
            'estimated' => $estimated,
            'actual' => $actual,
            'variance' => $actual - $estimated,
        ];
    }

    public function generateVarianceReport(WorkOrder $wo): array
    {
        return $this->getVarianceReport($wo);
    }

    // NUMBER GENERATOR
    public function generateWorkOrderNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "WO-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = WorkOrder::withTrashed()
                ->where('workOrderNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->workOrderNo, $prefixLen)) + 1
                : 1;

            return $prefix.str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }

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

            return $prefix.str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }

    private function getRemainingIssuedQty(WorkOrderItem $item): float
    {
        return max(
            0,
            (float) $item->issuedQty - (float) $item->consumedQty - (float) $item->returnedQty
        );
    }

    private function resolveMaterialStatus(WorkOrderItem $item): string
    {
        $issuedQty = (float) $item->issuedQty;
        $consumedQty = (float) $item->consumedQty;
        $returnedQty = (float) $item->returnedQty;

        if ($issuedQty > 0 && $consumedQty > 0 && ($consumedQty + $returnedQty) >= ($issuedQty - 0.0001)) {
            return 'consumed';
        }

        if ($issuedQty > 0 && $returnedQty > 0 && $consumedQty <= 0.0001 && $returnedQty >= ($issuedQty - 0.0001)) {
            return 'returned';
        }

        if ((float) $item->allocatedQty > 0 && $issuedQty <= 0.0001) {
            return 'allocated';
        }

        if ($issuedQty > 0) {
            return 'issued';
        }

        return 'pending';
    }

    public function updatePriority(WorkOrder $wo, array $data): WorkOrder
    {
        $this->ensureMutable($wo);

        $wo->update([
            'priority' => $data['priority'],
            'plannedStartDate' => $data['plannedStartDate'] ?? $wo->plannedStartDate,
            'plannedEndDate' => $data['plannedEndDate'] ?? $wo->plannedEndDate,
        ]);

        return $wo->fresh();
    }

    private function ensureMutable(WorkOrder $wo): void
    {
        if ($this->isImmutableStatus($wo->status)) {
            throw new Exception('Completed or closed work orders cannot be modified.');
        }
    }

    private function isImmutableStatus(?string $status): bool
    {
        return in_array($status, [self::STATUS_COMPLETED, self::STATUS_CLOSED], true);
    }
}