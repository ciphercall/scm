<?php

namespace App\Services;

use App\Models\QcChallanLot;
use App\Models\QcChunkLog;
use App\Models\QcInspection;
use App\Models\QcInspectionDetail;
use App\Models\QcParameter;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\PoDeliverySchedule;

use App\Models\Company;
use App\Models\Vendor;
use App\Models\QcDepartment;
use App\Models\GoodsReceiveNote;
use App\Models\QcFailedItem;
use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use App\Services\QcStandardService;
use App\Services\BatchNumberService;
use App\Services\SerialVersionResolver;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Database\QueryException;
use Illuminate\Validation\ValidationException;

class QcService
{
    // qc_inspections.result values. The result is AUTO-DERIVED from quantities
    // (see resolveResult) — it is never typed in by the user.
    public const RESULT_PENDING          = 'pending';
    public const RESULT_FULLY_PASS       = 'fully_pass';        // passed >= challan
    public const RESULT_PARTIAL_PASS     = 'partial_pass';      // passed <  challan
    public const RESULT_PASS_WITH_DEDUCT = 'pass_with_deduct';  // passed == challan, moisture/fungus deduction
    public const RESULT_PASS_WITH_REJECT = 'pass_with_reject';  // challan == passed + failed

    public const RESULTS = [
        self::RESULT_PENDING,
        self::RESULT_FULLY_PASS,
        self::RESULT_PARTIAL_PASS,
        self::RESULT_PASS_WITH_DEDUCT,
        self::RESULT_PASS_WITH_REJECT,
    ];

    // Results for which "Save & complete" is allowed before the PO qty is fully
    // inspected (replaces the old explicit 'partial' / 'failed' short-close).
    public const SHORT_CLOSE_RESULTS = [
        self::RESULT_PARTIAL_PASS,
        self::RESULT_PASS_WITH_REJECT,
    ];

    private const QTY_EPSILON = 0.0001;

    public function __construct(
        private QcStandardService $qcStandardService,
        private BatchNumberService $batchNumbers,
        private SerialVersionResolver $serialVersionResolver,
    ) {}

    /**
     * Serial-number version resolutions minted by the most recent
     * recordResults() call: one {submitted, assigned, version} entry per
     * submitted serial that was already registered and therefore replaced
     * by a versioned variant (SN-1 -> SN-1_v2). bulkCreateFromPo()
     * accumulates these across its lines so the API layer can report every
     * mapping back to the frontend in the response envelope.
     *
     * @var array<int,array{submitted:string,assigned:string,version:int}>
     */
    private array $lastSerialResolutions = [];

    /**
     * Submitted => versioned-variant mappings from the most recent
     * recordResults() call (or, for bulk creates, merged across all lines).
     *
     * @return array<int,array{submitted:string,assigned:string,version:int}>
     */
    public function lastSerialResolutions(): array
    {
        return $this->lastSerialResolutions;
    }

    /**
     * Resolve the deduped set of active QcParameter rows that apply to a product.
     *
     * Rule: union of `productId = $product->id` ∪ `categoryId = $product->categoryId`.
     * On parameterName collision (case-insensitive) the product-scoped row wins so
     * product-specific tolerances/ranges override the inherited category defaults.
     * Result is ordered by displayOrder for predictable rendering.
     *
     * @return Collection<int,QcParameter>
     */
    public function resolveForProduct(Product $product): Collection
    {
        $parameters = QcParameter::query()
            ->with(['category', 'product', 'creator', 'updater', 'submitter', 'approver'])
            ->where('isActive', true)
            ->where(function ($q) use ($product) {
                $q->where('productId', $product->id);
                if ($product->categoryId) {
                    $q->orWhere('categoryId', $product->categoryId);
                }
            })
            ->orderBy('displayOrder')
            ->orderBy('id')
            ->get();

        // Dedupe by parameterName (case-insensitive). Product-scoped rows take priority.
        $byName = [];
        foreach ($parameters as $parameter) {
            $key = mb_strtolower(trim((string) $parameter->parameterName));
            if (!isset($byName[$key])) {
                $byName[$key] = $parameter;
                continue;
            }

            $incumbent = $byName[$key];
            $incumbentIsProduct = $incumbent->productId !== null;
            $candidateIsProduct = $parameter->productId !== null;

            if ($candidateIsProduct && !$incumbentIsProduct) {
                $byName[$key] = $parameter;
            }
        }

        return collect(array_values($byName))
            ->sortBy(fn (QcParameter $parameter) => [(int) ($parameter->displayOrder ?? 0), (int) $parameter->id])
            ->values();
    }

    public function createInspectionsForPo(PurchaseOrder $po): Collection
    {
        return DB::transaction(function () use ($po) {
            $inspections = collect();
            $po->loadMissing(['items.product', 'vendor', 'company']);

            foreach ($po->items as $item) {
                if (!$item->product || !$item->product->requiresQc()) {
                    continue;
                }

                $inspections->push($this->createInspectionFromPoItem($po, $item));
            }

            return $inspections;
        });
    }

    /**
     * QC qty cap for a single PO item, used to gate multi/chunk QC creation.
     *
     *  - Sector view (sectorId provided): the item's scheduledQty for that
     *    sector from po_delivery_schedules, falling back to the full ordered
     *    `quantity` when the item has no schedule row for that sector.
     *  - Global view (sectorId null): the full ordered `quantity`.
     */
    private function resolveQcCapForItem(PurchaseOrder $po, PurchaseOrderItem $poItem, ?int $sectorId): float
    {
        $fullQty = (float) ($poItem->quantity ?? 0);

        if ($sectorId === null) {
            return $fullQty;
        }

        $scheduledQty = (float) PoDeliverySchedule::query()
            ->where('poId', $po->id)
            ->where('poItemId', $poItem->id)
            ->where('sectorId', $sectorId)
            ->sum('scheduledQty');

        return $scheduledQty > 0 ? min($scheduledQty, $fullQty) : $fullQty;
    }

    public function bulkCreateFromPo(PurchaseOrder $po, array $payload): Collection
    {
        return DB::transaction(function () use ($po, $payload) {
            $sharedChallan = array_key_exists('challanNo', $payload)
                ? (is_string($payload['challanNo']) ? trim($payload['challanNo']) : $payload['challanNo'])
                : null;
            $sharedChallan = $sharedChallan === '' ? null : $sharedChallan;
            $sharedRemarks = $payload['remarks'] ?? null;

            $po->loadMissing(['items.product', 'vendor', 'company', 'deliverySchedules']);

            $touched = collect();
            $resolutions = [];

            foreach ($payload['lines'] ?? [] as $line) {
                $poItemId = (int) ($line['poItemId'] ?? 0);
                if ($poItemId <= 0) {
                    continue;
                }

                $poItem = $po->items->firstWhere('id', $poItemId)
                    ?? PurchaseOrderItem::query()->where('poId', $po->id)->find($poItemId);

                if (!$poItem) {
                    throw ValidationException::withMessages([
                        'lines' => "poItemId {$poItemId} not found on PO #{$po->id}.",
                    ]);
                }

                $product = $poItem->product;
                if (!$product) {
                    throw ValidationException::withMessages([
                        'lines' => "Product not found for poItemId {$poItemId}.",
                    ]);
                }

                // Safe robust boolean parsing for both line and shared payload levels
                $newBatchPerChunk = array_key_exists('newBatchPerChunk', $line)
                    ? filter_var($line['newBatchPerChunk'], FILTER_VALIDATE_BOOLEAN)
                    : (array_key_exists('newBatchPerChunk', $payload) ? filter_var($payload['newBatchPerChunk'], FILTER_VALIDATE_BOOLEAN) : true);

                $lineSectorId = array_key_exists('sectorId', $line)
                    ? $line['sectorId']
                    : ($payload['sectorId'] ?? null);
                $lineSectorId = $lineSectorId !== null ? (int) $lineSectorId : null;

                // ---------------------------------------------------------------
                // QTY-CAP GATE: a PO item can only take a new/multi QC chunk
                // while its committed qty (passed+failed summed across every
                // non-cancelled inspection for this item+sector) is below its
                // cap. Cap = sector-scheduled qty when a sector is set (falling
                // back to full ordered qty if no schedule row exists for it),
                // else the full ordered qty. Over-delivery is fine up to that
                // cap; once hit, the item is read-only and this rejects any
                // further positive-qty chunk for it (zero-delta / detail-only
                // saves still pass through).
                // ---------------------------------------------------------------
                $incomingLineQty = (float) ($line['passedQty'] ?? 0) + (float) ($line['failedQty'] ?? 0);
                if ($incomingLineQty > 0) {
                    $lineCap = $this->resolveQcCapForItem($po, $poItem, $lineSectorId);
                    $lineCommittedQty = (float) QcInspection::query()
                        ->where('poId', $po->id)
                        ->where('poItemId', $poItem->id)
                        ->when(
                            $lineSectorId !== null,
                            fn ($q) => $q->where('sectorId', $lineSectorId),
                            fn ($q) => $q->whereNull('sectorId'),
                        )
                        ->where('status', '!=', 'cancelled')
                        ->selectRaw('COALESCE(SUM("passedQty" + "failedQty"), 0) as total')
                        ->value('total');

                    if ($lineCap > 0 && $lineCommittedQty >= $lineCap - 0.0001) {
                        throw ValidationException::withMessages([
                            'lines' => "Product for poItemId {$poItemId} has already reached its QC quantity limit and can no longer be inspected.",
                        ]);
                    }
                }

                // ---------------------------------------------------------------
                // SECTOR-STRICT lookup: for multi-sector POs each sector must
                // have its OWN inspection record.  Never fall back to a
                // sector-less or cross-sector row — that is what caused a
                // completed inspection for Sector A to be reopened when Sector B
                // submitted results for the same poItemId.
                // ---------------------------------------------------------------
                // SECTOR-STRICT lookup: for multi-sector POs each sector has its own
                // inspection. Never match across sectors. 'received' is a terminal state
                // (GRN has been created) — it must never be reopened for new chunks.
                $inspectionQuery = QcInspection::query()
                    ->where('poId', $po->id)
                    ->where('poItemId', $poItem->id)
                    ->whereIn('status', ['pending', 'in_progress', 'completed']);
                    // NOTE: 'received' is intentionally excluded — a received inspection
                    // is fully closed; new QC for the same sector requires a new record.

                if ($lineSectorId !== null) {
                    // Strictly scope to this sector — do NOT fall back to null-sector rows.
                    $inspectionQuery->where('sectorId', $lineSectorId);
                } else {
                    // No sector specified: only touch inspections that also have
                    // no sector set, to avoid cross-contaminating sectored records.
                    $inspectionQuery->whereNull('sectorId');
                }

                $inspection = $inspectionQuery->latest('id')->first();

                // If a completed inspection exists and new qty is being added, reopen it.
                // This supports QC qty exceeding the original scheduled/ordered qty.
                if ($inspection && $inspection->status === 'completed') {
                    $incomingQty = (float)($line['passedQty'] ?? 0) + (float)($line['failedQty'] ?? 0);
                    $inspection->update([
                        'status'      => 'in_progress',
                        'receivedQty' => max(
                            (float) $inspection->receivedQty,
                            (float) $inspection->inspectedQty + $incomingQty
                        ),
                    ]);
                }

                if (!$inspection) {
                    $inspection = $this->createInspectionFromPoItem($po, $poItem, $lineSectorId);
                }

                // Resolve batch assignment....
                //
                // `batchNo` carries a DB-level UNIQUE constraint, so a batch
                // number can only ever live on ONE qc_inspections row. "Same
                // batch" (newBatchPerChunk=false) can therefore only mean
                // "same batch across chunks appended to THIS still-open row"
                // — which already works below via `$inspection->batchNo`,
                // since that column is set on the row's first chunk and
                // simply persists across every later chunk to the same row.
                //
                // It can never mean "reuse another row's batch" — e.g. when
                // this item is starting a fresh inspection cycle (a brand
                // new row created just above, e.g. because the previous
                // cycle for this item+sector is already 'received'), that
                // other row's batchNo is still attached to it, so trying to
                // stamp the same value here throws the
                // qc_inspections_batchno_unique violation. A brand-new row
                // always needs its own fresh batch number, regardless of
                // the newBatchPerChunk toggle.
                if ($newBatchPerChunk) {
                    $batchNo = $this->generateBatchNo($product);
                } else {
                    $batchNo = $inspection->batchNo ?: $this->generateBatchNo($product);
                }

                $recordPayload = [
                    'challanQty' => array_key_exists('challanQty', $line) ? $line['challanQty'] : null,
                    'sampleQty' => array_key_exists('sampleQty', $line) ? $line['sampleQty'] : null,                   
                    'passedQty'        => array_key_exists('passedQty', $line) ? $line['passedQty'] : null,
                    'failedQty'        => array_key_exists('failedQty', $line) ? $line['failedQty'] : null,
                    'markComplete'     => $line['markComplete'] ?? false,
                    'result'           => $line['result'] ?? null,
                    'details'          => $line['details'] ?? [],
                    'remarks'          => $line['remarks'] ?? $sharedRemarks,
                    'overrideWarnings' => $line['overrideWarnings'] ?? false,
                    'resolutionNote'   => $line['resolutionNote'] ?? null,
                    'challanNo'        => array_key_exists('challanNo', $line) ? $line['challanNo'] : $sharedChallan,
                    'serialNo'         => $line['serialNo'] ?? null,
                    'serialAuto'       => $line['serialAuto'] ?? false,
                    'expiryDate'       => $line['expiryDate'] ?? null,
                    'newBatchPerChunk' => $newBatchPerChunk,
                    'sectorId'         => $lineSectorId,
                    'batchNo'          => $batchNo,
                ];

                if ($recordPayload['passedQty'] === null) { unset($recordPayload['passedQty']); }
                if ($recordPayload['failedQty'] === null) { unset($recordPayload['failedQty']); }
                if ($recordPayload['result'] === null) { unset($recordPayload['result']); }
                if ($recordPayload['sectorId'] === null) { unset($recordPayload['sectorId']); }

                $updated = $this->recordResults($inspection->fresh(), $recordPayload);
                // Collect this line's submitted => variant mappings so the bulk
                // response can report every versioned serial back to the frontend.
                $resolutions = array_merge($resolutions, $this->lastSerialResolutions);
                $touched->push($updated);
            }

            $this->lastSerialResolutions = $resolutions;

            return $touched;
        });
    }

    public function createFromDeliverySchedule(PoDeliverySchedule $schedule, array $additionalData): QcInspection
    {
        return DB::transaction(function () use ($schedule, $additionalData) {
            $inspectionData = array_merge($additionalData, [
                'inspectionNo' => $this->generateInspectionNo($schedule->purchaseOrder->company ?? null),
                'poId'         => $schedule->poId,
                'poItemId'     => $schedule->poItemId,
                'sectorId'     => $schedule->sectorId, 
                'remarks'      => $schedule->remarks, 
                'scheduledQty' => $schedule->scheduledQty, 
                'companyId'    => $schedule->purchaseOrder->companyId,
            ]);

            return QcInspection::create($inspectionData);
        });
    }

    public function createInspectionFromPoItem(
        PurchaseOrder $po, 
        PurchaseOrderItem $poItem,
        ?int $overrideSectorId = null
    ): QcInspection {
        return DB::transaction(function () use ($po, $poItem, $overrideSectorId) {
            $product = $poItem->product;

            $scheduledQtyForSector = null;
            if ($overrideSectorId) {
                $scheduledQtyForSector = PoDeliverySchedule::query()
                    ->where('poId', $po->id)
                    ->where('poItemId', $poItem->id)
                    ->where('sectorId', $overrideSectorId)
                    ->sum('scheduledQty');

                if (!$scheduledQtyForSector) {
                    $scheduledQtyForSector = PoDeliverySchedule::query()
                        ->where('poId', $po->id)
                        ->whereNull('poItemId')
                        ->where('sectorId', $overrideSectorId)
                        ->sum('scheduledQty');
                }
            }

            $fullQty = (float) ($poItem->quantity ?? 0);
            $receivedQty = ($scheduledQtyForSector && (float) $scheduledQtyForSector > 0)
                ? min((float) $scheduledQtyForSector, $fullQty)
                : $fullQty;
            $sampleQty = $receivedQty;

            $deliverySectorId = $overrideSectorId;

            if (!$deliverySectorId) {
                $deliverySectorId = PoDeliverySchedule::query()
                    ->where('poItemId', $poItem->id)
                    ->orderBy('scheduledDate')
                    ->value('sectorId');
            }

            if (!$deliverySectorId) {
                $deliverySectorId = PoDeliverySchedule::query()
                    ->where('poId', $po->id)
                    ->orderBy('scheduledDate')
                    ->value('sectorId');
            }

            $inspection = QcInspection::create([
                'inspectionNo'   => $this->generateInspectionNo($po->company),
                'poId'           => $po->id,
                'poItemId'       => $poItem->id,
                'grnId'          => null,
                'grnItemId'      => null,
                'productId'      => $poItem->productId,
                'companyId'      => $po->companyId,
                'sectorId'       => $deliverySectorId ?? $po->sectorId,
                'qcDepartmentId' => QcDepartment::forCategory($product->categoryId ?? 0)?->id,
                'receivedQty'    => $receivedQty,
                'sampleQty'      => $sampleQty,
                'inspectedQty'   => 0,
                'pendingQty'     => $receivedQty,
                'status'         => 'pending',
                'createdBy'      => auth()->id(),
            ]);

            if ($product) {
                foreach ($this->resolveForProduct($product) as $parameter) {
                    QcInspectionDetail::create([
                        'inspectionId'  => $inspection->id,
                        'parameterId'   => $parameter->id,
                        'parameterName' => $parameter->parameterName,
                        'unit'          => $parameter->unit,
                        'minValue'      => $parameter->minValue,
                        'maxValue'      => $parameter->maxValue,
                    ]);
                }
            }

            return $inspection;
        });
    }

    /**
     * Normalize an incoming deductions payload into a clean list of
     * { deductionType, deductionQtyFlat, deductionQtyPercentage, source } entries.
     * Drops empty/incomplete rows; returns null when nothing usable is left.
     * The `source` field discriminates auto-managed deductions
     * ("moisture", "fungus", "packaging") from manual entries so the index
     * page can label each deduction row correctly without amount-matching.
     */
    private function normalizeDeductions(?array $deductions): ?array
    {
        if (empty($deductions)) {
            return null;
        }

        $normalized = [];
        foreach ($deductions as $entry) {
            if (! is_array($entry)) {
                continue;
            }

            $type = $entry['deductionType'] ?? null;
            if (! in_array($type, ['flat', 'percentage'], true)) {
                continue;
            }

            $normalized[] = [
                'deductionType'         => $type,
                'deductionQtyFlat'       => $type === 'flat' ? ($entry['deductionQtyFlat'] ?? null) : null,
                'deductionQtyPercentage' => $type === 'percentage' ? ($entry['deductionQtyPercentage'] ?? null) : null,
                'source'                 => $entry['source'] ?? null,
            ];
        }

        return $normalized !== [] ? $normalized : null;
    }

    public function recordResults(QcInspection $inspection, array $results): QcInspection
    {
        return DB::transaction(function () use ($inspection, $results) {

            $prevPassed = (float) ($inspection->passedQty ?? 0);
            $prevFailed = (float) ($inspection->failedQty ?? 0);

            foreach ($results['details'] ?? [] as $detailPayload) {
                $detail = QcInspectionDetail::query()
                    ->where('inspectionId', $inspection->id)
                    ->where(function ($query) use ($detailPayload) {
                        $query->when(isset($detailPayload['id']),
                            fn ($builder) => $builder->where('id', $detailPayload['id'])
                        )->orWhere('parameterId', $detailPayload['parameterId']);
                    })
                    ->first();

                if (!$detail) {
                    $detail = QcInspectionDetail::create([
                        'inspectionId'  => $inspection->id,
                        'parameterId'   => $detailPayload['parameterId'],
                        'parameterName' => $detailPayload['parameterName'],
                        'unit'          => $detailPayload['unit'] ?? null,
                    ]);
                }

                $moisture = $detailPayload['moisture'] ?? null;

                // if (
                //     $moisture !== null &&
                //     $detail->maxValue !== null &&
                //     (float)$moisture > (float)$detail->maxValue
                // ) {
                //     throw ValidationException::withMessages([
                //         'moisture' => "Moisture value ({$moisture}) cannot exceed maximum allowed value ({$detail->maxValue}) for {$detail->parameterName}.",
                //     ]);
                // }

                $deductions = $this->normalizeDeductions($detailPayload['deductions'] ?? null);

                $detail->fill([
                    'actualValue'     => $detailPayload['actualValue'] ?? null,
                    'remarks'         => $detailPayload['remarks'] ?? null,
                    'moisture'        => $moisture,
                    'fungus'          => $detailPayload['fungus'] ?? null,
                    'packagesQty'     => $detailPayload['packagesQty'] ?? null,
                    'packagesWeight'  => $detailPayload['packagesWeight'] ?? null,
                    'image'           => $detailPayload['image'] ?? null,
                    'deductions'      => $deductions,
                ]);

                $detail->isPassed = $detail->evaluate();
                $detail->save();
            }

            $receivedQty = (float) ($inspection->receivedQty ?? 0);

            $passedDelta = array_key_exists('passedQty', $results) ? round(max(0.0, (float) $results['passedQty']), 4) : 0.0;
            $failedDelta = array_key_exists('failedQty', $results) ? round(max(0.0, (float) $results['failedQty']), 4) : 0.0;
            $challanQty = array_key_exists('challanQty', $results)
                ? round(max(0.0, (float) $results['challanQty']), 4)
                : null;

            $sampleQty = array_key_exists('sampleQty', $results)
    ? round(max(0.0, (float) $results['sampleQty']), 4)
    : null;

            // Serial-tracked products: every unit that passes QC needs a serial number, typed in or
            // auto-generated. This throws before the totals are saved, and the surrounding
            // transaction rolls the whole save back, so a QC can't be created without them.
            $serialPlan = $this->planSerialsForChunk($inspection, $results, $passedDelta);
            // Remember the submitted => variant mappings minted by this save so the
            // API layer can report them back to the frontend (lastSerialResolutions()).
            $this->lastSerialResolutions = $serialPlan['resolutions'] ?? [];

            $passedQty = $prevPassed + $passedDelta;
$failedQty = $prevFailed + $failedDelta;

// if (($passedQty + $failedQty) > $receivedQty) {

//     $receivedQty = $passedQty + $failedQty;

//     $inspection->update([
//         'receivedQty' => $receivedQty,
//         'sampleQty'   => $receivedQty,
//     ]);
// }

if (($passedQty + $failedQty) > $receivedQty) {
    $receivedQty = $passedQty + $failedQty;

    $inspection->update([
        'receivedQty' => $receivedQty,
    ]);
}

// {
//     $receivedQty = $passedQty + $failedQty;

//     $inspection->update([
//         'receivedQty' => $receivedQty,
//         'sampleQty'   => $receivedQty,
//     ]);
// }

// QC is allowed to exceed ordered qty — receivedQty is auto-expanded above.

            $challanNoProvided = array_key_exists('challanNo', $results);
            $newChallanNo = $challanNoProvided ? trim((string) $results['challanNo']) : null;
            $newChallanNo = $newChallanNo === '' ? null : $newChallanNo;

            $inspection->update([
                'sectorId'     => array_key_exists('sectorId', $results) ? $results['sectorId'] : $inspection->sectorId,
                'companyId'    => array_key_exists('companyId', $results) ? $results['companyId'] : $inspection->companyId,
                'defectsFound' => $results['defects'] ?? $inspection->defectsFound,
                'remarks'      => array_key_exists('remarks', $results) ? $results['remarks'] : $inspection->remarks,
                'passedQty'    => $passedQty,
                'failedQty'    => $failedQty,
                'pendingQty'   => max(0.0, $receivedQty - ($passedQty + $failedQty)),
                'inspectedQty' => min($receivedQty, $passedQty + $failedQty),
                'challanNo'    => $challanNoProvided ? $newChallanNo : $inspection->challanNo,
                'updatedBy'    => auth()->id() ?: $inspection->updatedBy,
            ]);

            $inspection->refresh();

            $hasRealChange = ($passedDelta > 0.0001 || $failedDelta > 0.0001);

            if ($hasRealChange) {
                $tracking = $this->resolveTrackingForRecord($inspection, $results, $newChallanNo);

                if (!empty($tracking['inspectionUpdates'])) {
                    // Defense in depth: the batchNo resolved above should
                    // always be safe now (see resolveTrackingForRecord), but
                    // if anything ever still collides with another row's
                    // batch — a race condition, a path we haven't found yet,
                    // stale data — don't let the whole save fail. Catch the
                    // specific unique-constraint violation on batchNo, mint
                    // a guaranteed-fresh number, and retry once.
                    //
                    // IMPORTANT: the update must run inside a nested
                    // DB::transaction so Postgres gets a SAVEPOINT. Without
                    // it, a failed UPDATE aborts the whole transaction and
                    // every later statement — including the retried
                    // generateBatchNo() SELECT — dies with
                    // SQLSTATE[25P02] "current transaction is aborted".
                    // Rolling back to the savepoint clears the aborted
                    // state so the retry can actually run.
                    try {
                        DB::transaction(fn () => $inspection->update($tracking['inspectionUpdates']));
                    } catch (QueryException $e) {
                        $isBatchNoConflict = str_contains($e->getMessage(), 'qc_inspections_batchno_unique');
                        if (!$isBatchNoConflict) {
                            throw $e;
                        }

                        $product = $inspection->purchaseOrderItem->product ?? $inspection->product;
                        $tracking['inspectionUpdates']['batchNo'] = $this->generateBatchNo($product);
                        DB::transaction(fn () => $inspection->update($tracking['inspectionUpdates']));
                    }
                    $inspection->refresh();
                }

                $parameterSnapshot = $inspection->fresh()->parameterResults;

                if ($parameterSnapshot === null) {
                    $parameterSnapshot = $inspection->details()
                        ->with('parameter:id,parameterCode,parameterName,unit')
                        ->get()
                        ->map(fn ($detail) => [
                            'parameterId'   => $detail->parameterId,
                            'parameterName' => $detail->parameterName,
                            'unit'          => $detail->unit,
                            'actualValue'   => $detail->actualValue,
                            'minValue'      => $detail->minValue,
                            'maxValue'      => $detail->maxValue,
                            'isPassed'      => (bool) $detail->isPassed,
                            'remarks'       => $detail->remarks,
                            'moisture'      => $detail->moisture,
                            'fungus'        => $detail->fungus,
                            'packagesQty'      => $detail->packagesQty,
                            'packagesWeight'   => $detail->packagesWeight,
                            'image'         => $detail->image,
                            'deductions'    => $detail->deductions,
                        ])->values()->all();
                        
                }

                $chunkLog = QcChunkLog::create([
                    'inspectionId'     => $inspection->id,
                    'challanNo'        => $challanNoProvided ? $newChallanNo : null,
                    'lotNo'            => $tracking['lotNo'] ?? null,
                    'challanQty'    => $challanQty ?? 0,
                    'passedQtyDelta'   => $passedDelta,
                    'failedQtyDelta'   => $failedDelta,
                    'passedQtyTotal'   => $passedQty,
                    'failedQtyTotal'   => $failedQty,
                    'batchNo'          => $tracking['batchNo'] ?? null,
                    // Serial-tracked products keep their serial numbers only in inventory_serials,
                    // never on the chunk log. Other products keep the old free-text behaviour.
                    'serialNo'         => $this->inspectionTracksSerial($inspection)
                        ? null
                        : (is_array($results['serialNo'] ?? null)
                            ? implode(', ', $results['serialNo'])
                            : ($results['serialNo'] ?? null)),
                    'expiryDate'       => $tracking['expiryDate'] ?? null,
                    'parameterResults' => $parameterSnapshot,
                    'recordedBy'       => auth()->id(),
                    'recordedAt'       => now(),
                    'remarks'          => $results['remarks'] ?? null,
                ]);

                if ($serialPlan !== null) {
                    $this->registerChunkSerials(
                        $inspection->fresh(),
                        $serialPlan,
                        $tracking['batchNo'] ?? $inspection->batchNo,
                        $chunkLog->id
                    );
                }
            }

            $inspection->update([
                'overallScore' => $inspection->calculateScore()
            ]);

            // Result is derived from challan / passed / failed qty and
            // moisture-fungus deductions, and refreshed on every save.
            $this->syncResult($inspection);

            $this->qcStandardService->syncWarningsForInspection($inspection->fresh('details'));
            $inspection->fresh()->updateGrnItemStatus();

            if (!empty($results['markComplete'])) {
                $isFullyProgressed = $inspection->fresh()->isProgressComplete();

                // An incoming `result` is only an "close early" signal now;
                // the stored value is always the computed one.
                $explicitResult = $results['result'] ?? null;

                $allowedShortClose = in_array($explicitResult, self::SHORT_CLOSE_RESULTS, true);

                if ($isFullyProgressed || $allowedShortClose) {
                    $result = $this->resolveResult($inspection);
                    $userId = auth()->id() ?: ($inspection->inspectedBy ?: $inspection->createdBy);

                    $this->completeInspection(
                        $inspection->fresh('warningLogs.standardDetail'),
                        $result,
                        (int) $userId,
                        (bool) ($results['overrideWarnings'] ?? false),
                        $results['resolutionNote'] ?? null
                    );
                }
            }

            return $inspection->fresh([
                'details',
                'warningLogs.inspectionDetail',
                'warningLogs.standardDetail',
                'warningLogs.resolver'
            ]);
        });
    }

    /**
     * Serial-tracked products (products.hasSerialTracking) need one serial number per unit that
     * passes QC. Serials are either typed in (serialNo, comma or newline separated) or generated
     * (serialAuto). Returns null when the rule does not apply to this save.
     *
     * A submitted serial that is already registered (per company, soft-deleted rows
     * included) is no longer rejected: SerialVersionResolver mints a versioned
     * variant (SN-1 -> SN-1_v2) and the mapping is returned under 'resolutions'
     * so the API layer can report it to the frontend.
     *
     * @return array{serials: string[], auto: bool, resolutions: array<int,array{submitted:string,assigned:string,version:int}>}|null
     */
    private function planSerialsForChunk(QcInspection $inspection, array $results, float $passedDelta): ?array
    {
        if ($passedDelta <= 0.0001) {
            return null;
        }

        $product = $inspection->purchaseOrderItem?->product ?? $inspection->product;
        if (!$product || !$product->hasSerialTracking) {
            return null;
        }

        $name  = $product->productName ?? "product #{$product->id}";
        $units = (int) round($passedDelta);

        // Serial numbers are unique per company (inventory_serials unique index on companyId + serial_no).
        $inspection->loadMissing('purchaseOrder');
        $companyId = app(InventorySerialService::class)->resolveCompanyId(
            $inspection->companyId ?? $inspection->purchaseOrder?->companyId,
            $product->id
        );
        if (!$companyId) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name}: could not work out which company these serial numbers belong to.",
            ]);
        }

        if (abs($passedDelta - $units) > 0.0001) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name} is serial-tracked, so the passed quantity must be a whole number.",
            ]);
        }

        if (filter_var($results['serialAuto'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            return ['serials' => $this->generateSerialNos($product, $units, $companyId), 'auto' => true, 'resolutions' => []];
        }

        $serials = $this->parseSerialInput($results['serialNo'] ?? null);

        if ($serials === []) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name} is serial-tracked: enter {$units} serial number(s) or choose auto-generate before saving QC.",
            ]);
        }

        if (count($serials) !== $units) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name}: {$units} unit(s) passed but " . count($serials) . ' serial number(s) given. Enter exactly one per passed unit.',
            ]);
        }

        foreach ($serials as $serial) {
            if (mb_strlen($serial) > 128) {
                throw ValidationException::withMessages([
                    'serialNo' => "{$name}: a serial number is longer than 128 characters.",
                ]);
            }
        }

        $seen = [];
        $duplicated = [];
        foreach ($serials as $serial) {
            $key = mb_strtolower($serial);
            if (isset($seen[$key])) {
                $duplicated[$serial] = true;
            }
            $seen[$key] = true;
        }
        if ($duplicated !== []) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name}: duplicate serial number(s) in this entry: " . implode(', ', array_keys($duplicated)),
            ]);
        }

        // Serials are unique per company (soft-deleted rows included — that is what
        // the database index enforces). A serial that is already registered no longer
        // rejects the save with 422: the resolver mints a versioned variant
        // (SN-1 -> SN-1_v2) so every serial stays globally unique per company, and
        // the submitted => assigned mapping is reported back to the frontend.
        $resolutions = $this->serialVersionResolver->resolveMany($companyId, $serials, $serials);

        $variantBySubmitted = [];
        foreach ($resolutions as $resolution) {
            $variantBySubmitted[mb_strtolower((string) $resolution['submitted'])] = (string) $resolution['assigned'];
        }

        // Substitute each taken submitted serial with its assigned variant so the
        // variant rows (not the taken serials) are what registerChunkSerials() creates.
        $finalSerials = [];
        foreach ($serials as $serial) {
            $finalSerials[] = $variantBySubmitted[mb_strtolower($serial)] ?? $serial;
        }

        return ['serials' => $finalSerials, 'auto' => false, 'resolutions' => $resolutions];
    }

    private function inspectionTracksSerial(QcInspection $inspection): bool
    {
        $product = $inspection->purchaseOrderItem?->product ?? $inspection->product;

        return (bool) ($product?->hasSerialTracking);
    }

    private function parseSerialInput(mixed $input): array
    {
        $raw = is_array($input) ? $input : preg_split('/[\r\n,;]+/', (string) $input);

        return array_values(array_filter(
            array_map(fn ($serial) => trim((string) $serial), $raw ?: []),
            fn ($serial) => $serial !== ''
        ));
    }

    /**
     * Mints SN-<productCode>-<yymmdd>-<0001...>. Holds a Postgres advisory lock until the surrounding
     * transaction commits (same approach as generateBatchNo) so concurrent saves cannot mint the same number.
     *
     * @return string[]
     */
    private function generateSerialNos(Product $product, int $count, int $companyId): array
    {
        $year = now()->format('y');
        $prefix = 'SN-' . $year;

        // Serialize serial-number generation per company/year
        // so concurrent QC saves cannot generate duplicates.
        DB::statement(
            'SELECT pg_advisory_xact_lock(hashtext(?))',
            ['serial:' . $companyId . ':' . $prefix]
        );

        $max = 0;

        InventorySerial::withTrashed()
            ->where('companyId', $companyId)
            ->where('serial_no', 'like', $prefix . '%')
            ->pluck('serial_no')
            ->each(function ($serialNo) use ($prefix, &$max) {
                $suffix = substr($serialNo, strlen($prefix));

                if ($suffix !== '' && ctype_digit($suffix)) {
                    $max = max($max, (int) $suffix);
                }
            });

        $serials = [];

        for ($i = 1; $i <= $count; $i++) {
            $serials[] = $prefix . str_pad(
                (string) ($max + $i),
                6,
                '0',
                STR_PAD_LEFT
            );
        }

        return $serials;
    }
    /**
     * Stores the chunk's serial numbers in inventory_serials (current state) and writes one
     * 'qc_passed' ledger row per serial in inventory_serials_transactions. The ledger row points at the
     * inspection (referenceId) and the chunk log (referenceItemId), which is how a serial is later
     * traced back to its PO, vendor, batch and chunk GRN.
     */
    private function registerChunkSerials(QcInspection $inspection, array $plan, ?string $batchNo = null, ?int $chunkLogId = null): void
    {
        $inspection->loadMissing(['purchaseOrder', 'purchaseOrderItem.product', 'product']);

        $po      = $inspection->purchaseOrder;
        $product = $inspection->purchaseOrderItem?->product ?? $inspection->product;
        $service = app(InventorySerialService::class);

        $service->createMany([
            'companyId'       => $service->resolveCompanyId($inspection->companyId ?? $po?->companyId, $product?->id ?? $inspection->productId),
            'productId'       => $inspection->productId ?? $product?->id,
            'vendorId'        => $po?->vendorId,
            // The QC batch number (e.g. B265902-00001) is stored as the serial's batchId.
            'batchId'         => ($batchNo !== null && trim($batchNo) !== '') ? mb_substr(trim($batchNo), 0, 64) : null,
            'sectorId'        => $inspection->sectorId,
            'purchase_date'   => $po?->poDate ? Carbon::parse($po->poDate)->toDateString() : null,
            'warranty_months' => ($product?->hasWarranty && (int) $product->warrantyMonths > 0)
                ? (int) $product->warrantyMonths
                : null,
            'status'          => InventorySerial::STATUS_IN_STOCK,
        ], $plan['serials'], auth()->id(), $plan['auto'], [
            'transactionType' => InventorySerialTransaction::TYPE_QC_PASSED,
            'referenceType'   => InventorySerialTransaction::REFERENCE_QC,
            'referenceId'     => $inspection->id,
            'remarks'         => 'Passed QC'
                . ($inspection->inspectionNo
                    ? " {$inspection->inspectionNo}"
                    : ''),
        ]);
    }

    /**
     * Cancelling a QC removes the serials it registered, but only those that are still untouched:
     * in stock, with nothing in their history except this QC. Their ledger rows are deleted with them
     * (forceDelete) so the serial numbers are free to be registered again on a corrected QC.
     */
    private function discardUnusedQcSerials(QcInspection $inspection): void
    {
        $serialIds = InventorySerialTransaction::query()
            ->where('referenceType', InventorySerialTransaction::REFERENCE_QC)
            ->where('referenceId', $inspection->id)
            ->where('transactionType', InventorySerialTransaction::TYPE_QC_PASSED)
            ->pluck('serialId')
            ->unique();

        if ($serialIds->isEmpty()) {
            return;
        }

        $untouched = InventorySerial::query()
            ->whereIn('id', $serialIds)
            ->where('status', InventorySerial::STATUS_IN_STOCK)
            ->whereDoesntHave('transactions', function ($t) use ($inspection) {
                $t->where(function ($w) use ($inspection) {
                    $w->where('referenceType', '<>', InventorySerialTransaction::REFERENCE_QC)
                      ->orWhere('referenceId', '<>', $inspection->id);
                });
            })
            ->pluck('id');

        if ($untouched->isEmpty()) {
            return;
        }

        InventorySerialTransaction::query()->whereIn('serialId', $untouched)->delete();
        InventorySerial::withTrashed()->whereIn('id', $untouched)->forceDelete();
    }

    /**
     * Derives qc_inspections.result from the inspection's current numbers.
     *
     *  - pending           : nothing passed or failed yet
     *  - pass_with_deduct  : passed >= challan AND a moisture/fungus deduction exists
     *  - fully_pass        : passed >= challan
     *  - pass_with_reject  : passed < challan, failed > 0 and passed + failed >= challan
     *  - partial_pass      : anything else (passed < challan)
     *
     * Challan qty = sum of challanQty over the inspection's chunk logs (the
     * inspection row itself has no challanQty). If no chunk carries one, falls
     * back to the inspection's receivedQty.
     */
    public function resolveResult(QcInspection $inspection): string
    {
        $row = $inspection->newQueryWithoutScopes()
            ->whereKey($inspection->getKey())
            ->first(['id', 'passedQty', 'failedQty', 'receivedQty']);

        if (! $row) {
            return self::RESULT_PENDING;
        }

        $passed = (float) ($row->passedQty ?? 0);
        $failed = (float) ($row->failedQty ?? 0);

        if (($passed + $failed) <= self::QTY_EPSILON) {
            return self::RESULT_PENDING;
        }

        $challan = (float) QcChunkLog::query()
            ->where('inspectionId', $row->id)
            ->sum('challanQty');

        if ($challan <= self::QTY_EPSILON) {
            $challan = (float) ($row->receivedQty ?? 0);
        }

        return $this->classifyResult($passed, $failed, $challan, $this->hasQualityDeduction($row->id));
    }

    private function classifyResult(float $passed, float $failed, float $challan, bool $hasDeduction): string
    {
        $eps = self::QTY_EPSILON;

        if (($passed + $failed) <= $eps) {
            return self::RESULT_PENDING;
        }

        if ($passed >= $challan - $eps) {
            return $hasDeduction ? self::RESULT_PASS_WITH_DEDUCT : self::RESULT_FULLY_PASS;
        }

        if ($failed > $eps && ($passed + $failed) >= $challan - $eps) {
            return self::RESULT_PASS_WITH_REJECT;
        }

        return self::RESULT_PARTIAL_PASS;
    }

    /**
     * True when the inspection carries a moisture or fungus deduction above zero.
     *
     * Looks at every place a deduction can live — the detail rows and each
     * chunk log's parameterResults snapshot — and classifies an entry exactly
     * like the QC index page labels it:
     *   - `source` moisture / fungus  => quality deduction
     *   - `source` packaging / other  => not counted
     *   - no `source` (legacy)        => amount matches the param's packagesWeight
     *                                    => packaging (not counted); matches fungus
     *                                    or moisture => counted; otherwise a
     *                                    percentage entry is treated as moisture.
     */
    private function hasQualityDeduction(int $inspectionId): bool
    {
        $params = [];

        foreach (QcInspectionDetail::query()->where('inspectionId', $inspectionId)->get() as $detail) {
            $params[] = $detail->toArray();
        }

        foreach (QcChunkLog::query()->where('inspectionId', $inspectionId)->get(['id', 'parameterResults']) as $chunk) {
            foreach ($this->asArray($chunk->parameterResults) as $param) {
                $params[] = $param;
            }
        }

        foreach ($params as $param) {
            if (! is_array($param)) {
                continue;
            }

            $entries = $this->asArray($param['deductions'] ?? null);

            // Older single-entry shape on the param itself.
            if ($entries === [] && ! empty($param['deductionType'])) {
                $entries = [[
                    'deductionType'          => $param['deductionType'],
                    'deductionQtyFlat'       => $param['deductionQtyFlat'] ?? null,
                    'deductionQtyPercentage' => $param['deductionQtyPercentage'] ?? null,
                    'source'                 => $param['source'] ?? null,
                ]];
            }

            foreach ($entries as $entry) {
                if (! is_array($entry)) {
                    continue;
                }

                $type = $entry['deductionType'] ?? null;
                $flat = $entry['deductionQtyFlat'] ?? null;
                $pct  = $entry['deductionQtyPercentage'] ?? null;

                $amount = $type === 'percentage' ? $pct : ($type === 'flat' ? $flat : ($pct ?? $flat));

                if (! is_numeric($amount) || (float) $amount <= 0) {
                    continue;
                }

                if ($this->isQualityDeductionEntry($entry, $param, $type, (float) $amount)) {
                    return true;
                }
            }
        }

        return false;
    }

    private function isQualityDeductionEntry(array $entry, array $param, ?string $type, float $amount): bool
    {
        $source = $entry['source'] ?? null;

        if (in_array($source, ['moisture', 'fungus'], true)) {
            return true;
        }

        if ($source === 'packaging') {
            return false;
        }

        // No (or unknown) source: infer the reason the same way the index page does.
        $matches = fn ($value) => is_numeric($value) && abs((float) $value - $amount) < 0.005;

        // packagesWeight is a flat weight — a percentage entry can never be a
        // packaging deduction, even if its number happens to equal the weight
        // (e.g. 10% moisture on a 10 kg package).
        if ($type !== 'percentage' && $matches($param['packagesWeight'] ?? null)) {
            return false;
        }

        // A deduction sitting on a moisture / fungus parameter (e.g. "maize moisture").
        $name = strtolower((string) ($param['parameterName'] ?? $param['name'] ?? ''));
        if (str_contains($name, 'moisture') || str_contains($name, 'fungus')) {
            return true;
        }

        if ($matches($param['fungus'] ?? null) || $matches($param['moisture'] ?? null)) {
            return true;
        }

        return $type === 'percentage';
    }

    private function asArray(mixed $value): array
    {
        if (is_string($value)) {
            $value = json_decode($value, true);
        }

        return is_array($value) ? $value : [];
    }

    /** Recomputes the result and stores it when it changed. */
    private function syncResult(QcInspection $inspection): string
    {
        $result = $this->resolveResult($inspection);

        if ($inspection->newQueryWithoutScopes()->whereKey($inspection->getKey())->value('result') !== $result) {
            $inspection->update(['result' => $result]);
        }

        return $result;
    }

    public function handleFailedItems(QcInspection $inspection, string $disposition): QcInspection
    {
        $inspection->update([
            'failedItemsDisposition' => $disposition,
            'status' => 'completed',
        ]);
        $inspection->updateGrnItemStatus();
        return $inspection;
    }

    public function startInspection(QcInspection $inspection, int $userId): QcInspection
    {
        $inspection->update([
            'status'      => 'in_progress',
            'inspectedBy' => $userId,
            'inspectedAt' => now(),
            'updatedBy'   => $userId,
        ]);
        $inspection->updateGrnItemStatus();
        return $inspection;
    }

    public function completeInspection(QcInspection $inspection, ?string $result, int $userId, bool $overrideWarnings = false, ?string $resolutionNote = null): QcInspection
    {
        // $result is kept for signature compatibility; the stored result is
        // always derived from the quantities.
        $result = $this->resolveResult($inspection);

        $this->qcStandardService->ensureInspectionCanComplete($qcInspection = $inspection->fresh('warningLogs.standardDetail'), $result, $overrideWarnings, $resolutionNote, $userId);

        $inspection->update([
            'result'      => $result,
            'status'      => 'completed',
            'inspectedBy' => $userId,
            'inspectedAt' => now(),
            'updatedBy'   => $userId,
        ]);

        $inspection->updateGrnItemStatus();
        return $inspection->fresh(['details', 'warningLogs.inspectionDetail', 'warningLogs.standardDetail', 'warningLogs.resolver']);
    }

       public function receive(QcInspection $inspection, int $userId): QcInspection
{
    if ($inspection->status !== 'completed') {
        throw ValidationException::withMessages([
            'status' => 'QC Inspection must be completed before it can be received.',
        ]);
    }

    $inspection->update([
        'status' => 'received',
        'approvedBy' => $userId,
        'approvedAt' => now(),
        'updatedBy' => $userId,
    ]);

    $inspection->updateGrnItemStatus();

    return $inspection->fresh([
        'details',
        'warningLogs.inspectionDetail',
        'warningLogs.standardDetail',
        'warningLogs.resolver',
    ]);
}

    public function waiveInspection(QcInspection $inspection, string $reason, int $userId): QcInspection
    {
        $inspection->update([
            'result' => 'waived',
            'status' => 'completed',
            'remarks' => trim(($inspection->remarks ? $inspection->remarks . PHP_EOL : '') . 'Waived: ' . $reason),
            'approvedBy' => $userId,
            'approvedAt' => now(),
            'updatedBy' => $userId,
        ]);

        $inspection->updateGrnItemStatus();
        return $inspection->fresh(['details', 'warningLogs.inspectionDetail', 'warningLogs.standardDetail', 'warningLogs.resolver']);
    }

    // public function cancelInspection(QcInspection $inspection): QcInspection
    // {
    //     $inspection->update([
    //         'status' => 'cancelled',
    //         'result' => 'pending',
    //         'updatedBy' => auth()->id(),
    //     ]);
    //     return $inspection->fresh(['details', 'warningLogs.inspectionDetail', 'warningLogs.standardDetail', 'warningLogs.resolver']);
    // }

 public function cancelInspection(QcInspection $inspection): QcInspection
{
    if ($inspection->status === 'received') {
        throw ValidationException::withMessages([
            'status' => 'Cannot cancel a received QC inspection. Please cancel its GRN first.',
        ]);
    }

    $chunkIds = QcChunkLog::where('inspectionId', $inspection->id)->pluck('id');

    $hasActiveGrn = GoodsReceiveNote::query()
        ->whereIn('qcChunkLogId', $chunkIds)
        ->where('status', '!=', 'cancelled')
        ->exists();

    if ($hasActiveGrn) {
        throw ValidationException::withMessages([
            'status' => 'Cannot cancel QC inspection because a GRN has already been created and received. Please cancel the GRN first.',
        ]);
    }

    $this->discardUnusedQcSerials($inspection);

    $inspection->update([
        'status' => 'cancelled',
        'result' => 'pending',
        'updatedBy' => auth()->id(),
    ]);

    return $inspection->fresh(['details', 'warningLogs.inspectionDetail', 'warningLogs.standardDetail', 'warningLogs.resolver']);
}

    public function getVendorQcPerformance(Vendor $vendor): array
    {
        $totalInspections = QcInspection::whereHas('grn', function ($query) use ($vendor) {
            $query->where('vendorId', $vendor->id);
        })->count();

        $passedInspections = QcInspection::whereHas('grn', function ($query) use ($vendor) {
            $query->where('vendorId', $vendor->id);
        })->whereIn('result', ['passed', self::RESULT_FULLY_PASS, self::RESULT_PASS_WITH_DEDUCT])->count();

        return [
            'total' => $totalInspections,
            'passed' => $passedInspections,
            'passRate' => $totalInspections > 0 ? round(($passedInspections / $totalInspections) * 100, 2) : 0,
        ];
    }

    public function getQcAnalytics(array $filters = []): array
    {
        $query = QcInspection::query();

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }
        if (!empty($filters['vendorId'])) {
            $query->whereHas('grn', fn ($builder) => $builder->where('vendorId', $filters['vendorId']));
        }
        if (!empty($filters['productId'])) {
            $query->where('productId', $filters['productId']);
        }

        $inspections = $query->get();

        return [
            'total' => $inspections->count(),
            'completed' => $inspections->where('status', 'completed')->count(),
            'pending' => $inspections->where('status', 'pending')->count(),
            'passed' => $inspections->whereIn('result', ['passed', self::RESULT_FULLY_PASS, self::RESULT_PASS_WITH_DEDUCT])->count(),
            'failed' => $inspections->whereIn('result', ['failed', self::RESULT_PASS_WITH_REJECT])->count(),
            'byResult' => collect(array_merge(self::RESULTS, ['passed', 'failed', 'partial', 'waived']))
                ->mapWithKeys(fn ($r) => [$r => $inspections->where('result', $r)->count()])
                ->all(),
            'warningOpen' => $inspections->load('warningLogs')->sum(fn (QcInspection $inspection) => $inspection->warningLogs->where('resolutionStatus', 'open')->count()),
        ];
    }

    public function generateInspectionNo(?Company $company = null): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "QC-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = QcInspection::withTrashed()
                ->where('inspectionNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->inspectionNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
        });
    }

    public function buildTrackingPreview(PurchaseOrder $po, ?string $challanNo, array $poItemIds, ?int $sectorId = null): array
    {
        $po->loadMissing(['items.product', 'company']);
        $company = $po->company;
        $normalizedChallan = $this->normalizeChallanNo($challanNo);

        $lotNo = null;
        if ($normalizedChallan !== null && $company) {
            $existing = QcChallanLot::query()
                ->where('companyId', $company->id)
                ->where('challanNo', $normalizedChallan)
                ->value('lotNo');
            $lotNo = $existing ?: $this->peekLotNo($company);
        }

        $lines = [];
        foreach ($poItemIds as $poItemId) {
            $poItem = $po->items->firstWhere('id', (int) $poItemId)
                ?? PurchaseOrderItem::query()->where('poId', $po->id)->find($poItemId);
            if (!$poItem) { continue; }

            // Only preview reusing a batch from a row that is:
            //   - the SAME sector (sector-strict, mirrors bulkCreateFromPo — a
            //     different sector's batch is never this line's "same batch")
            //   - still OPEN for further chunks ('received' is terminal, and
            //     its batchNo can never be reused on another row — see the
            //     qc_inspections_batchno_unique fix above)
            // With no matching open row, batchNo stays null so the frontend
            // shows "auto new batch" instead of a stale/foreign batch number.
            $inspection = QcInspection::query()
                ->where('poId', $po->id)
                ->where('poItemId', $poItem->id)
                ->when(
                    $sectorId !== null,
                    fn ($q) => $q->where('sectorId', $sectorId),
                    fn ($q) => $q->whereNull('sectorId'),
                )
                ->whereIn('status', ['pending', 'in_progress', 'completed'])
                ->whereNotNull('batchNo')
                ->latest('id')
                ->first();

            $batchNo = $inspection?->batchNo;
            if (!$batchNo && $poItem->product) {
                $batchNo = $this->peekBatchNo($poItem->product);
            }

            $lines[] = [
                'poItemId'     => (int) $poItem->id,
                'batchNo'      => $batchNo,
                'expiryDate'   => $this->computeDefaultExpiryDate($po, $poItem),
                'warrantyDays' => $poItem->warrantyDays !== null ? (int) $poItem->warrantyDays : null,
                'hasSerialTracking' => (bool) ($poItem->product?->hasSerialTracking),
            ];
        }

        return [
            'lotNo' => $lotNo,
            'lines' => $lines,
        ];
    }

    private function resolveTrackingForRecord(QcInspection $inspection, array $results, ?string $challanNo): array
    {
        $inspection->loadMissing(['purchaseOrder', 'purchaseOrderItem.product', 'product', 'company']);

        $po = $inspection->purchaseOrder;
        $poItem = $inspection->purchaseOrderItem;
        $company = $inspection->company;

        $lotNo = null;
        if ($challanNo !== null && $company) {
            $lotNo = $this->resolveOrCreateLotForChallan($company, $challanNo);
        }

        $expiryDate = null;
        if (array_key_exists('expiryDate', $results) && $results['expiryDate'] !== null && $results['expiryDate'] !== '') {
            $expiryDate = substr((string) $results['expiryDate'], 0, 10);
        } else {
            $expiryDate = $inspection->expiryDate 
                ? $inspection->expiryDate->format('Y-m-d') 
                : $this->computeDefaultExpiryDate($po, $poItem);
        }

        $poItem->loadMissing('product');
        $product = $poItem->product ?? $inspection->product;
        if (!$product) {
            throw ValidationException::withMessages([
                'batchNo' => 'Cannot assign batch number without a product on the PO line.',
            ]);
        }

        // Robust boolean filtering for "false"/"true" string flags
        $newBatchPerChunk = array_key_exists('newBatchPerChunk', $results) 
            ? filter_var($results['newBatchPerChunk'], FILTER_VALIDATE_BOOLEAN) 
            : true;

        $batchNo = null;
        if (!$newBatchPerChunk) {
            // Prioritize live inspection row instance memory over provided overrides
            $batchNo = $inspection->batchNo;
        }

        if (!$batchNo && array_key_exists('batchNo', $results) && $results['batchNo'] !== null && $results['batchNo'] !== '') {
            $candidate = $results['batchNo'];

          
            $ownedByOtherRow = QcInspection::withTrashed()->where('batchNo', $candidate)
                ->where('id', '!=', $inspection->id)
                ->exists();

            if (!$ownedByOtherRow) {
                $batchNo = $candidate;
            }
        }

        if (!$batchNo) {
            if (!$newBatchPerChunk) {
              
                $batchNo = QcInspection::where('poItemId', $poItem->id)
                    ->where('productId', $product->id)
                    ->where('sectorId', $inspection->sectorId)
                    ->where('id', $inspection->id)
                    ->whereNotNull('batchNo')
                    ->value('batchNo');
            }
            $batchNo = $batchNo ?: $this->generateBatchNo($product);
        }

        $inspectionUpdates = [];
        $inspectionUpdates['batchNo'] = $batchNo;
        
        if ($lotNo) {
            $inspectionUpdates['lotNo'] = $lotNo;
        }
        if ($poItem && $inspection->warrantyDays === null && $poItem->warrantyDays !== null) {
            $inspectionUpdates['warrantyDays'] = (int) $poItem->warrantyDays;
        }

        return [
            'lotNo'              => $lotNo,
            'batchNo'            => $batchNo,
            'expiryDate'         => $expiryDate,
            'inspectionUpdates'  => $inspectionUpdates,
        ];
    }

    private function resolveExpiryDate(
        QcInspection $inspection,
        array $results,
        ?PurchaseOrder $po,
        ?PurchaseOrderItem $poItem
    ): ?string {
        if (array_key_exists('expiryDate', $results) && $results['expiryDate'] !== null && $results['expiryDate'] !== '') {
            return substr((string) $results['expiryDate'], 0, 10);
        }
        if ($inspection->expiryDate) {
            return $inspection->expiryDate->format('Y-m-d');
        }
        return $this->computeDefaultExpiryDate($po, $poItem);
    }

    public function computeDefaultExpiryDate(?PurchaseOrder $po, ?PurchaseOrderItem $poItem): ?string
    {
        if (!$po || !$poItem || $poItem->warrantyDays === null) { return null; }
        $baseDate = null;

        if ($poItem->id) {
            $baseDate = PoDeliverySchedule::query()
                ->where('poItemId', $poItem->id)
                ->whereNotNull('scheduledDate')
                ->orderBy('scheduledDate')
                ->value('scheduledDate');
        }
        if (!$baseDate) { $baseDate = $po->expectedDeliveryDate; }
        if (!$baseDate) { $baseDate = $po->poDate; }
        if (!$baseDate) { return null; }

        return Carbon::parse($baseDate)->addDays((int) $poItem->warrantyDays)->format('Y-m-d');
    }

    public function resolveOrCreateLotForChallan(Company $company, string $challanNo): string
    {
        $normalized = $this->normalizeChallanNo($challanNo);
        if ($normalized === null) {
            throw ValidationException::withMessages([
                'challanNo' => 'A valid challan number is required to assign a lot number.',
            ]);
        }

        $existing = QcChallanLot::query()
            ->where('companyId', $company->id)
            ->where('challanNo', $normalized)
            ->lockForUpdate()
            ->first();

        if ($existing) { return $existing->lotNo; }

        $lotNo = $this->generateLotNo($company);
        QcChallanLot::query()->create([
            'companyId' => $company->id,
            'challanNo' => $normalized,
            'lotNo'     => $lotNo,
        ]);

        return $lotNo;
    }

    public function generateLotNo(Company $company): string
    {
        $year = now()->format('Y');
        $month = now()->format('m');
        $prefix = "LOT-{$year}{$month}-";

        $last = QcChallanLot::query()
            ->where('lotNo', 'like', "{$prefix}%")
            ->lockForUpdate()
            ->orderByDesc('id')
            ->first();

        $number = $last ? (int) substr($last->lotNo, strlen($prefix)) + 1 : 1;
        return $prefix . str_pad((string) $number, 6, '0', STR_PAD_LEFT);
    }

    public function peekLotNo(Company $company): string
    {
        $year = now()->format('Y');
        $month = now()->format('m');
        $prefix = "LOT-{$year}{$month}-";

        $last = QcChallanLot::query()
            ->where('lotNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->first();

        $number = $last ? (int) substr($last->lotNo, strlen($prefix)) + 1 : 1;
        return $prefix . str_pad((string) $number, 6, '0', STR_PAD_LEFT);
    }

    /**
     * Max numeric suffix ever used for a batch prefix, or null when none.
     *
     * The suffix is read from `batchNo` by position — only rows whose suffix
     * is purely numeric count, so manual/legacy values can never poison the
     * sequence (e.g. a hand-typed "B26938-ABC" no longer makes the next
     * number collide with B26938-00001).
     */
    // private function maxBatchSuffix(string $prefix, int $prefixLen): ?int
    // {
    //     // The position is inlined as an int literal on purpose: binding it
    //     // as a parameter makes Postgres resolve `substring(x from ?)` to
    //     // the regex form `substring(x from pattern)`, which would extract
    //     // the first digit run instead of the positional suffix.
    //     $suffixStart = $prefixLen + 1;

    //     $maxSuffix = QcInspection::withTrashed()
    //         ->where('batchNo', 'like', "{$prefix}%")
    //         ->whereRaw('"batchNo" ~ ?', ['^' . preg_quote($prefix, '/') . '[0-9]+$'])
    //         ->selectRaw("MAX(CAST(substring(\"batchNo\" from {$suffixStart}) AS bigint)) AS max_suffix")
    //         ->value('max_suffix');

    //     return $maxSuffix !== null ? (int) $maxSuffix : null;
    // }

    // public function generateBatchNo(Product $product): string
    // {
    //     $year = now()->format('y');
    //     $prefix = "B{$year}{$product->id}-";

    //     // Serialize batch minting per prefix across transactions. The old
    //     // "lock the latest matching row" approach could not prevent
    //     // collisions: the FOR UPDATE lock sits on the previous row while the
    //     // new number is stamped onto a different row, so two concurrent
    //     // saves minted the same next number and the second one hit
    //     // qc_inspections_batchno_unique.
    //     DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

    //     $maxSuffix = $this->maxBatchSuffix($prefix, strlen($prefix));
    //     $number = $maxSuffix !== null ? $maxSuffix + 1 : 1;
    //     return $prefix . str_pad((string) $number, 5, '0', STR_PAD_LEFT);
    // }

    // public function peekBatchNo(Product $product): string
    // {
    //     $year = now()->format('y');
    //     $prefix = "B{$year}{$product->id}-";

    //     $maxSuffix = $this->maxBatchSuffix($prefix, strlen($prefix));
    //     $number = $maxSuffix !== null ? $maxSuffix + 1 : 1;
    //     return $prefix . str_pad((string) $number, 5, '0', STR_PAD_LEFT);
    // }

    public function generateBatchNo(Product $product): string
{
    return $this->batchNumbers->generate($product);
}

public function peekBatchNo(Product $product): string
{
    return $this->batchNumbers->peek($product);
}

    private function normalizeChallanNo(?string $challanNo): ?string
    {
        if ($challanNo === null) { return null; }
        $normalized = trim($challanNo);
        return $normalized === '' ? null : $normalized;
    }

    public function correctChunkLog(QcInspection $inspection, QcChunkLog $chunk, array $data): QcChunkLog
    {
        return DB::transaction(function () use ($inspection, $chunk, $data) {
            if ((int) $chunk->inspectionId !== (int) $inspection->id) {
                throw ValidationException::withMessages([
                    'chunk' => ['The chunk log does not belong to this inspection.'],
                ]);
            }

            if (! in_array($inspection->status, ['pending', 'in_progress'], true)) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Chunk correction is only allowed while the inspection is pending or in progress.',
                    ],
                ]);
            }

            $mutable = [
                'challanNo',
                'lotNo',
                'batchNo',
                'serialNo',
                'expiryDate',
                'remarks',
                'passedQtyDelta',
                'failedQtyDelta',
                'parameterResults',
            ];

            $updates = [];
            foreach ($mutable as $key) {
                if (array_key_exists($key, $data)) {
                    $updates[$key] = $data[$key];
                }
            }

            // Serial-tracked products have registered serial numbers tied to the passed quantity,
            // so those two fields can't be edited through a chunk correction.
            $chunkProduct = $inspection->purchaseOrderItem?->product ?? $inspection->product;
            if ($chunkProduct && $chunkProduct->hasSerialTracking) {
                $qtyChanged = array_key_exists('passedQtyDelta', $updates)
                    && abs((float) $updates['passedQtyDelta'] - (float) $chunk->passedQtyDelta) > 0.0001;
                $serialChanged = array_key_exists('serialNo', $updates)
                    && trim((string) $updates['serialNo']) !== trim((string) $chunk->serialNo);

                if ($qtyChanged || $serialChanged) {
                    throw ValidationException::withMessages([
                        'serialNo' => 'This product is serial-tracked, so the passed quantity and serial numbers cannot be changed in a chunk correction.',
                    ]);
                }
            }

            if (array_key_exists('challanNo', $updates)) {
                $updates['challanNo'] = $this->normalizeChallanNo($updates['challanNo']);
            }

            if ($updates !== []) {
                $chunk->update($updates);
                $chunk->refresh();
            }

            $this->recomputeChunkLogTotals($inspection->fresh());
            $inspection->refresh();
            $this->syncResult($inspection);

            $latestChunk = $inspection->chunkLogs()
                ->orderByDesc('recordedAt')
                ->orderByDesc('id')
                ->first();

            if (
                $latestChunk
                && (int) $latestChunk->id === (int) $chunk->id
                && is_array($chunk->parameterResults)
            ) {
                $this->syncInspectionDetailsFromParameterResults($inspection, $chunk->parameterResults);
                $inspection->update([
                    'parameterResults' => $chunk->parameterResults,
                    'updatedBy' => auth()->id(),
                ]);
            }

            if (array_key_exists('parameterResults', $data)) {
                $this->qcStandardService->syncWarningsForInspection($inspection->fresh('details'));
            }

            $this->reconcileChunkGrn($chunk->fresh());

            $failedDelta = (float) ($chunk->failedQtyDelta ?? 0);
            if ($failedDelta > 0) {
                app(QcFailedItemService::class)->materializeFromChunk($chunk->fresh());
                QcFailedItem::query()
                    ->where('qcChunkLogId', $chunk->id)
                    ->update(['failedQty' => $failedDelta]);
            }

            $inspection->fresh()->updateGrnItemStatus();

            return $chunk->fresh(['recordedByUser']);
        });
    }

    private function recomputeChunkLogTotals(QcInspection $inspection): void
    {
        $chunks = $inspection->chunkLogs()
            ->orderBy('recordedAt')
            ->orderBy('id')
            ->get();

        $runningPassed = 0.0;
        $runningFailed = 0.0;

        foreach ($chunks as $chunkRow) {
            $runningPassed += (float) ($chunkRow->passedQtyDelta ?? 0);
            $runningFailed += (float) ($chunkRow->failedQtyDelta ?? 0);
            $chunkRow->update([
                'passedQtyTotal' => $runningPassed,
                'failedQtyTotal' => $runningFailed,
            ]);
        }

        $receivedQty = (float) ($inspection->receivedQty ?? 0);
        $inspected = $runningPassed + $runningFailed;

        if ($inspected > $receivedQty) {
            $receivedQty = $inspected;
        }

        $inspection->update([
            'passedQty' => $runningPassed,
            'failedQty' => $runningFailed,
            'inspectedQty' => min($receivedQty, $inspected),
            'pendingQty' => max(0.0, $receivedQty - $inspected),
            'receivedQty' => $receivedQty,
            // 'sampleQty' => $receivedQty,
            'updatedBy' => auth()->id(),
        ]);

        $inspection->update([
            'overallScore' => $inspection->fresh()->calculateScore(),
        ]);
    }

    private function syncInspectionDetailsFromParameterResults(
        QcInspection $inspection,
        array $parameterResults
    ): void {
        foreach ($parameterResults as $detailPayload) {
            if (! is_array($detailPayload)) {
                continue;
            }

            $detail = null;
            if (isset($detailPayload['id'])) {
                $detail = QcInspectionDetail::query()
                    ->where('inspectionId', $inspection->id)
                    ->where('id', $detailPayload['id'])
                    ->first();
            }
            if (! $detail && isset($detailPayload['parameterId'])) {
                $detail = QcInspectionDetail::query()
                    ->where('inspectionId', $inspection->id)
                    ->where('parameterId', $detailPayload['parameterId'])
                    ->first();
            }

            if (! $detail && isset($detailPayload['parameterId'])) {
                $detail = QcInspectionDetail::create([
                    'inspectionId' => $inspection->id,
                    'parameterId' => $detailPayload['parameterId'],
                    'parameterName' => $detailPayload['parameterName'] ?? 'Parameter',
                    'unit' => $detailPayload['unit'] ?? null,
                    'minValue' => $detailPayload['minValue'] ?? null,
                    'maxValue' => $detailPayload['maxValue'] ?? null,
                ]);
            }

            if (! $detail) {
                continue;
            }

            $deductions = $this->normalizeDeductions(
                $detailPayload['deductions'] ?? $detail->deductions
            );

            $detail->fill([
                'actualValue'    => $detailPayload['actualValue'] ?? $detail->actualValue,
                'remarks'        => $detailPayload['remarks'] ?? $detail->remarks,
                'moisture'       => $detailPayload['moisture'] ?? $detail->moisture,
                'fungus'         => $detailPayload['fungus'] ?? $detail->fungus,
                'packagesQty'    => $detailPayload['packagesQty'] ?? $detail->packagesQty,
                'packagesWeight' => $detailPayload['packagesWeight'] ?? $detail->packagesWeight,
                'deductions'     => $deductions,
            ]);

            if (isset($detailPayload['isPassed'])) {
                $detail->isPassed = (bool) $detailPayload['isPassed'];
            } else {
                $detail->isPassed = $detail->evaluate();
            }

            $detail->save();
        }
    }

    private function reconcileChunkGrn(QcChunkLog $log): void
    {
        $child = GoodsReceiveNote::query()->where('qcChunkLogId', $log->id)->first();

        if (! $child) {
            return;
        }

        $passedDelta = max(0.0, (float) ($log->passedQtyDelta ?? 0));
        $failedDelta = max(0.0, (float) ($log->failedQtyDelta ?? 0));
        $receivedQty = $passedDelta + $failedDelta;

        $item = $child->items()->first();
        if ($item) {
            $unitPrice = (float) ($item->unitPrice ?? 0);
            $item->update([
                'receivedQty' => $receivedQty,
                'acceptedQty' => $passedDelta,
                'rejectedQty' => $failedDelta,
                'adjustedQty' => $passedDelta,
                'totalAmount' => $unitPrice * $receivedQty,
                'batchNo' => $log->batchNo ?? $item->batchNo,
                'lotNo' => $log->lotNo ?? $item->lotNo,
                'serialNo' => $log->serialNo ?? $item->serialNo,
                'expiryDate' => $log->expiryDate ?? $item->expiryDate,
            ]);
        }

        $parent = $child->parent()->first();
        if ($parent) {
            $parent->recomputeFromChunks();
            if ($parent->purchaseOrder) {
                app(PurchaseOrderService::class)->syncReceivingState($parent->purchaseOrder);
            }
        }
    }
}