<?php

namespace App\Services;

use App\Models\ProductRequest;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Models\WorkOrderStock;
use App\Models\WorkOrderStockMovement;
use Exception;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class WorkOrderLocalStockService
{
    public function __construct(
        private StockService $stockService,
        private ProductRequestService $productRequestService
    ) {
    }

    public function itemBaseQuantity(WorkOrderItem $item): float
    {
        if ((float) $item->baseQuantity > 0.0001) {
            return (float) $item->baseQuantity;
        }

        $factor = (float) ($item->conversionFactor ?: 1);

        return (float) $item->requiredQty * $factor;
    }

    private function toBaseQuantity(int $productId, ?int $uomId, float $qty): float
    {
        if (!$uomId || $qty <= 0.0001) {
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

    /**
     * On WO release: create local stock rows and pull available sector stock (partial OK).
     */
    public function fundOnRelease(WorkOrder $wo, ?int $userId = null): Collection
    {
        $wo->loadMissing('items');
        $userId = $userId ?? auth()->id();

        return DB::transaction(function () use ($wo, $userId) {
            $results = collect();

            foreach ($wo->items as $item) {
                $item->allocatedQty = $item->requiredQty;
                if ($item->status === 'pending' || empty($item->status)) {
                    $item->status = 'allocated';
                }
                $item->save();

                $local = $this->getOrCreateLocalStock($wo, (int) $item->productId);

                $requiredBase = $this->itemBaseQuantity($item);
                $needed = max($requiredBase - (float) $local->quantity, 0);

                if ($needed > 0.0001) {
                    $funded = $this->pullFromSector($wo, $local, $needed, WorkOrderStockMovement::REASON_RELEASE_FUND, $userId);
                    $local->refresh();
                } else {
                    $funded = 0.0;
                }

                $results->push([
                    'productId' => (int) $item->productId,
                    'workOrderItemId' => $item->id,
                    'requiredQty' => (float) $item->requiredQty,
                    'fundedQty' => (float) $local->quantity,
                    'shortfallQty' => max($requiredBase - (float) $local->quantity, 0),
                    'justFunded' => $funded,
                ]);
            }

            return $results;
        });
    }

    /**
     * Top up local stock from production sector available pool.
     *
     * @param  array<int, array{productId:int, qty:float|int}>  $items
     */
    public function topUp(WorkOrder $wo, array $items, ?int $userId = null, ?int $sourceSectorId = null): Collection
    {
        $this->ensureLocalStockMutable($wo);
        $userId = $userId ?? auth()->id();
        $sourceSectorId = $sourceSectorId ?? $wo->sectorId;

        $wo->loadMissing(['items.unit', 'items.product.unit']);

        return DB::transaction(function () use ($wo, $items, $userId, $sourceSectorId) {
            $results = collect();

            foreach ($items as $row) {
                $productId = (int) $row['productId'];
                $qty = (float) $row['qty'];
                if ($qty <= 0.0001) {
                    continue;
                }

                $productItems = $wo->items->where('productId', $productId);
                $firstItem = $productItems->first();
                // The frontend sends the top-up quantity in the operational UOM.
                // Fall back to the product base unit if the item has no UOM.
                $uomId = $firstItem?->uomId ? (int) $firstItem->uomId : null;
                $qtyBase = $this->toBaseQuantity($productId, $uomId, $qty);

                $local = $this->getOrCreateLocalStock($wo, $productId, $sourceSectorId);
                $funded = $this->pullFromSector($wo, $local, $qtyBase, WorkOrderStockMovement::REASON_TOP_UP, $userId, $sourceSectorId);
                $local->refresh();

                $required = (float) $productItems->sum('requiredQty');
                $requiredBase = $productItems->sum(fn (WorkOrderItem $i) => $this->itemBaseQuantity($i));

                $uomName = $firstItem?->unit?->name ?? $firstItem?->product?->unit?->name ?? '';

                $results->push([
                    'productId' => $productId,
                    'requestedQty' => $qty,
                    'fundedQty' => $funded,
                    'localQuantity' => (float) $local->quantity,
                    'shortfallQty' => max($requiredBase - (float) $local->quantity, 0),
                    'uomName' => $uomName,
                ]);

                // Once material is locally funded, automatically sync the issued-to-production
                // plan so the local stock "Issued" column and completion consumption are correct.
                $totalIssued = (float) $productItems->sum('issuedQty');
                if ($firstItem && $totalIssued > 0.0001) {
                    $this->syncIssuedPlan($wo, $firstItem, (float) $firstItem->issuedQty, $userId);
                    $local->refresh();
                }
            }

            if ($results->isNotEmpty() && $results->every(fn ($r) => ((float) ($r['fundedQty'] ?? 0)) <= 0.0001)) {
                throw new Exception(
                    'No available stock in the selected sector to top up any of the requested materials. The selected sector may not contain stock for these products, or the existing stock is reserved/used.'
                );
            }

            return $results;
        });
    }

    /**
     * Sync issued planning qty (in base UOM) against local stock (issued ≤ local quantity).
     */
    public function syncIssuedPlan(WorkOrder $wo, WorkOrderItem $item, float $issuedQty, ?int $userId = null): WorkOrderStock
    {
        $local = WorkOrderStock::query()
            ->where('workOrderId', $wo->id)
            ->where('productId', $item->productId)
            ->first();

        if (!$local) {
            throw new Exception('Local production stock is not assigned for this product. Fund or top up local stock first.');
        }

        $wo->loadMissing('items');

        $productItems = $wo->items->where('productId', $item->productId);

        // Recompute the total *base* issued quantity across all items for this product,
        // using the supplied $issuedQty for the item currently being edited.
        $issuedBase = $productItems->sum(function (WorkOrderItem $i) use ($item, $issuedQty) {
            $qty = ($i->id === $item->id || (int) $i->id === (int) $item->id)
                ? $issuedQty
                : (float) $i->issuedQty;
            $factor = (float) ($i->conversionFactor ?: 1);

            return $qty * $factor;
        });

        if ($issuedBase > (float) $local->quantity + 0.0001) {
            throw new Exception(sprintf(
                'Cannot issue more than local stock quantity. Local (base): %s, requested issued (base): %s.',
                $local->quantity,
                $issuedBase
            ));
        }

        $previous = (float) $local->issuedToProductionQty;
        $local->issuedToProductionQty = $issuedBase;
        $local->save();

        if (abs($previous - $issuedBase) > 0.0001) {
            WorkOrderStockMovement::create([
                'workOrderStockId' => $local->id,
                'workOrderId' => $wo->id,
                'productId' => $local->productId,
                'qty' => $issuedBase,
                'direction' => 'out',
                'reason' => WorkOrderStockMovement::REASON_ISSUE_PLAN,
                'createdBy' => $userId ?? auth()->id(),
            ]);
        }

        return $local->fresh();
    }

    /**
     * On completion, reconcile item quantities with consumption ALREADY posted
     * to production outputs. Do not consume remaining material here: there is
     * no output to charge for a REASON_CONSUME_FINALIZE movement, so that would
     * create uncosted raw-material consumption and prevent returning unused stock.
     *
     * WorkOrderService::complete() calls returnUnused() after this method.
     */
    public function finalizeConsumeOnComplete(WorkOrder $wo, ?int $userId = null): void
    {
        $wo->loadMissing('localStocks', 'items');

        foreach ($wo->localStocks as $local) {
            $productItems = $wo->items->where('productId', (int) $local->productId);
            $totalProductBase = (float) $productItems->sum(
                fn (WorkOrderItem $item) => $this->itemBaseQuantity($item)
            );
            $finalConsumedBase = (float) $local->consumedQty;

            $productItems->each(function (WorkOrderItem $item) use ($finalConsumedBase, $totalProductBase) {
                $itemBase = $this->itemBaseQuantity($item);
                $factor = (float) ($item->conversionFactor ?: 1);

                if ($totalProductBase > 0.0001) {
                    $opConsumed = $factor > 0.0001
                        ? ($finalConsumedBase * ($itemBase / $totalProductBase)) / $factor
                        : $finalConsumedBase;
                    $item->consumedQty = min((float) $item->requiredQty, $opConsumed);
                } else {
                    $item->consumedQty = 0;
                }

                $item->status = $this->resolveWorkOrderItemStatus($item);
                $item->save();
            });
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

    /**
     * Return unused local stock (quantity − issued, not yet returned) to sector available.
     * Completed WOs only (v1).
     */
    public function returnUnused(WorkOrder $wo, ?int $userId = null): Collection
    {
        if ($wo->status !== 'completed') {
            throw new Exception('Unused local stock can only be returned after the work order is completed.');
        }

        $userId = $userId ?? auth()->id();

        return DB::transaction(function () use ($wo, $userId) {
            $wo->loadMissing(['localStocks.product', 'localStocks.movements.stockLedger']);
            $results = collect();

            foreach ($wo->localStocks as $local) {
                $inMovements = WorkOrderStockMovement::query()
                    ->where('workOrderStockId', $local->id)
                    ->where('direction', 'in')
                    ->where('remainingQty', '>', 0.0001)
                    ->orderByDesc('id')
                    ->get();

                if ($inMovements->isEmpty()) {
                    continue;
                }

                $totalReturned = 0.0;

                foreach ($inMovements as $in) {
                    $returnQty = (float) $in->remainingQty;
                    if ($returnQty <= 0.0001) {
                        continue;
                    }

                    $batchNo = $in->stockLedger?->batchNo ?? $in->stockLedger?->stock?->batchNo ?? null;
                    $lotNo = $in->stockLedger?->lotNo ?? $in->stockLedger?->stock?->lotNo ?? null;
                    $unitCost = (float) ($in->unitCost > 0.0001 ? $in->unitCost : $in->stockLedger?->unitCost ?? 0);

                    $ledgerId = $this->pushToSector(
                        $wo,
                        $local,
                        $returnQty,
                        WorkOrderStockMovement::REASON_RETURN_TO_SECTOR,
                        $userId,
                        $batchNo,
                        $lotNo,
                        $unitCost
                    );

                    $in->remainingQty = 0;
                    $in->save();

                    WorkOrderStockMovement::create([
                        'workOrderStockId' => $local->id,
                        'workOrderId' => $wo->id,
                        'productId' => $local->productId,
                        'qty' => $returnQty,
                        'unitCost' => $unitCost,
                        'direction' => 'out',
                        'reason' => WorkOrderStockMovement::REASON_RETURN_TO_SECTOR,
                        'stockLedgerId' => $ledgerId,
                        'sourceMovementId' => $in->id,
                        'createdBy' => $userId,
                    ]);

                    $totalReturned += $returnQty;
                }

                if ($totalReturned <= 0.0001) {
                    continue;
                }

                $local->returnedQty = (float) $local->returnedQty + $totalReturned;
                $local->save();

                $item = $wo->items()->where('productId', $local->productId)->first();
                if ($item) {
                    $item->returnedQty = (float) $item->returnedQty + $totalReturned;
                    $item->save();
                }

                $results->push([
                    'productId' => (int) $local->productId,
                    'returnedQty' => $totalReturned,
                    'product' => $local->product,
                ]);
            }

            return $results;
        });
    }

    /**
     * Restore all remaining on-hand local qty to sector on cancel.
     */
    public function restoreOnCancel(WorkOrder $wo, ?int $userId = null): void
    {
        $userId = $userId ?? auth()->id();

        DB::transaction(function () use ($wo, $userId) {
            $wo->loadMissing(['localStocks']);

            foreach ($wo->localStocks as $local) {
                $inMovements = WorkOrderStockMovement::query()
                    ->where('workOrderStockId', $local->id)
                    ->where('direction', 'in')
                    ->where('remainingQty', '>', 0.0001)
                    ->orderByDesc('id')
                    ->get();

                if ($inMovements->isEmpty()) {
                    continue;
                }

                $totalReturned = 0.0;

                foreach ($inMovements as $in) {
                    $returnQty = (float) $in->remainingQty;
                    if ($returnQty <= 0.0001) {
                        continue;
                    }

                    $batchNo = $in->stockLedger?->batchNo ?? $in->stockLedger?->stock?->batchNo ?? null;
                    $lotNo = $in->stockLedger?->lotNo ?? $in->stockLedger?->stock?->lotNo ?? null;
                    $unitCost = (float) ($in->unitCost > 0.0001 ? $in->unitCost : $in->stockLedger?->unitCost ?? 0);

                    $ledgerId = $this->pushToSector(
                        $wo,
                        $local,
                        $returnQty,
                        WorkOrderStockMovement::REASON_CANCEL_RESTORE,
                        $userId,
                        $batchNo,
                        $lotNo,
                        $unitCost
                    );

                    $in->remainingQty = 0;
                    $in->save();

                    WorkOrderStockMovement::create([
                        'workOrderStockId' => $local->id,
                        'workOrderId' => $wo->id,
                        'productId' => $local->productId,
                        'qty' => $returnQty,
                        'unitCost' => $unitCost,
                        'direction' => 'out',
                        'reason' => WorkOrderStockMovement::REASON_CANCEL_RESTORE,
                        'stockLedgerId' => $ledgerId,
                        'sourceMovementId' => $in->id,
                        'createdBy' => $userId,
                    ]);

                    $totalReturned += $returnQty;
                }

                if ($totalReturned <= 0.0001) {
                    continue;
                }

                $local->returnedQty = (float) $local->returnedQty + $totalReturned;
                $local->save();
            }
        });
    }

    /**
     * One-click product request for shortfall / extra materials.
     *
     * @param  array{items: array<int, array{productId:int, qty:float|int, departmentId?:int}>, departmentId?:int, toSectorId?:int, priority?:string, requiredDate?:string, reason?:string}  $data
     */
    public function requestMaterials(WorkOrder $wo, array $data, ?int $userId = null): ProductRequest
    {
        $userId = $userId ?? auth()->id();
        $items = $data['items'] ?? [];
        if (empty($items)) {
            throw new Exception('Add at least one material line to request.');
        }

        $departmentId = $data['departmentId'] ?? null;
        if (!$departmentId) {
            throw new Exception('departmentId is required to create a product request.');
        }

        $prItems = [];
        foreach ($items as $row) {
            $prItems[] = [
                'productId' => (int) $row['productId'],
                'departmentId' => (int) ($row['departmentId'] ?? $departmentId),
                'requestedQty' => (float) $row['qty'],
            ];
        }

        $payload = [
            'requestNo' => $this->productRequestService->generateRequestNo(),
            'requestType' => 'production',
            'companyId' => $wo->companyId,
            'sectorId' => $wo->sectorId,
            'toSectorId' => $data['toSectorId'] ?? null,
            'departmentId' => $departmentId,
            'workOrderId' => $wo->id,
            'priority' => $this->resolveProductRequestPriority($data['priority'] ?? null),
            'requiredDate' => $data['requiredDate'] ?? now()->toDateString(),
            'reason' => $data['reason'] ?? sprintf('Materials for work order %s', $wo->workOrderNo),
            'status' => 'draft',
            'createdBy' => $userId,
            'items' => $prItems,
        ];

        $request = $this->productRequestService->create($payload);

        foreach ($items as $row) {
            $this->getOrCreateLocalStock($wo, (int) $row['productId']);
        }

        return $request->load(['items.product', 'sector']);
    }

    private function resolveProductRequestPriority(?string $priority): string
    {
        $normalized = strtolower(trim((string) $priority));
        if ($normalized === 'normal' || $normalized === '') {
            return 'medium';
        }

        return $normalized;
    }

    public function getLocalStockSummary(WorkOrder $wo): array
    {
        $wo->loadMissing(['localStocks.product.unit', 'items.unit', 'localStocks.movements.stockLedger.stock']);

        $assigned = $wo->localStocks->isNotEmpty();
        $lines = $wo->localStocks->map(function (WorkOrderStock $local) use ($wo) {
            $required = (float) $wo->items
                ->where('productId', $local->productId)
                ->sum(fn (WorkOrderItem $i) => $this->itemBaseQuantity($i));
            $onHand = max((float) $local->quantity - (float) $local->returnedQty, 0);
            $issued = (float) $local->issuedToProductionQty;
            $consumed = (float) $local->consumedQty;
            $remainingUnconsumed = max($onHand - $consumed, 0);
            $remainingRequired = max($required - $consumed - (float) $local->returnedQty, 0);

            $firstItem = $wo->items->firstWhere('productId', $local->productId);
            $uomId = $firstItem?->uomId ?? $local->product?->unitId;
            $uomName = $firstItem?->unit?->name ?? $local->product?->unit?->name ?? '';
            $conversionFactor = (float) ($firstItem?->conversionFactor ?? $local->product?->conversionFactor ?? 1);

            // Which sector batch(es) actually funded this product's local stock —
            // same batch-level detail the work-order create screen previews via
            // FIFO, but here it's the batches that were really pulled (from the
            // "in" WorkOrderStockMovement rows), not a live re-run against
            // whatever stock happens to remain in the sector right now.
            $batches = $local->movements
                ->where('direction', 'in')
                ->filter(fn ($m) => (float) $m->qty > 0.0001)
                ->groupBy(fn ($m) => $m->stockLedger?->batchNo ?? $m->stockLedger?->stock?->batchNo ?? null)
                ->map(function ($group, $batchNo) {
                    $qty = (float) $group->sum('qty');
                    $unitCost = $qty > 0.0001
                        ? (float) $group->sum(fn ($m) => (float) $m->qty * (float) $m->unitCost) / $qty
                        : 0.0;

                    return [
                        'batchNo' => $batchNo,
                        'qty' => $qty,
                        'unitCost' => $unitCost,
                    ];
                })
                ->filter(fn (array $b) => !empty($b['batchNo']))
                ->values();

            return [
                'id' => $local->id,
                'productId' => (int) $local->productId,
                'product' => $local->product,
                'quantity' => (float) $local->quantity,
                'onHandQty' => $onHand,
                'issuedToProductionQty' => $issued,
                'consumedQty' => $consumed,
                'returnedQty' => (float) $local->returnedQty,
                'remainingUnconsumedQty' => $remainingUnconsumed,
                'remainingAfterIssue' => max($onHand - min($issued, $onHand), 0),
                'unusedReturnableQty' => $local->unusedReturnableQty(),
                'requiredQty' => $required,
                'shortfallQty' => max($required - (float) $local->quantity, 0),
                'remainingRequiredQty' => $remainingRequired,
                'uomId' => $uomId,
                'uomName' => $uomName,
                'conversionFactor' => $conversionFactor,
                'batches' => $batches,
            ];
        })
        ->filter(fn (array $line) => ($line['remainingRequiredQty'] ?? 0) > 0.0001)
        ->values();

        return [
            'localStockAssigned' => $assigned,
            'items' => $lines,
            'hasShortfall' => $lines->contains(fn ($line) => ($line['shortfallQty'] ?? 0) > 0.0001),
            'hasLeftover' => $lines->contains(fn ($line) => ($line['unusedReturnableQty'] ?? 0) > 0.0001),
        ];
    }

    public function assertReadyForOutput(WorkOrder $wo): void
    {
        $wo->loadMissing(['localStocks.product', 'items.product']);

        if ($wo->items->isEmpty()) {
            return;
        }

        if ($wo->localStocks->isEmpty()) {
            throw new Exception('Allocate / fund local stock first (release the work order to fund local stock).');
        }

        foreach ($wo->items as $item) {
            $name = $item->product?->productName
                ?: $item->product?->name
                ?: ('Product #' . $item->productId);
            $local = $wo->localStocks->firstWhere('productId', (int) $item->productId);
            $available = $local
                ? max((float) $local->quantity - (float) $local->returnedQty - (float) $local->consumedQty, 0.0)
                : 0.0;
            $required = $this->itemBaseQuantity($item);
            $consumed = (float) $item->consumedQty * (float) ($item->conversionFactor ?: 1);
            $returned = (float) $item->returnedQty * (float) ($item->conversionFactor ?: 1);
            $remainingRequired = max($required - $consumed - $returned, 0);

            if ($remainingRequired > $available + 0.0001) {
                throw new Exception(
                    "Top up or request materials first — {$name} shortfall " . ($remainingRequired - $available) . '.'
                );
            }
        }
    }

    /**
     * Completed WOs with unused returnable local stock.
     */
    public function leftovers(?int $companyId = null, ?int $sectorId = null): Collection
    {
        $query = WorkOrder::query()
            ->where('status', 'completed')
            ->whereHas('localStocks', function ($q) {
                $q->whereRaw('("quantity" - COALESCE("returnedQty", 0) - LEAST(COALESCE("issuedToProductionQty", 0), "quantity" - COALESCE("returnedQty", 0))) > 0.0001');
            })
            ->with(['product', 'sector', 'localStocks.product']);

        if ($companyId) {
            $query->where('companyId', $companyId);
        }
        if ($sectorId) {
            $query->where('sectorId', $sectorId);
        }

        return $query->latest('completedAt')->get()->map(function (WorkOrder $wo) {
            $summary = $this->getLocalStockSummary($wo);
            $leftoverItems = collect($summary['items'])->filter(fn ($i) => ($i['unusedReturnableQty'] ?? 0) > 0.0001)->values();

            return [
                'workOrderId' => $wo->id,
                'workOrderNo' => $wo->workOrderNo,
                'status' => $wo->status,
                'sectorId' => $wo->sectorId,
                'sector' => $wo->sector,
                'product' => $wo->product,
                'completedAt' => $wo->completedAt,
                'leftoverItems' => $leftoverItems,
            ];
        })->filter(fn ($row) => $row['leftoverItems']->isNotEmpty())->values();
    }

    public function ensureHasLocalStock(WorkOrder $wo): void
    {
        if (!$wo->localStocks()->exists()) {
            throw new Exception('Local production stock is not assigned for this work order. Release the work order to fund local stock first.');
        }
    }

    private function ensureLocalStockMutable(WorkOrder $wo): void
    {
        if (in_array($wo->status, ['completed', 'closed', 'cancelled'], true)) {
            throw new Exception('Cannot change local stock for a completed, closed, or cancelled work order.');
        }
    }

    private function getOrCreateLocalStock(WorkOrder $wo, int $productId, ?int $sourceSectorId = null): WorkOrderStock
    {
        $sourceSectorId = $sourceSectorId ?? $wo->sectorId;

        $local = WorkOrderStock::query()->firstOrCreate(
            [
                'workOrderId' => $wo->id,
                'productId' => $productId,
            ],
            [
                'companyId' => $wo->companyId,
                'sectorId' => $sourceSectorId,
                'quantity' => 0,
                'issuedToProductionQty' => 0,
                'consumedQty' => 0,
                'returnedQty' => 0,
            ]
        );

        if ((int) $local->sectorId !== $sourceSectorId) {
            $local->sectorId = $sourceSectorId;
            $local->save();
        }

        return $local;
    }

    /**
     * Pull up to $qty from sector available stocks into WO local (FIFO-ish by availableQty desc).
     * Returns actual funded amount (may be less than requested).
     */
    private function pullFromSector(
        WorkOrder $wo,
        WorkOrderStock $local,
        float $qty,
        string $reason,
        ?int $userId,
        ?int $sourceSectorId = null,
    ): float {
        if ($qty <= 0) {
            return 0.0;
        }

        $sourceSectorId = $sourceSectorId ?? $wo->sectorId;

        $batches = Stock::query()
            ->where('productId', $local->productId)
            ->where('sectorId', $sourceSectorId)
            ->where(function ($q) {
                $q->where('stockPool', Stock::POOL_AVAILABLE)->orWhereNull('stockPool');
            })
            ->where(function ($q) {
                $q->where('stockCondition', '!=', 'used')->orWhereNull('stockCondition');
            })
            ->whereRaw('COALESCE("availableQty", 0) > 0')
            ->orderByRaw('COALESCE("acquiredAt", "created_at") ASC, "id" ASC')
            ->lockForUpdate()
            ->get();

        $remaining = $qty;
        $funded = 0.0;

        foreach ($batches as $stock) {
            if ($remaining <= 0.0001) {
                break;
            }

            $available = (float) $stock->getAvailableQty();
            if ($available <= 0) {
                continue;
            }

            $take = min($remaining, $available);
            $sourceKey = sprintf(
                'wo_local:%d:product:%d:%s:stock:%d:%s',
                $wo->id,
                $local->productId,
                $reason,
                $stock->id,
                uniqid('', true)
            );

            $unitCost = $this->resolveBatchUnitCost($stock);

            $this->stockService->removeStock([
                'stockId' => $stock->id,
                'quantity' => $take,
                'unitCost' => $unitCost,
                'referenceNo' => $wo->workOrderNo,
                'sourceKey' => $sourceKey,
                'transactionType' => 'issue',
                'documentType' => WorkOrder::class,
                'documentId' => $wo->id,
                'createdBy' => $userId,
                'lastMovementType' => 'wo_local_' . $reason,
                'usage' => 'issue',
            ]);

            $ledgerId = StockLedger::query()->where('sourceKey', $sourceKey)->value('id');

            $local->quantity = (float) $local->quantity + $take;
            $local->save();

            WorkOrderStockMovement::create([
                'workOrderStockId' => $local->id,
                'workOrderId' => $wo->id,
                'productId' => $local->productId,
                'qty' => $take,
                'unitCost' => $unitCost,
                'remainingQty' => $take,
                'direction' => 'in',
                'reason' => $reason,
                'stockLedgerId' => $ledgerId,
                'createdBy' => $userId,
            ]);

            $funded += $take;
            $remaining -= $take;
        }

        if ($funded > 0.0001) {
            app(StockValuationService::class)->calculateValuation(
                (int) $local->productId,
                (int) $sourceSectorId,
                'fifo',
                now()->toDateString()
            );

            // The real FIFO/average cost of what was just pulled is now known
            // (recorded on the WorkOrderStockMovement rows above). Push it back
            // onto the WorkOrderItem rows so unitCost/totalCost — and therefore
            // WorkOrder::calculateActualCosts() — reflect the running price
            // actually consumed, not the BOM's static recipe cost.
            $this->syncItemCostFromMovements($wo, (int) $local->productId);
        }

        return $funded;
    }

    /**
     * Recompute the quantity-weighted average unit cost actually paid for a
     * product on this work order, from the WorkOrderStockMovement "in" rows
     * written by pullFromSector(), and write it back onto every WorkOrderItem
     * row for that product (unitCost + totalCost).
     *
     * This is what keeps work-order/production costing in sync with the
     * running (average / batch-wise FIFO by sector) price instead of leaving
     * it pinned to the BOM's planning-time unitCost forever.
     */
    private function syncItemCostFromMovements(WorkOrder $wo, int $productId): void
    {
        $movements = WorkOrderStockMovement::query()
            ->where('workOrderId', $wo->id)
            ->where('productId', $productId)
            ->where('direction', 'in')
            ->whereNotNull('unitCost')
            ->get(['qty', 'unitCost']);

        $totalQty = (float) $movements->sum('qty');

        if ($totalQty <= 0.0001) {
            return;
        }

        $weightedCost = (float) $movements->sum(
            fn ($m) => (float) $m->qty * (float) $m->unitCost
        ) / $totalQty;

        if ($weightedCost <= 0.0001) {
            return;
        }

        WorkOrderItem::query()
            ->where('workOrderId', $wo->id)
            ->where('productId', $productId)
            ->get()
            ->each(function (WorkOrderItem $item) use ($weightedCost) {
                $item->unitCost = $weightedCost;
                $item->totalCost = (float) $item->requiredQty * $weightedCost;
                $item->save();
            });
    }

    private function pushToSector(
        WorkOrder $wo,
        WorkOrderStock $local,
        float $qty,
        string $reason,
        ?int $userId,
        ?string $batchNo = null,
        ?string $lotNo = null,
        ?float $unitCost = null
    ): ?int {
        $sourceKey = sprintf(
            'wo_local:%d:product:%d:%s:%s',
            $wo->id,
            $local->productId,
            $reason,
            uniqid('', true)
        );

        $stock = $this->stockService->addStock([
            'productId' => $local->productId,
            'sectorId' => $local->sectorId ?? $wo->sectorId,
            'companyId' => $local->companyId ?? $wo->companyId,
            'quantity' => $qty,
            'unitCost' => $unitCost,
            'batchNo' => $batchNo,
            'lotNo' => $lotNo,
            'referenceNo' => $wo->workOrderNo,
            'sourceKey' => $sourceKey,
            'transactionType' => 'return_in',
            'documentType' => WorkOrder::class,
            'documentId' => $wo->id,
            'createdBy' => $userId,
            'lastMovementType' => 'wo_local_' . $reason,
            'stockPool' => Stock::POOL_AVAILABLE,
            'usage' => 'issue',
        ]);

        return StockLedger::query()->where('sourceKey', $sourceKey)->value('id');
    }

    private function resolveBatchUnitCost(Stock $stock): float
    {
        $unitCost = (float) $stock->unitCost;

        if ($unitCost > 0.0001) {
            return $unitCost;
        }

        $original = (float) $stock->originalUnitCost;

        if ($original > 0.0001) {
            return $original;
        }

        try {
            return app(StockValuationService::class)->getCostForIssue(
                (int) $stock->productId,
                (int) $stock->sectorId,
                (float) $stock->getAvailableQty(),
                'fifo'
            );
        } catch (Exception $e) {
            return 0.0;
        }
    }

    /**
     * Consume from the oldest remaining in-movements for a WorkOrderStock.
     * Returns an array of consumed layers [movement, qty, unitCost].
     */
    public function consumeFromWorkOrderStockMovements(
        WorkOrderStock $local,
        float $qty,
        string $reason,
        ?int $productionOutputId = null,
        ?int $userId = null
    ): array {
        if ($qty <= 0.0001) {
            return [];
        }

        $remaining = $qty;
        $consumed = [];

        $movements = WorkOrderStockMovement::query()
            ->where('workOrderStockId', $local->id)
            ->where('direction', 'in')
            ->where('remainingQty', '>', 0.0001)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        foreach ($movements as $in) {
            if ($remaining <= 0.0001) {
                break;
            }

            $availableIn = (float) $in->remainingQty;
            $take = min($remaining, $availableIn);

            if ($take <= 0.0001) {
                continue;
            }

            $in->remainingQty = max(0, $availableIn - $take);
            $in->save();

            $unitCost = (float) $in->unitCost > 0.0001
                ? (float) $in->unitCost
                : $this->resolveMovementUnitCost($in);

            WorkOrderStockMovement::create([
                'workOrderStockId' => $local->id,
                'workOrderId' => $local->workOrderId,
                'productId' => $local->productId,
                'qty' => $take,
                'unitCost' => $unitCost,
                'direction' => 'out',
                'reason' => $reason,
                'sourceMovementId' => $in->id,
                'productionOutputId' => $productionOutputId,
                'createdBy' => $userId ?? auth()->id(),
            ]);

            $consumed[] = [
                'movement' => $in,
                'qty' => $take,
                'unitCost' => $unitCost,
            ];

            $remaining -= $take;
        }

        return $consumed;
    }

    /**
     * Read-only FIFO peek: same layer order and unit-cost resolution as
     * consumeFromWorkOrderStockMovements, but does NOT decrement remainingQty
     * or write out-movements. Used by the production-output cost preview so the
     * form can show the exact unit cost that a posting will produce.
     * Returns an array of layers [movement, qty, unitCost].
     */
    public function peekFifoLayers(WorkOrderStock $local, float $qty): array
    {
        if ($qty <= 0.0001) {
            return [];
        }

        $remaining = $qty;
        $consumed = [];

        $movements = WorkOrderStockMovement::query()
            ->where('workOrderStockId', $local->id)
            ->where('direction', 'in')
            ->where('remainingQty', '>', 0.0001)
            ->orderBy('id')
            ->get();

        foreach ($movements as $in) {
            if ($remaining <= 0.0001) {
                break;
            }

            $take = min($remaining, (float) $in->remainingQty);

            if ($take <= 0.0001) {
                continue;
            }

            $unitCost = (float) $in->unitCost > 0.0001
                ? (float) $in->unitCost
                : $this->resolveMovementUnitCost($in);

            $consumed[] = [
                'movement' => $in,
                'qty' => $take,
                'unitCost' => $unitCost,
            ];

            $remaining -= $take;
        }

        return $consumed;
    }

    /**
     * Restore quantity to the oldest remaining in-movements for a WorkOrderStock
     * (used when reversing a previous consumption).
     */
    public function restoreToWorkOrderStockMovements(
        WorkOrderStock $local,
        float $qty,
        ?int $productionOutputId = null,
        ?int $userId = null
    ): array {
        if ($qty <= 0.0001) {
            return [];
        }

        $remaining = $qty;
        $restored = [];

        $movements = WorkOrderStockMovement::query()
            ->where('workOrderStockId', $local->id)
            ->where('direction', 'out')
            ->where('reason', WorkOrderStockMovement::REASON_CONSUME_OUTPUT)
            ->where('productionOutputId', $productionOutputId)
            ->orderByDesc('id')
            ->get();

        foreach ($movements as $out) {
            if ($remaining <= 0.0001) {
                break;
            }

            $toRestore = min($remaining, (float) $out->qty);

            if ($toRestore <= 0.0001) {
                continue;
            }

            $in = $out->sourceMovement;
            if ($in) {
                $in->remainingQty = (float) $in->remainingQty + $toRestore;
                $in->save();
            }

            $unitCost = (float) $out->unitCost > 0.0001
                ? (float) $out->unitCost
                : 0;

            WorkOrderStockMovement::create([
                'workOrderStockId' => $local->id,
                'workOrderId' => $local->workOrderId,
                'productId' => $local->productId,
                'qty' => $toRestore,
                'unitCost' => $unitCost,
                'direction' => 'in',
                'reason' => WorkOrderStockMovement::REASON_CONSUME_REVERSE,
                'sourceMovementId' => $out->id,
                'productionOutputId' => $productionOutputId,
                'createdBy' => $userId ?? auth()->id(),
            ]);

            $restored[] = [
                'outMovement' => $out,
                'qty' => $toRestore,
                'unitCost' => $unitCost,
            ];

            $remaining -= $toRestore;
        }

        return $restored;
    }

    private function resolveMovementUnitCost(WorkOrderStockMovement $movement): float
    {
        $ledger = $movement->stockLedger;

        if ($ledger && (float) $ledger->unitCost > 0.0001) {
            return (float) $ledger->unitCost;
        }

        $stock = $ledger?->stock;

        if ($stock) {
            return $this->resolveBatchUnitCost($stock);
        }

        return 0.0;
    }
}