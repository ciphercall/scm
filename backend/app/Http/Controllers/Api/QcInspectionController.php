<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\QcInspection;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Vendor;
use App\Services\QcService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Http\Requests\StoreQcInspectionRequest;
use App\Http\Requests\UpdateQcInspectionRequest;
use App\Http\Requests\RecordQcResultsRequest;
use App\Http\Requests\CompleteQcRequest;
use App\Http\Requests\WaiveQcRequest;
use App\Http\Requests\BulkCreateQcInspectionRequest;
use App\Traits\UploadAble;
use App\Http\Requests\HandleFailedItemsRequest;
use App\Http\Requests\UpdateQcChunkLogRequest;
use App\Http\Resources\QcInspectionResource;
use App\Http\Resources\QcChunkLogResource;
use App\Models\QcChunkLog;
use App\Http\Resources\DocumentPrintRecordResource;
use App\Services\DocumentPrintService;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;
use Illuminate\Database\QueryException;

class QcInspectionController extends Controller
{
    use UploadAble;

    private const INSPECTION_COLUMNS = [
        'id', 'inspectionNo', 'poId', 'poItemId', 'grnId', 'grnItemId', 'productId', 'companyId',
        'sectorId', 'qcDepartmentId', 'receivedQty', 'sampleQty', 'passedQty', 'failedQty',
        'pendingQty', 'inspectedQty', 'uomId', 'batchNo', 'lotNo', 'manufactureDate', 'expiryDate', 'warrantyDays',
        'overallScore', 'result', 'resultSummary', 'failureReason', 'failedItemsDisposition',
        'remarks', 'challanNo', 'status', 'assignedTo', 'inspectedBy', 'inspectedAt', 'approvedBy',
        'approvedAt', 'createdBy', 'updatedBy', 'created_at', 'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'grn:id,grnNo,status,grnDate,vendorId,companyId,sectorId',
        'grnItem:id,grnId,productId,receivedQty,acceptedQty,rejectedQty,uomId,batchNo,lotNo',
        'grnItem.unit:id,name',
        'unit:id,name',
        'purchaseOrder:id,poNo,status,vendorId,companyId,sectorId',
        'purchaseOrder.vendor:id,display_name,legal_name',
        'purchaseOrderItem:id,poId,productId,quantity,receivedQty,acceptedQty,rejectedQty,pendingQty,uomId,warrantyDays',
        'purchaseOrderItem.unit:id,name',
        'product:id,productId,productName,isRawMaterial,hasSerialTracking,unitId,categoryId,subCategoryId,childCategoryId',
        'qcDepartment:id,code,name,color,icon',
        'company:id,nameEn,nameBn',
        'sector:id,name',
        'assignedToUser:id,name,username,email',
        'inspector:id,name,username,email',
        'approver:id,name,username,email',
        'creator:id,name,username,email',
        'updater:id,name,username,email',
        // Lightweight parameter-name list so the QC index (grouped-by-PO
        // "Parameters" column) can show parameter names without needing a
        // full detail fetch per row.
        'details.parameter:id,parameterCode,parameterName,unit',
        // Compact per-chunk data — needed by the GRN create-form's
        // "passed/waived/partial QC outcomes" preview (buildLinePreview in
        // GrnForm.jsx), which renders one row per pending chunk and reads
        // challanQty/challanNo off each chunk. Without this, chunkLogs is
        // absent from index/getAll() responses and the frontend silently
        // falls back to the aggregated row, showing the always-null
        // top-level inspection.challanQty instead of the real per-chunk
        // value. grnId is included so the frontend's "already linked to a
        // GRN" pending-chunk filter can actually work.
        'chunkLogs:id,inspectionId,challanNo,challanQty,lotNo,batchNo,serialNo,expiryDate,passedQtyDelta,failedQtyDelta,passedQtyTotal,failedQtyTotal,recordedBy,recordedAt',
        // The FK for "is this chunk already on a GRN?" lives on the GRN row
        // (goods_receive_notes.qcChunkLogId), not on qc_chunk_logs — so this
        // must be the reverse relation, not a column on chunkLogs itself.
        // Confirm QcChunkLog::grn() exists as hasOne(GoodsReceiveNote::class,
        // 'qcChunkLogId') before relying on this — needed for the frontend's
        // pending-chunk filter (`!log?.grnId && !log?.grn`) to actually
        // exclude chunks that already have a GRN.
        'chunkLogs.grn:id,grnNo,status,qcChunkLogId',
    ];

    private const DETAIL_RELATIONS = [
        'warningLogs.inspectionDetail:id,inspectionId,parameterId,parameterName,unit,specification,actualValue,minValue,maxValue,isPassed,remarks',
        'warningLogs.standardDetail:id,standardId,parameterId,parameterName,unit,targetValue,minValue,maxValue,toleranceValue,isMandatory',
        'warningLogs.resolver:id,name,username,email',
        'chunkLogs.recordedByUser:id,name,username,email',
        ...self::COMPACT_RELATIONS,
    ];

    public function __construct(
    private QcService $qcService,
    private DocumentPrintService $documentPrintService
) {}

    /**
     * validated() only returns keys that the form request declares, so serialNo / serialAuto are
     * silently dropped when a request class doesn't list them, and then nothing reaches
     * inventory_serials. Read them straight from the request instead. QcService still validates
     * them (count, duplicates, uniqueness), so this doesn't skip any checking.
     *
     * @return array{serialNo?: string|array, serialAuto?: bool}
     */
    private function serialFieldsFrom(Request $request, string $prefix): array
    {
        $fields = [];

        $auto = $request->input($prefix . 'serialAuto');
        if ($auto !== null && $auto !== '') {
            $fields['serialAuto'] = filter_var($auto, FILTER_VALIDATE_BOOLEAN);
        }

        $serialNo = $request->input($prefix . 'serialNo');
        if (is_string($serialNo) && trim($serialNo) !== '') {
            $fields['serialNo'] = $serialNo;
        } elseif (is_array($serialNo)) {
            $fields['serialNo'] = array_values(array_filter(
                array_map(fn ($serial) => is_scalar($serial) ? trim((string) $serial) : '', $serialNo),
                fn ($serial) => $serial !== ''
            ));
        }

        return $fields;
    }

    /** Validated bulk payload with each line's serial fields restored from the raw request. */
    private function withLineSerialFields(Request $request): array
    {
        $payload = $request->validated();

        foreach (($payload['lines'] ?? []) as $index => $line) {
            $payload['lines'][$index] = array_merge($line, $this->serialFieldsFrom($request, "lines.{$index}."));
        }

        return $payload;
    }

    protected function inspectionRelations(): array
    {
        return self::DETAIL_RELATIONS;
    }

    /**
     * Serial-tracked products keep their serials in inventory_serials (ledger rows 'qc_passed'
     * pointing at the inspection), not on qc_chunk_logs.serialNo. Fill each chunk's serialNo from
     * that ledger so the QC pages can show them, including inspections saved before serials were
     * copied onto chunks. Chunks are walked in id order and take as many serials as units they
     * passed (passedQtyDelta), in the order the serials were registered.
     *
     * @param iterable<QcInspection> $inspections inspections with chunkLogs already loaded
     */
    private function attachChunkSerials(iterable $inspections): void
    {
        $byInspection = [];
        foreach ($inspections as $inspection) {
            if ($inspection->relationLoaded('chunkLogs') && $inspection->chunkLogs->isNotEmpty()) {
                $byInspection[$inspection->id] = $inspection;
            }
        }
        if ($byInspection === []) {
            return;
        }

        $ledger = (new \App\Models\InventorySerialTransaction())->getTable();
        $master = (new \App\Models\InventorySerial())->getTable();

        $names = DB::table("{$ledger} as t")
            ->join("{$master} as s", 's.id', '=', 't.serialId')
            ->where('t.referenceType', \App\Models\InventorySerialTransaction::REFERENCE_QC)
            ->where('t.transactionType', \App\Models\InventorySerialTransaction::TYPE_QC_PASSED)
            ->whereIn('t.referenceId', array_keys($byInspection))
            ->orderBy('t.id')
            ->get(['t.referenceId', 's.serial_no'])
            ->groupBy('referenceId');

        foreach ($byInspection as $inspectionId => $inspection) {
            $pool = ($names[$inspectionId] ?? collect())->pluck('serial_no')->values()->all();
            if ($pool === []) {
                continue;
            }

            $offset = 0;
            foreach ($inspection->chunkLogs->sortBy('id') as $chunk) {
                $take  = (int) round((float) ($chunk->passedQtyDelta ?? 0));
                $slice = array_slice($pool, $offset, $take);
                $offset += $take;

                if ($slice !== [] && trim((string) ($chunk->serialNo ?? '')) === '') {
                    $chunk->setAttribute('serialNo', implode(', ', $slice));
                }
            }
        }
    }

    private function compactInspection(QcInspection $inspection): QcInspectionResource
    {
        $inspection->unsetRelation('details');
        $inspection->unsetRelation('warningLogs');

        $inspection
            ->load(self::COMPACT_RELATIONS)
            ->loadCount(['details', 'warningLogs'])
            ->loadCount([
                'warningLogs as open_warning_logs_count' => fn ($query) => $query->whereIn('resolutionStatus', ['open', 'escalated', 'rejected']),
            ]);
        $this->attachChunkSerials([$inspection]);

        return new QcInspectionResource($inspection);
    }

    private function detailInspection(QcInspection $inspection): QcInspectionResource
    {
        $inspection
            ->load(self::DETAIL_RELATIONS)
            ->loadCount(['details', 'warningLogs'])
            ->loadCount([
                'warningLogs as open_warning_logs_count' => fn ($query) => $query->whereIn('resolutionStatus', ['open', 'escalated', 'rejected']),
            ]);
        $this->attachChunkSerials([$inspection]);

        return new QcInspectionResource($inspection);
    }

   
   public function index(Request $request)
    {
        $query = QcInspection::query()
            ->select(self::INSPECTION_COLUMNS)
            ->with(self::COMPACT_RELATIONS)
            ->withCount(['details', 'warningLogs'])
            ->withCount([
                'warningLogs as open_warning_logs_count' => fn ($warningQuery) => $warningQuery->whereIn('resolutionStatus', ['open', 'escalated', 'rejected']),
            ])
            ->latest();

        if ($request->filled('qcDepartmentId')) {
            $query->where('qcDepartmentId', $request->qcDepartmentId);
        }

        if ($request->filled('status')) {
            $status = $request->input('status');

            $query->where(function ($statusQuery) use ($status) {
                $statusQuery->where('status', $status)
                    ->orWhere('result', $status);
            });
        }

        if ($request->filled('poId')) {
            $query->where('poId', $request->input('poId'));
        }

        if ($request->filled('grnId')) {
            $query->where('grnId', $request->input('grnId'));
        }

        if ($request->filled('vendorId')) {
            $vendorId = (int) $request->input('vendorId');
            $query->where(function ($vendorQuery) use ($vendorId) {
                $vendorQuery->whereHas('purchaseOrder', fn ($po) => $po->where('vendorId', $vendorId))
                    ->orWhereHas('grn', fn ($grn) => $grn->where('vendorId', $vendorId));
            });
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('inspectionNo', 'ilike', "%{$search}%")
                    ->orWhereHas('grn', fn ($grnQuery) => $grnQuery->where('grnNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('purchaseOrder', fn ($poQuery) => $poQuery->where('poNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    });
            });
        }

        $this->applyDateRangeFilter($request, $query, 'created_at');
        $this->applyProductHierarchyFilter($request, $query, 'product');

        if ($request->boolean('uninvoiced_only')) { 
            $currentGrnId = $request->input('currentGrnId'); 

            $query->where(function ($mainFilter) use ($currentGrnId) {
                $mainFilter->whereDoesntHave('grn')
                
                ->whereDoesntHave('grnChunks'); 

                if ($currentGrnId) {
                    $mainFilter->orWhere('grnId', $currentGrnId)
                               ->orWhereHas('grnChunks', function ($chunk) use ($currentGrnId) {
                                   $chunk->where('grn_id', $currentGrnId);
                               });
                }
            });
        }

        $page = $query->paginate($this->resolvePaginationLimit($request, 100, 500));
        $this->attachChunkSerials($page->getCollection());

        return QcInspectionResource::collection($page);
    }

    

    public function store(StoreQcInspectionRequest $request)
    {
        try {
            $inspection = new QcInspection();
            $data = $request->validated();

            $data['inspectionNo'] = retry(
                3,
                fn () => DB::transaction(fn () => $this->qcService->generateInspectionNo(null)),
                25,
                fn (\Throwable $e) => $e instanceof QueryException && $e->getCode() === '23505',
            );

            if ($request->hasFile('photos')) {
                $photoNames = [];
                foreach ($request->file('photos') as $file) {
                    $filename = $this->uploadOne($file, 600, 600, config('imagepath.qc'));
                    $photoNames[] = $filename;
                }
                $data['photos'] = $photoNames;
            }

          if ($request->hasFile('documents')) {
            $docNames = [];
            foreach ($request->file('documents') as $file) {
                $filename = $this->uploadOne($file, 0, 0, config('imagepath.qc_docs')); 
                $docNames[] = $filename;
            }
            $data['documents'] = $docNames;
        }

            $data['createdBy'] = auth()->id();
            $inspection = QcInspection::create($data);

            return response()->json([
                'message' => 'Inspection created successfully',
                'data' => $this->compactInspection($inspection),
            ], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function update(UpdateQcInspectionRequest $request, $id)
    {
        try {
            $qcInspection = QcInspection::find($id);
            if (!$qcInspection) {
                return response()->json(['message' => 'Not found'], 404);
            }

            $data = $request->validated();

            if ($request->hasFile('photos')) {
                if (!empty($qcInspection->photos)) {
                    foreach ($qcInspection->photos as $oldPhoto) {
                        $this->deleteOne(config('imagepath.qc'), $oldPhoto);
                    }
                }

                $photoNames = [];
                foreach ($request->file('photos') as $file) {
                    $filename = $this->uploadOne($file, 600, 600, config('imagepath.qc'));
                    $photoNames[] = $filename;
                }
                $data['photos'] = $photoNames;
            }
            if ($request->hasFile('documents')) {
                $docNames = [];
                foreach ($request->file('documents') as $file) {
                    // Store documents on the same public disk root as photos so
                    // one storage:link serves both; surface a real storage error
                    // instead of persisting an empty path.
                    $path = \App\Support\StorageGuard::store($file, trim(config('imagepath.qc_docs'), '/'));
                    $docNames[] = basename($path);
                }
                $data['documents'] = $docNames;
            }

            $data['updatedBy'] = auth()->id();
            $qcInspection->update($data);

            return response()->json([
                'message' => 'Inspection updated successfully',
                'data' => $this->compactInspection($qcInspection->fresh())
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }
  public function createForPo(PurchaseOrder $purchaseOrder)
{
    try {
        $inspections = $this->qcService->createInspectionsForPo($purchaseOrder);
        return response()->json([
            'message' => 'Inspections generated for PO',
            'data' => QcInspectionResource::collection($inspections), // <-- Removed ->load()
        ]);
    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}

    /**
     * Sector-first multi-line create endpoint.
     *
     * Accepts an array of `lines[]` keyed by poItemId, each carrying its own
     * passed/failed counters, parameter details and an optional shared
     * challanNo / remarks at the top level. Everything is wrapped in a single
     * transaction by QcService::bulkCreateFromPo — partial failure is
     * impossible by design.
     */
    public function bulkCreateFromPo(BulkCreateQcInspectionRequest $request, PurchaseOrder $purchaseOrder): JsonResponse
    {
        $inspections = $this->qcService->bulkCreateFromPo($purchaseOrder, $this->withLineSerialFields($request));

        $hydrated = $inspections->map(fn ($inspection) => $inspection
            ->load(self::DETAIL_RELATIONS)
            ->loadCount(['details', 'warningLogs'])
            ->loadCount([
                'warningLogs as open_warning_logs_count' => fn ($q) => $q->whereIn('resolutionStatus', ['open', 'escalated', 'rejected']),
            ]));

        // Every line's submitted => versioned-variant mappings (SN-1 -> SN-1_v2),
        // merged across all lines by QcService::bulkCreateFromPo(). They ride as
        // a top-level sibling of data so data stays a plain array (the frontend
        // maps over it directly) — see recordResults() for why the resource
        // isn't nested raw.
        return response()->json([
            'message' => 'Bulk inspection chunk recorded',
            'data'    => QcInspectionResource::collection($hydrated)->resolve(),
            'resolutions' => $this->qcService->lastSerialResolutions(),
        ]);
    }

    /**
     * Preview auto-generated lot/batch/expiry values for the create form.
     * Does not persist numbers — assignment happens on submit via recordResults.
     */
    public function trackingPreview(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'poId'        => ['required', 'integer', 'exists:purchase_orders,id'],
            'challanNo'   => ['nullable', 'string', 'max:100'],
            'sectorId'    => ['nullable', 'integer'],
            'poItemIds'   => ['required', 'array', 'min:1'],
            'poItemIds.*' => ['integer', 'exists:purchase_order_items,id'],
        ]);

        $po = PurchaseOrder::query()->findOrFail((int) $validated['poId']);
        $preview = $this->qcService->buildTrackingPreview(
            $po,
            $validated['challanNo'] ?? null,
            array_map('intval', $validated['poItemIds']),
            isset($validated['sectorId']) ? (int) $validated['sectorId'] : null,
        );

        return response()->json(['data' => $preview]);
    }

    public function show(QcInspection $qcInspection)
    {
        return response()->json(['data' => $this->detailInspection($qcInspection)]);
    }


  
    public function start(QcInspection $qcInspection)
    {
        $updated = $this->qcService->startInspection($qcInspection, auth()->id());
        return response()->json(['message' => 'Inspection started', 'data' => $this->compactInspection($updated)]);
    }

    public function recordResults(RecordQcResultsRequest $request, QcInspection $qcInspection)
    {
        try {
            $updated = $this->qcService->recordResults(
                $qcInspection,
                array_merge($request->validated(), $this->serialFieldsFrom($request, ''))
            );

            // Serial-tracked products may have had already-registered serials replaced
            // by versioned variants (SN-1 -> SN-1_v2). Report the mappings flat inside
            // data so the frontend can show what was actually assigned. The resource is
            // resolved() (not embedded raw) because JsonResource::additional() is only
            // honoured when the resource IS the response object, not when it is nested
            // inside response()->json([...]).
            return response()->json([
                'message' => 'Results recorded',
                'data' => array_merge(
                    $this->detailInspection($updated)->resolve(),
                    ['resolutions' => $this->qcService->lastSerialResolutions()]
                ),
            ]);
        } catch (ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function updateChunk(
        UpdateQcChunkLogRequest $request,
        QcInspection $qcInspection,
        QcChunkLog $chunk
    ): JsonResponse {
        if ((int) $chunk->inspectionId !== (int) $qcInspection->id) {
            return response()->json(['message' => 'Chunk not found for this inspection.'], 404);
        }

        $updatedChunk = $this->qcService->correctChunkLog(
            $qcInspection,
            $chunk,
            $request->validated()
        );

        return response()->json([
            'message' => 'Chunk corrected successfully',
            'data' => new QcChunkLogResource($updatedChunk),
        ]);
    }

    public function complete(CompleteQcRequest $request, QcInspection $qcInspection)
    {
        $updated = $this->qcService->completeInspection(
            $qcInspection,
            $request->result,
            auth()->id(),
            (bool) $request->boolean('overrideWarnings'),
            $request->input('resolutionNote')
        );
        return response()->json(['message' => 'Inspection completed', 'data' => $this->compactInspection($updated)]);
    }

    public function receive(QcInspection $qcInspection)
{
    $updated = $this->qcService->receive(
        $qcInspection,
        auth()->id()
    );

    return response()->json([
        'message' => 'Inspection received',
        'data' => $this->compactInspection($updated),
    ]);
}

    public function waive(WaiveQcRequest $request, QcInspection $qcInspection)
    {
        $updated = $this->qcService->waiveInspection($qcInspection, $request->reason, auth()->id());
        return response()->json(['message' => 'Inspection waived', 'data' => $this->compactInspection($updated)]);
    }

    public function cancel(QcInspection $qcInspection)
    {
        $updated = $this->qcService->cancelInspection($qcInspection);
        return response()->json(['message' => 'Inspection cancelled', 'data' => $this->compactInspection($updated)]);
    }

    public function handleFailedItems(HandleFailedItemsRequest $request, QcInspection $qcInspection)
    {
        $this->qcService->handleFailedItems($qcInspection, $request->disposition);
        return response()->json(['message' => 'Disposition processed for failed items']);
    }

    /**
     * Return active POs that are still eligible for QC inspection.
     *
     * A PO item is eligible for a new/multi QC chunk as long as its
     * committed QC qty (passed+failed summed across completed/received
     * inspections) has not reached its cap:
     *   - sector view: the item's scheduledQty for that sector
     *     (po_delivery_schedules), falling back to the full ordered
     *     `quantity` when no schedule row exists for the sector
     *   - global view (no sectorId): the full ordered `quantity`
     *
     * Over-delivery is allowed up to that cap — a line stays selectable
     * while its committed qty is below the cap, even past `quantity` for
     * per-sector caps larger than the schedule. Once EVERY item on the PO
     * has hit its cap, the PO is dropped from this list entirely (unless it
     * still has an open/in-progress inspection, in which case it's kept
     * visible so that work can be continued). POs with any
     * `status='in_progress'` inspection are tagged `qcStatus='in_progress'`;
     * everything else is `qcStatus='not_started'`.
     */
    // public function eligiblePos(Request $request)
    // {
    //     $activeStatuses = ['approved', 'sent', 'acknowledged', 'in_progress', 'partially_received'];

    //     $perItem = DB::table('purchase_order_items as poi')
    //         ->leftJoin('qc_inspections as qi', function ($join) {
    //             $join->on('qi.poItemId', '=', 'poi.id')
    //                 ->where('qi.status', '=', 'completed')
    //                 ->whereNull('qi.deleted_at');
    //         })
    //         ->selectRaw('poi."poId" as po_id, poi.id as po_item_id, poi.quantity as ordered_qty, COALESCE(SUM(qi."passedQty" + qi."failedQty"), 0) as completed_qty_sum')
    //         ->groupBy('poi.poId', 'poi.id', 'poi.quantity');

    //     $perItemRows = $perItem->get();

    //     $itemsByPo = $perItemRows->groupBy('po_id');

    //     $fullyCompletedPoIds = [];
    //     foreach ($itemsByPo as $poId => $items) {
    //         $allMaxed = $items->every(function ($row) {
    //             $ordered = (float) $row->ordered_qty;
    //             $completed = (float) $row->completed_qty_sum;
    //             return $ordered > 0 && $completed >= $ordered - 0.0001;
    //         });
    //         if ($allMaxed) {
    //             $fullyCompletedPoIds[] = (int) $poId;
    //         }
    //     }

    //     // Even fully-maxed POs are excluded only if every inspection is completed.
    //     if (!empty($fullyCompletedPoIds)) {
    //         $stillOpen = QcInspection::query()
    //             ->whereIn('poId', $fullyCompletedPoIds)
    //             ->where('status', '!=', 'completed')
    //             ->pluck('poId')
    //             ->unique()
    //             ->all();
    //         $fullyCompletedPoIds = array_values(array_diff($fullyCompletedPoIds, $stillOpen));
    //     }

    //     $pos = PurchaseOrder::query()
    //         ->whereIn('status', $activeStatuses)
    //         ->whereNotIn('id', $fullyCompletedPoIds ?: [0])
    //         ->with([
    //             'vendor:id,display_name,legal_name,vendor_code',
    //             'sector:id,name',
    //             'company:id,nameEn',
    //         ])
    //         ->latest('id')
    //         ->limit((int) $request->input('per_page', 200))
    //         ->get();

    //     $inProgressPoIds = QcInspection::query()
    //         ->whereIn('poId', $pos->pluck('id'))
    //         ->where('status', 'in_progress')
    //         ->pluck('poId')
    //         ->unique()
    //         ->all();

    //     $payload = $pos->map(function ($po) use ($inProgressPoIds) {
    //         return [
    //             'id'         => $po->id,
    //             'poNo'       => $po->poNo,
    //             'code'       => $po->poNo,
    //             'status'     => $po->status,
    //             'vendorId'   => $po->vendorId,
    //             'sectorId'   => $po->sectorId,
    //             'companyId'  => $po->companyId,
    //             'poDate'     => optional($po->poDate)->toDateString(),
    //             'expectedDeliveryDate' => optional($po->expectedDeliveryDate)->toDateString(),
    //             'vendorName' => $po->vendor?->display_name ?? $po->vendor?->legal_name ?? $po->vendor?->vendor_code,
    //             'vendor'     => $po->vendor ? [
    //                 'id'           => $po->vendor->id,
    //                 'display_name' => $po->vendor->display_name,
    //                 'legal_name'   => $po->vendor->legal_name,
    //                 'vendor_code'  => $po->vendor->vendor_code,
    //             ] : null,
    //             'sector'     => $po->sector ? ['id' => $po->sector->id, 'name' => $po->sector->name] : null,
    //             'company'    => $po->company ? ['id' => $po->company->id, 'name' => $po->company->nameEn] : null,
    //             'qcStatus'   => in_array($po->id, $inProgressPoIds, true) ? 'in_progress' : 'not_started',
    //         ];
    //     });

    //     return response()->json(['data' => $payload->values()]);
    // }

public function eligiblePos(Request $request)
{
    $activeStatuses = ['approved', 'sent', 'acknowledged', 'in_progress', 'partially_received', 'fully_received'];

    $sectorId = $request->input('sectorId') ? (int) $request->input('sectorId') : null;

    // -----------------------------------------------------------------------
    // Determine which POs are fully completed FOR THE REQUESTED SECTOR.
    //
    // When a sectorId is provided:
    //   A PO item is "done for this sector" when the sum of inspectedQty on
    //   COMPLETED inspections scoped to that sector meets or exceeds the total
    //   scheduledQty for that sector in po_delivery_schedules.
    //
    // When no sectorId is provided (global view):
    //   A PO item is "done" when completed inspectedQty across ALL sectors
    //   meets the full ordered qty — the original behaviour.
    // -----------------------------------------------------------------------

    if ($sectorId !== null) {
        // Per-sector completion: compare sector-scoped inspectedQty against
        // the sector's scheduled qty from po_delivery_schedules.
        $perItemRows = DB::table('purchase_order_items as poi')
            // Scheduled qty for this sector
            ->leftJoin('po_delivery_schedules as pds', function ($join) use ($sectorId) {
                $join->on('pds.poItemId', '=', 'poi.id')
                    ->where('pds.sectorId', '=', $sectorId)
                    ->whereNull('pds.deleted_at');
            })
            // Completed OR received inspections scoped to this sector.
            // 'received' is a terminal post-complete status (GRN done) — it counts as done.
            ->leftJoin('qc_inspections as qi', function ($join) use ($sectorId) {
                $join->on('qi.poItemId', '=', 'poi.id')
                    ->where('qi.sectorId', '=', $sectorId)
                    ->whereIn('qi.status', ['completed', 'received'])
                    ->whereNull('qi.deleted_at');
            })
            ->selectRaw('
                poi."poId"          AS po_id,
                poi.id              AS po_item_id,
                poi.quantity        AS ordered_qty,
                COALESCE(SUM(DISTINCT pds."scheduledQty"), 0) AS sector_scheduled_qty,
                COALESCE(SUM(qi."inspectedQty"), 0)           AS completed_qty_sum
            ')
            ->groupBy('poi.poId', 'poi.id', 'poi.quantity')
            ->get();

        $itemsByPo = $perItemRows->groupBy('po_id');
        $fullyCompletedPoIds = [];

        foreach ($itemsByPo as $poId => $items) {
            // Only consider items that actually have a delivery schedule for
            // this sector; items with no schedule for the sector are ignored.
            $sectorItems = $items->filter(fn ($row) => (float) $row->sector_scheduled_qty > 0);

            if ($sectorItems->isEmpty()) {
                continue;
            }

            $allMaxed = $sectorItems->every(function ($row) {
                $target    = (float) $row->sector_scheduled_qty;
                $completed = (float) $row->completed_qty_sum;
                return $target > 0 && $completed >= $target - 0.0001;
            });

            if ($allMaxed) {
                $fullyCompletedPoIds[] = (int) $poId;
            }
        }

        // Remove POs that still have an open/in-progress sector inspection
        if (!empty($fullyCompletedPoIds)) {
            $stillOpen = QcInspection::query()
                ->whereIn('poId', $fullyCompletedPoIds)
                ->where('sectorId', $sectorId)
                ->whereNotIn('status', ['completed', 'received', 'cancelled'])
                ->pluck('poId')
                ->unique()
                ->all();

            $fullyCompletedPoIds = array_values(array_diff($fullyCompletedPoIds, $stillOpen));
        }

        // NOTE: $fullyCompletedPoIds is used ONLY to tag `qcStatus: 'completed'`
        // on the response below — it must NOT be used to exclude the PO from the
        // list. QC is allowed to receive/inspect more than the ordered/scheduled
        // qty (over-delivery), so a PO whose target qty is already met must stay
        // selectable for a new chunk. Hiding it here was blocking that flow.
    } else {
        // Global (no sector filter): full ordered qty vs completed
        // inspectedQty across all sectors. Must match the sector-scoped
        // branch above and count 'received' alongside 'completed' - once a
        // GRN posts stock for an inspection, its status flips from
        // 'completed' to the terminal 'received' state. Without this, a
        // PO whose QC is fully done AND fully received (e.g. status
        // 'fully_received') never gets summed correctly here, so
        // $allMaxed is never true and the PO wrongly stays eligible for
        // QC forever after receiving.
        $perItemRows = DB::table('purchase_order_items as poi')
            ->leftJoin('qc_inspections as qi', function ($join) {
                $join->on('qi.poItemId', '=', 'poi.id')
                    ->whereIn('qi.status', ['completed', 'received'])
                    ->whereNull('qi.deleted_at');
            })
            ->selectRaw('
                poi."poId" AS po_id,
                poi.id     AS po_item_id,
                poi.quantity AS ordered_qty,
                COALESCE(SUM(qi."inspectedQty"), 0) AS completed_qty_sum
            ')
            ->groupBy('poi.poId', 'poi.id', 'poi.quantity')
            ->get();

        $itemsByPo = $perItemRows->groupBy('po_id');
        $fullyCompletedPoIds = [];

        foreach ($itemsByPo as $poId => $items) {
            $allMaxed = $items->every(function ($row) {
                $ordered   = (float) $row->ordered_qty;
                $completed = (float) $row->completed_qty_sum;
                return $ordered > 0 && $completed >= $ordered - 0.0001;
            });

            if ($allMaxed) {
                $fullyCompletedPoIds[] = (int) $poId;
            }
        }

        if (!empty($fullyCompletedPoIds)) {
            $stillOpen = QcInspection::query()
                ->whereIn('poId', $fullyCompletedPoIds)
                ->whereNotIn('status', ['completed', 'received', 'cancelled'])
                ->pluck('poId')
                ->unique()
                ->all();

            $fullyCompletedPoIds = array_values(array_diff($fullyCompletedPoIds, $stillOpen));
        }
    }

    // $fullyCompletedPoIds now DOES exclude a PO from the list: once every
    // po_item on the PO has hit its qty cap (sector-scheduled qty, or full
    // ordered qty when no sector filter is applied), the PO should no
    // longer show up as a QC PO Reference option. It's still used below to
    // tag `qcStatus: 'completed'` for the (rare, in-progress-kept) case
    // where a fully-capped PO remains visible because it has open work.
    $pos = PurchaseOrder::query()
        ->whereIn('status', $activeStatuses)
        ->whereNotIn('id', $fullyCompletedPoIds ?: [0])
        // When a sector is specified, only include POs that have a delivery schedule for it
        ->when($sectorId, function ($q) use ($sectorId) {
            $q->whereHas('deliverySchedules', function ($dq) use ($sectorId) {
                $dq->where('sectorId', $sectorId);
            });
        })
        ->with([
            'vendor:id,display_name,legal_name,vendor_code',
            'sector:id,name',
            'company:id,nameEn',
            // Always load ALL delivery schedules — frontend uses them for per-sector filtering
            'deliverySchedules',
        ])
        ->latest('id')
        ->limit((int) $request->input('per_page', 200))
        ->get();

    // Tag in-progress: scoped to sector when provided
    $inProgressQuery = QcInspection::query()
        ->whereIn('poId', $pos->pluck('id'))
        ->where('status', 'in_progress');

    if ($sectorId !== null) {
        $inProgressQuery->where('sectorId', $sectorId);
    }

    $inProgressPoIds = $inProgressQuery->pluck('poId')->unique()->all();
    $completedQtyPoIds = $fullyCompletedPoIds ?? [];

    $payload = $pos->map(function ($po) use ($inProgressPoIds, $completedQtyPoIds) {
        return [
            'id'                   => $po->id,
            'poNo'                 => $po->poNo,
            'code'                 => $po->poNo,
            'status'               => $po->status,
            'vendorId'             => $po->vendorId,
            'sectorId'             => $po->sectorId,
            'companyId'            => $po->companyId,
            'poDate'               => optional($po->poDate)->toDateString(),
            'expectedDeliveryDate' => optional($po->expectedDeliveryDate)->toDateString(),
            'vendorName'           => $po->vendor?->display_name ?? $po->vendor?->legal_name ?? $po->vendor?->vendor_code,
            'vendor'               => $po->vendor ? [
                'id'           => $po->vendor->id,
                'display_name' => $po->vendor->display_name,
                'legal_name'   => $po->vendor->legal_name,
                'vendor_code'  => $po->vendor->vendor_code,
            ] : null,
            'sector'               => $po->sector ? ['id' => $po->sector->id, 'name' => $po->sector->name] : null,
            'company'              => $po->company ? ['id' => $po->company->id, 'name' => $po->company->nameEn] : null,
            // 'completed' here means every item hit its qty cap but the PO is
            // still showing because an inspection on it is still open (not yet
            // completed/received) — see the $stillOpen exclusion above. A fully
            // capped PO with no open work is excluded before this point.
            'qcStatus'             => in_array($po->id, $inProgressPoIds, true)
                ? 'in_progress'
                : (in_array($po->id, $completedQtyPoIds, true) ? 'completed' : 'not_started'),
            // All delivery schedules — frontend filters to the selected sector client-side
            'deliverySchedules'    => $po->deliverySchedules->map(fn ($s) => [
                'id'            => $s->id,
                'poId'          => $s->poId,
                'poItemId'      => $s->poItemId,
                'sectorId'      => $s->sectorId,
                'scheduledQty'  => (float) $s->scheduledQty,
                'scheduledDate' => $s->scheduledDate
                    ? \Carbon\Carbon::parse($s->scheduledDate)->toDateString()
                    : null,
                'remarks'       => $s->remarks,
            ])->values()->all(),
        ];
    });

    return response()->json(['data' => $payload->values()]);
}

    public function pendingInspections(Request $request)
    {
        $pending = QcInspection::query()
            ->select(self::INSPECTION_COLUMNS)
            ->with(self::COMPACT_RELATIONS)
            ->withCount(['details', 'warningLogs'])
            ->withCount([
                'warningLogs as open_warning_logs_count' => fn ($query) => $query->whereIn('resolutionStatus', ['open', 'escalated', 'rejected']),
            ])
            ->where('status', 'pending')
            ->latest()
            ->paginate($this->resolvePaginationLimit($request, 100, 500));

        return QcInspectionResource::collection($pending);
    }

    public function byPo(PurchaseOrder $purchaseOrder)
    {
        $inspections = QcInspection::query()
            ->select(self::INSPECTION_COLUMNS)
            ->with(self::COMPACT_RELATIONS)
            ->withCount(['details', 'warningLogs'])
            ->withCount([
                'warningLogs as open_warning_logs_count' => fn ($query) => $query->whereIn('resolutionStatus', ['open', 'escalated', 'rejected']),
            ])
            ->where('poId', $purchaseOrder->id)
            ->latest()
            ->get();

        return response()->json(['data' => QcInspectionResource::collection($inspections)]);
    }

    public function analytics(Request $request)
    {
        $data = $this->qcService->getQcAnalytics($request->all());
        return response()->json(['data' => $data]);
    }

    public function vendorPerformance(Vendor $vendor)
    {
        $data = $this->qcService->getVendorQcPerformance($vendor);
        return response()->json(['data' => $data]);
    }

    public function print(QcInspection $qcInspection)
    {
        // Implementation for PDF generation logic
        return response()->json(['message' => 'Print data generated', 'id' => $qcInspection->id]);
    }
    
public function recordSummaryPrint(Request $request): JsonResponse
{
    $validated = $request->validate([
        'inspectionIds'   => ['required', 'array', 'min:1'], // Match the Frontend key
        'inspectionIds.*' => ['integer', 'exists:qc_inspections,id'],
    ]);

    $printRecord = $this->documentPrintService->createForQcInspectionSummaryReport(
        $validated['inspectionIds'],
        auth()->id()
    );

    return response()->json([
        'message' => 'QC inspection summary report verification code generated successfully.',
        'data' => new DocumentPrintRecordResource($printRecord),
    ], 201);
}
}