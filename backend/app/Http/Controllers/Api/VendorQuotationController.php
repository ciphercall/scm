<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\QuotationComparisonDataResource;
use App\Http\Resources\VendorQuotationIndexResource;
use App\Http\Resources\VendorQuotationResource;
use App\Models\{PurchaseRequisition, QuotationComparison, Rfq, VendorQuotation};
use App\Services\QuotationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Http\Requests\{
    BatchApprovePhonePrRequest,
    DecidePhoneQuotationApprovalRequest,
    SavePhoneQuotationAwardLinesRequest,
    StorePhoneQuotationRequest,
    StoreQuotationRequest,
    SubmitPhoneQuotationRequest,
    UpdatePhoneQuotationRequest,
    UpdateQuotationRequest,
    EvaluateQuotationRequest,
    RejectQuotationRequest,
    CancelQuotationRequest,
    SelectQuotationRequest,
};

class VendorQuotationController extends Controller
{
    public function __construct(private QuotationService $service) {}

    /*
    CRUD
    */

    public function index(Request $request)
    {
        $query = $this->vendorQuotationIndexBaseQuery($request);
        $summary = $this->vendorQuotationIndexSummary($query);

        $table = (new VendorQuotation())->getTable();

        $quotations = (clone $query)
            ->orderByDesc("{$table}.created_at")
            ->orderByDesc("{$table}.id")
            ->paginate($this->resolvePaginationLimit($request, 100, 100));

        $purchaseRequisitions = $quotations->getCollection()
            ->pluck('purchaseRequisition')
            ->filter()
            ->unique('id')
            ->values();
        PurchaseRequisition::enrichProductRequestReferencesFor($purchaseRequisitions);

        return response()->json([
            'success' => true,
            'data' => VendorQuotationIndexResource::collection($quotations->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($quotations),
            'summary' => $summary,
        ]);
    }

    /**
     * Shared filtered query for quotations index (list + summary aggregates).
     */
    private function vendorQuotationIndexBaseQuery(Request $request): Builder
    {
        $with = [
            'vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type,approval_status,status,company_id',
            'rfq:id,rfqNo,prId,companyId,sectorId,title,status,dueDate,currency,createdBy,updatedBy,submittedBy,approvedBy',
            'rfq.company:id,nameEn,nameBn,image',
            'rfq.creator:id,name,username',
            'rfq.updater:id,name,username',
            'rfq.submitter:id,name,username',
            'rfq.approver:id,name,username',
            'company:id,nameEn,nameBn,image',
            'sector:id,name,salesPointName',
            'purchaseRequisition:id,prNo,status,sectorId,departmentId,projectId,requiredDate,created_at,productRequestReferences,createdBy,updatedBy,submittedBy,approvedBy',
            'purchaseRequisition.productRequests:id,requestNo',
            'purchaseRequisition.sector:id,name,salesPointName',
            'purchaseRequisition.department:id,name',
            'purchaseRequisition.project:id,projectName,projectCode',
            'purchaseRequisition.creator:id,name,username',
            'purchaseRequisition.updater:id,name,username',
            'purchaseRequisition.submitter:id,name,username',
            'purchaseRequisition.approver:id,name,username',
        ];

        $with[] = 'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId';
        $with[] = 'items.product.category:id,name';
        $with[] = 'items.prItem:id,prId,productId,quantity,uomId,pendingQty';

        $query = VendorQuotation::query()
            ->select([
                'id',
                'quotationNo',
                'vendorQuotationNo',
                'rfqId',
                'prId',
                'vendorId',
                'companyId',
                'sectorId',
                'quotationDate',
                'validUntil',
                'currency',
                'grandTotal',
                'status',
                'captureSource',
                'deliveryDays',
                'quotationGroupId',
                'created_at',
                'updated_at',
            ])
            ->with($with)
            ->withCount('items');

        // if ($request->filled('status')) {
        //     $statuses = array_filter(explode(',', (string) $request->input('status')));
        //     if (count($statuses) > 1) {
        //         $query->whereIn('status', $statuses);
        //     } else {
        //         $query->where('status', $request->input('status'));
        //     }
        // }


if ($request->filled('status')) {
    $statusInput = (string) $request->input('status');
    $statuses = array_filter(explode(',', $statusInput));
    
    if (count($statuses) > 1) {
        $query->whereIn('status', $statuses);
    } else {
        $query->where('status', $statusInput);
    }


    // Exclude quotations that have already been converted to a Purchase Order
//     $query->whereNotExists(function ($subQuery) {
//         $subQuery->selectRaw(1)
//             ->from('purchase_orders')
//             ->whereColumn('purchase_orders.quotationId', 'vendor_quotations.id')
//             ->whereNull('purchase_orders.deleted_at'); 
//     });
// }

 if ($request->boolean('exclude_ordered') || $statusInput === 'approved') {
        $query->whereNotExists(function ($subQuery) {
            $subQuery->selectRaw(1)
                ->from('purchase_orders')
                ->whereColumn('purchase_orders.quotationId', 'vendor_quotations.id')
                ->whereNull('purchase_orders.deleted_at'); 
        });
    }
}

// if ($request->boolean('exclude_ordered') || $request->input('has_po') === '0') {
//         $query->whereNull('poId')
//               ->whereDoesntHave('purchase_orders'); 
//     }

        if ($request->filled('vendorId')) {
            $query->where('vendorId', $request->input('vendorId'));
        }

        if ($request->filled('rfqId')) {
            $query->where('rfqId', $request->input('rfqId'));
        }
        if ($request->filled('prId')) {
            $query->where('prId', $request->input('prId'));
        }
        if ($request->filled('captureSource')) {
            $query->where('captureSource', $request->input('captureSource'));
        }

        if ($request->filled('search')) {
            $search = $request->input('search');

            $query->where(function ($innerQuery) use ($search) {
                $innerQuery->where('quotationNo', 'like', '%' . $search . '%')
                    ->orWhere('vendorQuotationNo', 'like', '%' . $search . '%')
                    ->orWhereHas('rfq', function ($rfqQuery) use ($search) {
                        $rfqQuery->where('rfqNo', 'like', '%' . $search . '%');
                    })
                    ->orWhereHas('purchaseRequisition', function ($prQuery) use ($search) {
                        $prQuery->where('prNo', 'like', '%' . $search . '%');
                    })
                    ->orWhereHas('vendor', function ($vendorQuery) use ($search) {
                        $vendorQuery->where('display_name', 'like', '%' . $search . '%')
                            ->orWhere('legal_name', 'like', '%' . $search . '%')
                            ->orWhere('vendor_code', 'like', '%' . $search . '%');
                    });
            });
        }

        $this->applyDateRangeFilter($request, $query, 'quotationDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        if ($request->filled('sectorId')) {
            $query->where('sectorId', $request->input('sectorId'));
        }

        return $query;
    }

    /**
     * @return array{totalMatchingRows:int,totalEstimatedAmount:float,statusCounts:array<string,int>}
     */
    private function vendorQuotationIndexSummary(Builder $baseQuery): array
    {
        $statusCounts = (clone $baseQuery)
            ->reorder()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($value) => (int) $value)
            ->all();

        $totalMatchingRows = (int) (clone $baseQuery)->reorder()->count();
        $totalEstimatedAmount = (float) (clone $baseQuery)->reorder()->sum('grandTotal');

        return [
            'totalMatchingRows' => $totalMatchingRows,
            'totalEstimatedAmount' => $totalEstimatedAmount,
            'statusCounts' => $statusCounts,
        ];
    }

    public function store(StoreQuotationRequest $request)
    {
        $validated = $request->validated();
        $rfq = Rfq::findOrFail($validated['rfqId']);

        $quotation = $this->service->create(
            $rfq,
            (int) $validated['vendorId'],
            $validated
        );

        return (new VendorQuotationResource($quotation->load('vendor', 'rfq', 'items.product')))
            ->response()
            ->setStatusCode(201);
    }
    public function show(VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($vendorQuotation->load([
            'items.product',
            'items.prItem',
            'vendor',
            'company:id,nameEn,nameBn,image',
            'sector:id,name,salesPointName',
            'rfq',
            'rfq.company:id,nameEn,nameBn,image',
            'purchaseRequisition',
            'purchaseRequisition.sector:id,name,salesPointName',
            'purchaseRequisition.project:id,projectName,projectCode',
            'approvals.assignedTo',
            'approvals.actedBy',
        ]));
    }

    public function update(UpdateQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->update($vendorQuotation, $request->validated())
            ->load('items.product','vendor','rfq'));
    }

    public function storePhonePr(StorePhoneQuotationRequest $request)
    {
        $validated = $request->validated();
        $quotation = $this->service->createPhonePrQuotation((int) $validated['vendorId'], $validated);
        return (new VendorQuotationResource($quotation->load('vendor', 'purchaseRequisition', 'items.product', 'items.prItem')))
            ->response()
            ->setStatusCode(201);
    }

    public function updatePhonePr(UpdatePhoneQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource(
            $this->service->update($vendorQuotation, $request->validated())
                ->load('vendor', 'purchaseRequisition', 'items.product', 'items.prItem')
        );
    }

    public function submitPhonePr(SubmitPhoneQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource(
            $this->service->submitPhoneQuotationForApproval(
                $vendorQuotation,
                (int) $request->validated('assignedToUserId'),
                $request->validated('comments')
            )->load('vendor', 'purchaseRequisition', 'items.product', 'items.prItem', 'approvals.assignedTo', 'approvals.actedBy')
        );
    }

    public function submitAllPhonePr(Request $request)
    {
        $validated = $request->validate([
            'prId' => ['required', 'integer'],
            'assignedToUserId' => ['required', 'integer'],
            'comments' => ['nullable', 'string'],
        ]);

        $quotations = $this->service->submitAllPhonePrForApproval(
            (int) $validated['prId'],
            (int) $validated['assignedToUserId'],
            $validated['comments'] ?? null
        );

        return VendorQuotationResource::collection(collect($quotations));
    }

    public function savePhonePrAwardLines(SavePhoneQuotationAwardLinesRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource(
            $this->service->savePhonePrAwardLines($vendorQuotation, $request->validated())
                ->load('vendor', 'purchaseRequisition', 'items.product', 'items.prItem', 'approvals.assignedTo', 'approvals.actedBy')
        );
    }

    public function approvePhonePr(DecidePhoneQuotationApprovalRequest $request, VendorQuotation $vendorQuotation)
    {
        $validated = $request->validated();

        return new VendorQuotationResource(
            $this->service->approvePhoneQuotation(
                $vendorQuotation,
                (int) auth()->id(),
                $validated['comments'] ?? null,
                $validated
            )->load('vendor', 'purchaseRequisition', 'items.product', 'items.prItem', 'approvals.assignedTo', 'approvals.actedBy')
        );
    }

    public function rejectPhonePr(DecidePhoneQuotationApprovalRequest $request, VendorQuotation $vendorQuotation)
    {
        $reason = $request->validated('reason') ?: $request->validated('comments') ?: 'Rejected by approver';
        return new VendorQuotationResource(
            $this->service->rejectPhoneQuotation(
                $vendorQuotation,
                (int) auth()->id(),
                $reason
            )->load('vendor', 'purchaseRequisition', 'items.product', 'items.prItem', 'approvals.assignedTo', 'approvals.actedBy')
        );
    }

    public function batchApprovePhonePr(BatchApprovePhonePrRequest $request)
    {
        $quotations = $this->service->approvePhonePrBatch((int) auth()->id(), $request->validated());

        return VendorQuotationResource::collection(collect($quotations));
    }

    /*
    Actions
    */

    public function submit(VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->submit($vendorQuotation)
            ->load('items.product','vendor','rfq'));
    }

    public function evaluate(EvaluateQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->evaluate(
            $vendorQuotation,
            $request->validated()
        )->load('items.product','vendor','rfq'));
    }

    public function shortlist(VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->shortlist($vendorQuotation)
            ->load('items.product','vendor','rfq'));
    }

    public function select(SelectQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->select(
            $vendorQuotation,
            (int) auth()->id(),
            $request->validated()
        )->load('items.product', 'items.prItem', 'vendor', 'rfq', 'purchaseRequisition'));
    }

    public function reject(RejectQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->reject($vendorQuotation, $request->reason)
            ->load('items.product','vendor','rfq'));
    }

    public function cancel(CancelQuotationRequest $request, VendorQuotation $vendorQuotation)
    {
        return new VendorQuotationResource($this->service->cancel($vendorQuotation, $request->validated('reason'))
            ->load('items.product', 'items.prItem', 'vendor', 'rfq', 'purchaseRequisition'));
    }

    /*
    Comparison
    */

    public function compare(Rfq $rfq)
    {
        return QuotationComparisonDataResource::collection($this->service->calculateAndRank($rfq));
    }

    public function generateComparison(Rfq $rfq)
    {
        $ranked = $this->service->calculateAndRank($rfq);

        $comparison = QuotationComparison::create([
            'rfqId' => $rfq->id,
            'comparisonNo' => 'CMP-' . now()->timestamp,
            'comparisonDate' => now(),
            'comparisonData' => $ranked,
            'preparedBy' => auth()->id(),
            'status' => 'completed',
        ]);

        return $comparison;
    }
  public function showComparison(QuotationComparison $comparison)
  {
      return $comparison;
  }
 

    public function printComparison(QuotationComparison $comparison)
    {
        return view('rfqs.comparison-print', compact('comparison'));
    }

    /*
    By RFQ
    */

    public function getByRfq(Rfq $rfq)
    {
        return VendorQuotationResource::collection($rfq->quotations()
            ->with([
                'vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type,approval_status,status,company_id',
                'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
                'rfq:id,rfqNo,prId,companyId,sectorId,title,status,dueDate,currency',
                'rfq.company:id,nameEn,nameBn,image',
            ])
            ->get());
    }

    public function rfqWise(Rfq $rfq)
    {
        $rfq->load('quotations.vendor', 'quotations.items.product');

        $vendors = $rfq->quotations->map(function ($q) {
            return [
                'vendorId' => $q->vendorId,
                'vendorName' => $q->vendor->display_name,
                'quotationId' => $q->id,
                'totalAmount' => $q->grandTotal,
                'status' => $q->status,

                'items' => $q->items->map(function ($item) {
                    return [
                        'productName' => $item->product->name,
                        'qty' => $item->quantity,
                        'price' => $item->unitPrice,
                        'amount' => $item->amount,
                    ];
                }),
            ];
        });

        return response()->json([
            'rfqId' => $rfq->id,
            'rfqNo' => $rfq->rfqNo,
            'vendors' => $vendors,
        ]);
    }



}