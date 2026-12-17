<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentPrintRecordResource;
use App\Http\Resources\GoodsReceiveNoteResource;
use App\Http\Resources\GrnItemResource;
use App\Http\Resources\QcInspectionResource;
use App\Models\GoodsReceiveNote;
use App\Models\GrnItem;
use App\Models\PurchaseOrder;
use App\Models\QcInspection;
use App\Services\DocumentPrintService;
use App\Services\GrnService;
use App\Models\PoDeliverySchedule;
use App\Http\Requests\{
    StoreGrnRequest,
    UpdateGrnRequest,
    CreateGrnFromPoRequest,
    StoreGrnItemRequest,
    UpdateGrnItemRequest
};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class GoodsReceiveNoteController extends Controller
{
    public function __construct(
        private GrnService $grnService,
        private DocumentPrintService $documentPrintService
    ) {
    }

   private const GRN_COLUMNS = [
        'id', 'parentGrnId', 'qcChunkLogId', 'chunkSequence',
        'grnNo', 'poId', 'vendorId', 'companyId', 'sectorId', 'grnDate',
        'totalItems', 'totalReceivedQty', 'totalAcceptedQty',
        'totalRejectedQty', 'totalPendingQcQty', 'status', 'requiresQc', 'directPutaway',
        'note', 'receivedBy', 'verifiedBy', 'verifiedAt', 'adjustedBy', 'adjustedAt', 'stockPostedBy', 'stockPostedAt', 'createdBy', 'updatedBy', 'created_at', 'updated_at',
        'unloadBy', 'unloadById', 'unloadBill' // Added new columns here
    ];

    private const COMPACT_RELATIONS = [
        'purchaseOrder:id,poNo,poDate,status,grandTotal',
        'vendor:id,display_name,legal_name,vendor_code,phone,email',
        'company:id,nameEn,nameBn',
        'sector:id,name',
        'receivedByUser:id,name,username',
        'verifiedByUser:id,name,username',
        'creator:id,name,username',
        'updater:id,name,username',
    ];

    private const ITEM_RELATIONS = [
        'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
        'items.product.category:id,name',
        'items.unit:id,name',
        'items.poItem:id,unitPrice',
    ];

   public function index(Request $request)
    {
        $with = self::COMPACT_RELATIONS;
        if ($request->boolean('withItems')) {
            $with = array_merge($with, self::ITEM_RELATIONS);
        }

        if ($request->filled('parentGrnId')) {
            $with = array_merge($with, [
                'qcChunkLog',
                'qcChunkLog.inspection:id,inspectionNo,result',
                'supplierInvoices:id',
                'supplierInvoicesViaPivot:id',
            ]);
            if (!$request->boolean('withItems')) {
                $with = array_merge($with, ['items']);
            }
        } else {
            $with = array_merge($with, [
                'chunks.items',
                'chunks.items.product',
                'chunks.items.product.category',
                'chunks.items.poItem:id,unitPrice',
                'chunks.sector:id,name',
                'chunks.vendor:id,display_name,legal_name,vendor_code,phone,email',
                'chunks.company:id,nameEn,nameBn',
                'chunks.purchaseOrder:id,poNo,poDate,status,grandTotal',
                'chunks.receivedByUser:id,name,username',
                'chunks.verifiedByUser:id,name,username',
                'chunks.creator:id,name,username',
                'chunks.updater:id,name,username',
                // Needed so the supplier-invoice form's initial chunk data
                // (record.chunks, used before/instead of the separate
                // listChunks() fallback) actually carries challanQty/
                // challanNo — without it, every invoice line defaults to a
                // missing chunk-level challan value. Left unrestricted
                // (matching the parentGrnId branch's 'qcChunkLog' load above)
                // since consumers read several of its columns
                // (challanQty, challanNo, passedQtyDelta, parameterResults,
                // recordedAt).
                'chunks.qcChunkLog',
                'chunks.qcChunkLog.inspection:id,inspectionNo,result',
                // See GoodsReceiveNote::getIsInvoicedAttribute — both
                // linkage paths must load for the flag to be accurate.
                'chunks.supplierInvoices:id',
                'chunks.supplierInvoicesViaPivot:id',
            ]);
        }

        $query = GoodsReceiveNote::query()
            ->select(self::GRN_COLUMNS)
            ->selectSub(
                QcInspection::query()
                    ->select('inspectionNo')
                    ->where(function ($builder) {
                        $builder->whereColumn('grnId', 'goods_receive_notes.id')
                            ->orWhereColumn('poId', 'goods_receive_notes.poId');
                    })
                    ->orderByRaw('CASE WHEN "grnId" = goods_receive_notes.id THEN 0 ELSE 1 END')
                    ->latest('id')
                    ->limit(1),
                'qcReference'
            )
            ->with($with)
            ->withCount(['items', 'qcInspections', 'supplierInvoices']);

        if ($request->filled('parentGrnId')) {
            $query->where('parentGrnId', $request->input('parentGrnId'));
        } else {
            $query->whereNull('parentGrnId');
            $query->withCount('chunks as chunks_count');
        }

        if ($request->filled('sectorId')) {
            $sectorId = (int) $request->input('sectorId');
            $query->where(function ($mainQuery) use ($sectorId) {
                $mainQuery->where('sectorId', $sectorId)
                    ->orWhereHas('chunks', function ($chunkQuery) use ($sectorId) {
                        $chunkQuery->where('sectorId', $sectorId);
                    });
            });
        }

        if ($request->filled('vendorId')) {
            $vendorId = (int) $request->input('vendorId');
            $query->where(function ($mainQuery) use ($vendorId) {
                $mainQuery->where('vendorId', $vendorId)
                    ->orWhereHas('chunks', function ($chunkQuery) use ($vendorId) {
                        $chunkQuery->where('vendorId', $vendorId);
                    });
            });
        }

        if ($request->filled('productId')) {
            $productId = $request->input('productId');
            $query->where(function ($mainQuery) use ($productId) {
                $mainQuery->whereHas('items', function ($q) use ($productId) {
                    $q->where('productId', $productId);
                })->orWhereHas('chunks.items', function ($q) use ($productId) {
                    $q->where('productId', $productId);
                });
            });
        } elseif ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId')) {
            $categoryId = $request->input('categoryId');
            $subCategoryId = $request->input('subCategoryId');
            $childCategoryId = $request->input('childCategoryId');
            $constrainProduct = function ($productQuery) use ($categoryId, $subCategoryId, $childCategoryId) {
                if ($categoryId) {
                    $productQuery->where('categoryId', $categoryId);
                }
                if ($subCategoryId) {
                    $productQuery->where('subCategoryId', $subCategoryId);
                }
                if ($childCategoryId) {
                    $productQuery->where('childCategoryId', $childCategoryId);
                }
            };

            $query->where(function ($mainQuery) use ($constrainProduct) {
                $mainQuery->whereHas('items.product', $constrainProduct)
                    ->orWhereHas('chunks.items.product', $constrainProduct);
            });
        }

        if ($request->filled('batchNo')) {
            $batchNo = $request->input('batchNo');
            $query->where(function ($mainQuery) use ($batchNo) {
                $mainQuery->whereHas('items', function ($q) use ($batchNo) {
                    $q->where('batchNo', $batchNo);
                })->orWhereHas('chunks.items', function ($q) use ($batchNo) {
                    $q->where('batchNo', $batchNo);
                });
            });
        }

        if ($request->filled('lotNo')) {
            $lotNo = $request->input('lotNo');
            $query->where(function ($mainQuery) use ($lotNo) {
                $mainQuery->whereHas('items', function ($q) use ($lotNo) {
                    $q->where('lotNo', $lotNo);
                })->orWhereHas('chunks.items', function ($q) use ($lotNo) {
                    $q->where('lotNo', $lotNo);
                });
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($builder) use ($search) {
                $builder->where('grnNo', 'LIKE', "%{$search}%")
                    ->orWhereHas('purchaseOrder', fn ($poQuery) => $poQuery->where('poNo', 'LIKE', "%{$search}%"))
                    ->orWhereHas('vendor', function ($vendorQuery) use ($search) {
                        $vendorQuery->where('display_name', 'LIKE', "%{$search}%")
                            ->orWhere('legal_name', 'LIKE', "%{$search}%")
                            ->orWhere('vendor_code', 'LIKE', "%{$search}%");
                    });
            });
        }

        $this->applyDateRangeFilter($request, $query, 'grnDate');

        if ($request->boolean('uninvoiced_only')) {
            $currentInvoiceId = $request->input('currentInvoiceId');
            $query->notInvoiced($currentInvoiceId ? (int) $currentInvoiceId : null);
        }

        $perPage = $this->resolvePaginationLimit($request, 100, 1000);

        return GoodsReceiveNoteResource::collection($query->latest()->paginate($perPage));
    }

    public function unprocessedSummary(Request $request)
    {
        $request->validate([
            'vendorId' => ['required', 'integer', 'exists:vendors,id'],
            'currentInvoiceId' => ['nullable', 'integer', 'exists:supplier_invoices,id'],
        ]);

        $vendorId = (int) $request->input('vendorId');
        $currentInvoiceId = $request->filled('currentInvoiceId') ? (int) $request->input('currentInvoiceId') : null;

        $baseQuery = GoodsReceiveNote::query()
            ->whereNull('parentGrnId')
            ->where('vendorId', $vendorId)
            ->where('status', 'completed')
            ->whereNotNull('adjustedAt')
            ->whereNotNull('stockPostedAt');

        $eligibleQuery = (clone $baseQuery)->notInvoiced($currentInvoiceId);

        $eligibleIds = $eligibleQuery->pluck('id');

        if ($eligibleIds->isEmpty()) {
            return response()->json([
                'count' => 0,
                'total' => 0,
                'grns' => [],
            ]);
        }

        $placeholders = implode(',', array_fill(0, $eligibleIds->count(), '?'));
        $bindings = array_merge($eligibleIds->toArray(), $eligibleIds->toArray());

        $aggregate = DB::selectOne(<<<SQL
WITH line_values AS (
    SELECT grn.id,
           item."acceptedQty" * COALESCE(po."unitPrice", item."unitPrice", 0) AS line_value
    FROM "goods_receive_notes" grn
    JOIN "grn_items" item ON item."grnId" = grn.id
    LEFT JOIN "purchase_order_items" po ON po.id = item."poItemId"
    WHERE grn.id IN ({$placeholders})
      AND grn."parentGrnId" IS NULL
    UNION ALL
    SELECT grn.id,
           item."acceptedQty" * COALESCE(po."unitPrice", item."unitPrice", 0) AS line_value
    FROM "goods_receive_notes" grn
    JOIN "goods_receive_notes" child ON child."parentGrnId" = grn.id
    JOIN "grn_items" item ON item."grnId" = child.id
    LEFT JOIN "purchase_order_items" po ON po.id = item."poItemId"
    WHERE grn.id IN ({$placeholders})
      AND grn."parentGrnId" IS NULL
)
SELECT COUNT(DISTINCT id) AS grn_count,
       SUM(line_value) AS total_amount
FROM line_values
SQL, $bindings);

        $topGrns = (clone $baseQuery)
            ->whereIn('id', $eligibleIds)
            ->with([
                'items.poItem' => function ($q) {
                    $q->select('id', 'unitPrice');
                },
                'chunks.items.poItem' => function ($q) {
                    $q->select('id', 'unitPrice');
                },
            ])
            ->orderByDesc('grnDate')
            ->limit(5)
            ->get();

        $grnSummaries = $topGrns->map(function (GoodsReceiveNote $grn) {
            $parentItems = $grn->items ?? collect();
            $chunkItems = ($grn->chunks ?? collect())->flatMap(
                fn ($chunk) => $chunk->items ?? collect(),
            );
            $allItems = $parentItems->merge($chunkItems);

            $grnTotal = 0;

            foreach ($allItems as $item) {
                $qty = (float) $item->acceptedQty;
                $poPrice = (float) ($item->poItem?->unitPrice ?? 0);
                $price = $poPrice > 0 ? $poPrice : (float) $item->unitPrice;
                $grnTotal += $qty * $price;
            }

            return [
                'id' => $grn->id,
                'grnNo' => $grn->grnNo,
                'grnDate' => $grn->grnDate ? $grn->grnDate->toDateString() : null,
                'total' => round($grnTotal, 2),
                'itemCount' => $allItems->count(),
            ];
        });

        return response()->json([
            'count' => $eligibleIds->count(),
            'total' => (float) ($aggregate->total_amount ?? 0),
            'grns' => $grnSummaries,
        ]);
    }

    public function store(StoreGrnRequest $request)
    {
        return response()->json([
            'message' => 'Manual GRN creation is disabled in QC-first runtime. Create GRN from QC outcome instead.',
            'nextAction' => 'POST /api/v2/grn/from-qc/{po}',
        ], 410);
    }

    public function createFromPo(CreateGrnFromPoRequest $request)
    {
        return response()->json([
            'message' => 'PO-direct GRN creation is disabled in QC-first runtime. Create GRN from QC outcome instead.',
            'nextAction' => 'POST /api/v2/grn/from-qc/{po}',
        ], 410);
    }

    public function createFromQcOutcome(Request $request, PurchaseOrder $po)
{
    $validated = $request->validate([
        'sectorId'          => ['nullable', 'integer', 'exists:sectors,id'],
        'items'             => ['nullable', 'array'],
        'items.*.poItemId'  => ['required_with:items', 'integer', 'exists:purchase_order_items,id'],
        'items.*.acceptedQty' => ['required_with:items', 'numeric', 'min:0'],
        'items.*.expiryDate'  => ['nullable', 'date'],

        // Unload & scale metadata
        'unloadBy'       => ['nullable', 'string', 'in:employee,labour,vendor,dealer'],
        'unloadById'     => ['nullable', 'integer'],
        'unloadBill'     => ['nullable', 'numeric', 'min:0'],
        'weightScaleId'  => ['nullable', 'integer'],
    ]);

    $grn = $this->grnService->createFromQcOutcome(
        $po,
        auth()->id(),
        $validated['sectorId'] ?? null,
        $validated['items'] ?? [],
        $request->only(['unloadBy', 'unloadById', 'unloadBill'])
    );

    // NOTE: unloadBy/unloadById/unloadBill are no longer written to the
    // parent here. Each chunk created inside createFromQcOutcome() stores
    // its own unload event, and the parent's unloadBill is the summed
    // total across all chunks (recomputed in recomputeFromChunks()).
    // Writing $validated['unloadBill'] straight onto $grn here would
    // clobber that total with just this one request's raw value.
    if (!empty($validated['weightScaleId'])) {
        $grn->update(['weightScaleId' => $validated['weightScaleId']]);
    }

    return (new GoodsReceiveNoteResource(
        $grn->load(array_merge(self::COMPACT_RELATIONS, self::ITEM_RELATIONS))
            ->loadCount(['items', 'qcInspections', 'supplierInvoices'])
    ))
        ->response()
        ->setStatusCode(201);
}

    // public function getDeliveryContextBySector(PurchaseOrder $po, $sectorId)
    // {
    //     $schedule = PoDeliverySchedule::where('poId', $po->id)
    //         ->where('sectorId', $sectorId)
    //         ->latest('id')
    //         ->first();

    //     $inspections = QcInspection::with([
    //             'details.parameter:id,parameterCode,parameterName,unit',
    //             'product:id,productId,productName',
    //             'sector:id,name',
    //         ])
    //         ->where('poId', $po->id)
    //         ->where('sectorId', $sectorId)
    //         ->where('status', 'completed')
    //         ->orderByDesc('id')
    //         ->get();

    //     $passedCount = $inspections->whereIn('result', ['passed', 'waived', 'PASSED', 'WAIVED'])->count();
    //     $failedCount = $inspections->whereIn('result', ['failed', 'FAILED'])->count();

    //     return response()->json([
    //         'schedule' => $schedule ? [
    //             'deliveryNoteNo' => $schedule->deliveryNoteNo,
    //             'vehicleNo' => $schedule->vehicleNo,
    //             'driverName' => $schedule->driverName,
    //             'driverPhone' => $schedule->driverPhone,
    //             'status' => $schedule->status,
    //         ] : null,
    //         'qcSummary' => [
    //             'passedCount' => $passedCount,
    //             'failedCount' => $failedCount,
    //             'total' => $inspections->count(),
    //             'inspections' => $inspections->map(fn ($i) => [
    //                 'id'           => $i->id,
    //                 'code'         => $i->code ?? null,
    //                 'inspectionNo' => $i->inspectionNo,
    //                 'result'       => $i->result,
    //                 'status'       => $i->status,
    //                 'productId'    => $i->productId,
    //                 'productCode'  => $i->product?->productId,
    //                 'productName'  => $i->product?->productName,
    //                 'receivedQty'  => $i->receivedQty,
    //                 'sampleQty'    => $i->sampleQty,
    //                 'passedQty'    => $i->passedQty,
    //                 'failedQty'    => $i->failedQty,
    //                 'inspectedAt'  => $i->inspectedAt,
    //                 'poItemId'     => $i->poItemId,
    //                 'expiryDate'   => $i->expiryDate?->format('Y-m-d'),
    //                 'warrantyDays' => $i->warrantyDays,
    //                 'parameters'   => \App\Http\Resources\QcInspectionDetailResource::collection($i->details)->resolve(),
    //             ])->values(),
    //         ]
    //     ]);
    // }

 public function getDeliveryContextBySector(PurchaseOrder $po, $sectorId)
    {
        $schedule = PoDeliverySchedule::where('poId', $po->id)
            ->where('sectorId', $sectorId)
            ->latest('id')
            ->first();

        $inspections = QcInspection::with([
                'details.parameter:id,parameterCode,parameterName,unit',
                'product:id,productId,productName',
                'sector:id,name',
            ])
            ->where('poId', $po->id)
            ->where('sectorId', $sectorId)
            ->where('status', 'completed')
            ->orderByDesc('id')
            ->get();

        $passedCount = $inspections->whereIn('result', ['passed', 'waived','partial' ,'PASSED', 'WAIVED','PARTIAL'])->count();
        $failedCount = $inspections->whereIn('result', ['failed', 'FAILED'])->count();

        // Cumulative rejected qty per PO line, read directly off grn_items —
        // not off QcInspection.failedQty. This is the only source that also
        // reflects manual accepted-qty shrinkage from applyAcceptedQtyOverrides(),
        // which writes its delta into grn_items.rejectedQty and never touches
        // the inspection row. Without this, a manual adjustment made in one GRN
        // silently vanishes the next time a later/remaining QC chunk for the
        // same PO line is received.
        $rejectedByPoItem = \App\Models\GrnItem::query()
            ->join('goods_receive_notes', 'goods_receive_notes.id', '=', 'grn_items.grnId')
            ->where('goods_receive_notes.poId', $po->id)
            ->where('goods_receive_notes.sectorId', $sectorId)
            ->groupBy('grn_items.poItemId')
            ->selectRaw('grn_items."poItemId" as "poItemId", SUM(grn_items."rejectedQty") as "totalRejected"')
            ->pluck('totalRejected', 'poItemId');

        return response()->json([
            'schedule' => $schedule ? [
                'deliveryNoteNo' => $schedule->deliveryNoteNo,
                'vehicleNo' => $schedule->vehicleNo,
                'driverName' => $schedule->driverName,
                'driverPhone' => $schedule->driverPhone,
                'status' => $schedule->status,
            ] : null,
            'qcSummary' => [
                'passedCount' => $passedCount,
                'failedCount' => $failedCount,
                'total' => $inspections->count(),
                'inspections' => $inspections->map(fn ($i) => [
                    'id'           => $i->id,
                    'code'         => $i->code ?? null,
                    'inspectionNo' => $i->inspectionNo,
                    'result'       => $i->result,
                    'status'       => $i->status,
                    'productId'    => $i->productId,
                    'productCode'  => $i->product?->productId,
                    'productName'  => $i->product?->productName,
                    'receivedQty'  => $i->receivedQty,
                    'sampleQty'    => $i->sampleQty,
                    'passedQty'    => $i->passedQty,
                    'failedQty'    => $i->failedQty,
                    'inspectedAt'  => $i->inspectedAt,
                    'poItemId'     => $i->poItemId,
                    'expiryDate'   => $i->expiryDate?->format('Y-m-d'),
                    'warrantyDays' => $i->warrantyDays,
                    'parameters'   => \App\Http\Resources\QcInspectionDetailResource::collection($i->details)->resolve(),
                ])->values(),
            ],
            'rejectedByPoItem' => $rejectedByPoItem,
        ]);
    }

    public function show(GoodsReceiveNote $grn)
    {
        return new GoodsReceiveNoteResource(
            $grn->load(array_merge(self::COMPACT_RELATIONS, self::ITEM_RELATIONS, [
                    'qcChunkLog.recordedByUser:id,name,username',
                    'qcChunkLog.inspection:id,inspectionNo,result',
                    'chunks.items.product:id,productId,productName,unitId',
                    'chunks.items.poItem:id,unitPrice',
                    'chunks.qcChunkLog.recordedByUser:id,name,username',
                    'chunks.qcChunkLog.inspection:id,inspectionNo,result',
                    // Needed for isInvoiced/invoicedInvoiceId on each chunk
                    // (see GoodsReceiveNote::getIsInvoicedAttribute) — a
                    // chunk merged into an invoice is linked via the pivot,
                    // not the direct grnId relation, so both must load.
                    'supplierInvoices:id',
                    'supplierInvoicesViaPivot:id',
                    'chunks.supplierInvoices:id',
                    'chunks.supplierInvoicesViaPivot:id',
                ]))
                ->loadCount(['items', 'qcInspections', 'supplierInvoices'])
        );
    }

    public function update(UpdateGrnRequest $request, GoodsReceiveNote $grn)
    {
        $grn = $this->grnService->update($grn, $request->validated());
        return new GoodsReceiveNoteResource(
            $grn->load(self::COMPACT_RELATIONS)->loadCount(['items', 'qcInspections', 'supplierInvoices'])
        );
    }

    public function destroy($id)
    {
        $grn = GoodsReceiveNote::find($id);
        if (!$grn) {
            return response()->json(['message' => 'Goods Receive Note not found'], 404);
        }

        $grn->delete();
        return response()->json([
            'message' => 'Goods Receive Note deleted successfully',
        ], 200);
    }

    /* ================= ITEMS ================= */

    public function addItem(StoreGrnItemRequest $request, GoodsReceiveNote $grn)
    {
        $item = $this->grnService->addItem($grn, $request->validated());
        return (new GrnItemResource($item->load('product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId')))
            ->response()
            ->setStatusCode(201);
    }

    public function updateItem(UpdateGrnItemRequest $request, GoodsReceiveNote $grn, GrnItem $item)
    {
        $item = $this->grnService->updateItem($grn, $item, $request->validated());
        return new GrnItemResource($item->load('product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId'));
    }

    public function removeItem(GoodsReceiveNote $grn, GrnItem $item)
    {
        $this->grnService->removeItem($grn, $item);
        return response()->noContent();
    }

    /* ================= ACTIONS ================= */

    public function receive(GoodsReceiveNote $grn)
    {
        return response()->json([
            'message' => 'Legacy receive transition is disabled. Use QC completion + adjust-from-qc flow.',
            'nextAction' => "POST /api/v2/grn/{$grn->id}/adjust-from-qc",
        ], 410);
    }

    public function verify(GoodsReceiveNote $grn)
    {
        return response()->json([
            'message' => 'Legacy verify transition is disabled. Use QC completion + adjust-from-qc flow.',
            'nextAction' => "POST /api/v2/grn/{$grn->id}/adjust-from-qc",
        ], 410);
    }

    public function complete(GoodsReceiveNote $grn)
    {
        $grn->loadMissing('chunks');

        // Every GRN in this runtime is born through the QC-chunk flow
        // (see createFromQcOutcome), so the record the user is looking at
        // is always the parent — completing it means finishing whatever
        // chunks under it are still draft. completeParent() only touches
        // those; anything already completed/posted is left alone.
        $result = $grn->chunks->isNotEmpty()
            ? $this->grnService->completeParent($grn, auth()->id())
            : $this->grnService->complete($grn, auth()->id());

        return new GoodsReceiveNoteResource(
            $result->load(array_merge(self::COMPACT_RELATIONS, self::ITEM_RELATIONS, [
                    'chunks.items.product:id,productId,productName,unitId',
                ]))
                ->loadCount(['items', 'qcInspections', 'supplierInvoices'])
        );
    }

    public function adjustFromQc(Request $request, GoodsReceiveNote $grn)
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.grnItemId' => ['required', 'integer', 'exists:grn_items,id'],
            'items.*.acceptedQty' => ['required', 'numeric', 'min:0'],
            'items.*.rejectedQty' => ['nullable', 'numeric', 'min:0'],
            'items.*.rejectionReason' => ['nullable', 'string', 'max:255'],
            'items.*.remarks' => ['nullable', 'string'],
        ]);

        $grn = $this->grnService->adjustFromQc($grn, $validated, auth()->id());

        return new GoodsReceiveNoteResource(
            $grn->load(array_merge(self::COMPACT_RELATIONS, self::ITEM_RELATIONS))
                ->loadCount(['items', 'qcInspections', 'supplierInvoices'])
        );
    }

    public function sendSms(GoodsReceiveNote $grn)
    {
        $result = $this->grnService->sendCompletionSmsToVendor($grn);

        return response()->json([
            'message' => 'SMS sent to vendor',
            'data' => [
                'number' => $result['number'],
                'text' => $result['message'],
                'demo' => $result['demo'],
                'gateway' => $result['gateway'],
            ],
        ]);
    }

    public function cancel(GoodsReceiveNote $grn)
    {
        $grn->update(['status' => 'cancelled']);
        return new GoodsReceiveNoteResource($grn->load(self::COMPACT_RELATIONS)->loadCount(['items']));
    }

    /* ================= RELATED ================= */

    public function getQcInspections(Request $request, GoodsReceiveNote $grn)
    {
        $perPage = $this->resolvePaginationLimit($request, 50, 100);

        $inspections = $grn->qcInspections()
            ->select([
                'id', 'inspectionNo', 'grnId', 'grnItemId', 'productId', 'qcDepartmentId',
                'receivedQty', 'sampleQty', 'passedQty', 'failedQty', 'pendingQty', 'uomId',
                'overallScore', 'result', 'status', 'created_at', 'updated_at',
            ])
            ->with([
                'product:id,productId,productName',
                'qcDepartment:id,code,name,color,icon',
            ])
            ->latest()
            ->paginate($perPage);

        return QcInspectionResource::collection($inspections);
    }

    /* ================= REPORTS ================= */

    public function pendingReceiving(Request $request)
    {
        $perPage = (int) $request->input('per_page', 50);
        $perPage = max(10, min($perPage, 250));

        $grns = GoodsReceiveNote::where('status', '!=', 'completed')
            ->latest()
            ->paginate($perPage);

        return response()->json([
            'data' => $grns->items(),
            'meta' => [
                'current_page' => $grns->currentPage(),
                'last_page'    => $grns->lastPage(),
                'per_page'     => $grns->perPage(),
                'total'        => $grns->total(),
            ],
        ]);
    }

    public function getAvailableGrnsBySector(Request $request)
    {
        $validated = $request->validate([
            'sectorId' => ['required', 'exists:sectors,id'],
        ]);

        $grns = GoodsReceiveNote::query()
            ->with([
                'purchaseOrder:id,poNo',
                'vendor:id,display_name',
                'items.product:id,productName',
            ])
            ->where('sectorId', $validated['sectorId'])
            ->whereIn('status', [
                'received',
                'completed',
            ])
            ->whereHas('items', function ($q) {
                $q->whereRaw('receivedQty > stockPostedQty');
            })
            ->latest()
            ->get();

        return response()->json([
            'data' => $grns,
        ]);
    }

    public function getSectorDeliveryInfo($sectorId)
    {
        $schedule = PoDeliverySchedule::where('sectorId', $sectorId)
            ->latest()
            ->first();

        if (!$schedule) {
            return response()->json(null);
        }

        return response()->json([
            'deliveryNoteNo' => $schedule->deliveryNoteNo,
            'vehicleNo' => $schedule->vehicleNo,
            'driverName' => $schedule->driverName,
            'driverPhone' => $schedule->driverPhone,
            'poId' => $schedule->poId,
        ]);
    }

    public function byPo(PurchaseOrder $po)
    {
        return $po->grns()->with('items')->get();
    }

    public function print(GoodsReceiveNote $grn)
    {
        $grn->load(array_merge(self::COMPACT_RELATIONS, self::ITEM_RELATIONS));
        return view('print.grn', compact('grn'));
    }

    public function recordPrint(GoodsReceiveNote $grn)
    {
        $printRecord = $this->documentPrintService->createForGrn($grn, auth()->id());
        return response()->json([
            'message' => 'GRN print verification code generated successfully.',
            'data' => new DocumentPrintRecordResource($printRecord),
        ], 201);
    }

    public function recordSummaryPrint(Request $request)
    {
        $validated = $request->validate([
            'grnIds' => ['required', 'array', 'min:1'],
            'grnIds.*' => ['integer', 'distinct', 'exists:goods_receive_notes,id'],
        ]);

        $printRecord = $this->documentPrintService->createForGrnSummaryReport(
            $validated['grnIds'],
            auth()->id()
        );

        return response()->json([
            'message' => 'GRN summary report verification code generated successfully.',
            'data' => new DocumentPrintRecordResource($printRecord),
        ], 201);
    }
}