<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AcknowledgePoRequest;
use App\Http\Requests\ApprovePoRequest;
use App\Http\Requests\CancelPoRequest;
use App\Http\Requests\CreatePoFromPrRequest;
use App\Http\Requests\CreatePoFromQuotationRequest;
use App\Http\Requests\RejectPoRequest;
use App\Http\Requests\StorePoItemRequest;
use App\Http\Requests\StorePoScheduleRequest;
use App\Http\Requests\StorePurchaseOrderRequest;
use App\Http\Requests\UpdatePoItemRequest;
use App\Http\Requests\UpdatePurchaseOrderRequest;
use App\Http\Resources\PoApprovalResource;
use App\Http\Resources\PoDeliveryScheduleResource;
use App\Http\Resources\PurchaseOrderItemResource;
use App\Http\Resources\PurchaseOrderResource;
use App\Models\PoDeliverySchedule;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\PurchaseRequisition;
use App\Models\VendorQuotation;
use App\Services\PurchaseOrderService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseOrderController extends Controller
{
    public function __construct(private PurchaseOrderService $service) {}

    private const PO_COLUMNS = [
        'id',  'purchaseType','poNo', 'quotationId', 'prId', 'rfqId', 'vendorId', 'companyId',
        'sectorId', 'projectId', 'poDate', 'expectedDeliveryDate', 'validUntil','deliveryMethod','slipNumber', 'poConcernPerson', 'isFoc', 
        'subtotal', 'taxAmount','discountPercent', 'discountAmount', 'freightCharges', 'otherCharges','additionalExpense','additionalExpenseReason',
        'grandTotal', 'currency', 'paymentTerms', 'paymentTermDays', 'deliveryTerms','deliveryExpense',
        'deliveryAddress', 'billingAddress', 'note', 'internalNote', 'status',
        'receivedPercentage', 'submittedAt', 'approvedAt', 'sentAt', 'acknowledgedAt',
         'createdBy', 'updatedBy', 'submittedBy', 'approvedBy', 'created_at', 'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'vendor:id,display_name,legal_name,vendor_code,phone,email',
        'concernPerson:id,first_name,last_name,emp_id',
        'company:id,nameEn,nameBn',
        'sector:id,name,salesPointName,inchargeAddress',
        'project:id,projectName,projectCode',
        'quotation:id,quotationNo,vendorQuotationNo,rfqId,vendorId,status,grandTotal',
        'purchaseRequisition:id,prNo,title,status,companyId,sectorId',
        'deliverySchedules.sector:id,name',
        'deliverySchedules.poItem:id,productId',
        'deliverySchedules.poItem.product:id,productId,productName',
        'creator:id,name,username,signature',
        'updater:id,name,username',
        'submitter:id,name,username,signature',
        'approver:id,name,username,signature',
    ];

    // private const ITEM_RELATIONS = [
    //     'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
    //     'items.product.category:id,name',
    //     'items.unit',
    // ];

 private const ITEM_RELATIONS = [
    'items.product:id,productId,productName,isRawMaterial,unitId,categoryId,subCategoryId,childCategoryId',
    'items.product.category:id,name',
    'items.product.subCategory:id,subCategoryName',
    'items.product.unit:id,name',
    'items.unit:id,name',
];
    private function purchaseOrderSearchOperator(): string
    {
        return DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
    }

    private function resolvePurchaseOrderPaginationLimit(Request $request, int $default = 100): int
    {
        return max(100, $this->resolvePaginationLimit($request, $default, 500));
    }

    private function purchaseOrderSortColumn(Request $request): string
    {
        return match ($request->input('sortBy')) {
            'poNo' => 'poNo',
            'expectedDeliveryDate' => 'expectedDeliveryDate',
            'status' => 'status',
            'grandTotal' => 'grandTotal',
            'updatedAt' => 'updated_at',
            default => 'created_at',
        };
    }

    private function purchaseOrderSortDirection(Request $request): string
    {
        return strtolower((string) $request->input('sortDirection', 'desc')) === 'asc' ? 'asc' : 'desc';
    }

    private function applyPurchaseOrderSearch(Builder $query, string $search): void
{
    $operator = $this->purchaseOrderSearchOperator();
    $term = '%' . trim($search) . '%';

    $query->where(function (Builder $builder) use ($operator, $term) {

        // PO number
        $builder->where('poNo', $operator, $term)

            // Purchase Requisition
            ->orWhereHas('purchaseRequisition', function (Builder $prQuery) use ($operator, $term) {
                $prQuery
                    ->where('prNo', $operator, $term)
                    ->orWhere('title', $operator, $term);
            })

            // PR number through PO items -> PR items -> PR
            ->orWhereHas('items', function (Builder $itemQuery) use ($operator, $term) {
                $itemQuery->whereIn('prItemId', function ($sub) use ($operator, $term) {
                    $sub->select('pri.id')
                        ->from('purchase_requisition_items as pri')
                        ->join(
                            'purchase_requisitions as pr',
                            'pr.id',
                            '=',
                            'pri.prId'
                        )
                        ->where('pr.prNo', $operator, $term);
                });
            })

            // Vendor
            ->orWhereHas('vendor', function (Builder $vendorQuery) use ($operator, $term) {
                $vendorQuery
                    ->where('display_name', $operator, $term)
                    ->orWhere('legal_name', $operator, $term)
                    ->orWhere('vendor_code', $operator, $term);
            })

            // Quotation
            ->orWhereHas('quotation', function (Builder $quotationQuery) use ($operator, $term) {
                $quotationQuery
                    ->where('quotationNo', $operator, $term)
                    ->orWhere('vendorQuotationNo', $operator, $term);
            })

            // Company
            ->orWhereHas('company', function (Builder $companyQuery) use ($operator, $term) {
                $companyQuery
                    ->where('nameEn', $operator, $term)
                    ->orWhere('nameBn', $operator, $term);
            })

            // Sector
            ->orWhereHas('sector', function (Builder $sectorQuery) use ($operator, $term) {
                $sectorQuery
                    ->where('name', $operator, $term)
                    ->orWhere('salesPointName', $operator, $term);
            })

            // Project
            ->orWhereHas('project', function (Builder $projectQuery) use ($operator, $term) {
                $projectQuery
                    ->where('projectName', $operator, $term)
                    ->orWhere('projectCode', $operator, $term);
            })

            // Product
            ->orWhereHas('items.product', function (Builder $productQuery) use ($operator, $term) {
                $productQuery
                    ->where('productId', $operator, $term)
                    ->orWhere('productName', $operator, $term);
            });
    });
}

    private function purchaseOrderListQuery(Request $request, bool $withRelations = true): Builder
    {
        $query = PurchaseOrder::query()
            ->select(self::PO_COLUMNS)
            ->withCount(['items', 'deliverySchedules', 'approvals', 'grns', 'supplierInvoices']);

        if ($withRelations) {
            $query->with(self::COMPACT_RELATIONS);
        }

        if ($withRelations) {
            $query->with(self::ITEM_RELATIONS);
        }

        // if ($request->filled('productId') || $request->filled('productName')) {
        //     $productFilter = $request->input('productId', $request->input('productName'));
        //     $query->whereHas('items.product', function (Builder $productQuery) use ($productFilter) {
        //         if (is_numeric($productFilter)) {
        //             $productQuery->where('id', (int) $productFilter);
        //         } else {
        //             $productQuery->where('productName', 'LIKE', '%'.$productFilter.'%');
        //         }
        //     });
        // }

        if ($request->filled('productId') || $request->filled('productName')) {
            $productFilter = $request->input('productId', $request->input('productName'));
            $query->whereHas('items.product', function (Builder $productQuery) use ($productFilter) {
                $productQuery->where(function (Builder $q) use ($productFilter) {
                    $q->where('productId', $productFilter);
                    if (is_numeric($productFilter)) {
                        $q->orWhere('id', (int) $productFilter);
                    }
                    $q->orWhere('productName', 'LIKE', '%'.$productFilter.'%');
                });
            });
        }

        if ($request->filled('categoryId')) {
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('categoryId', $request->input('categoryId')));
        }

        if ($request->filled('subCategoryId')) {
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('subCategoryId', $request->input('subCategoryId')));
        }

        if ($request->filled('vendorId')) {
            $query->where('vendorId', $request->input('vendorId'));
        }

        if ($request->filled('companyId')) {
            $query->where('companyId', $request->input('companyId'));
        }

        if ($request->filled('sectorId')) {
            // A PO's delivery sector can live in one of two places: the
            // single top-level `sectorId` column, or - for multi-sector
            // deliveries - one or more `deliverySchedules.sectorId` rows.
            // Match either shape so the Sector filter/scope doesn't hide
            // POs that only carry the sector via a delivery schedule.
            $sectorId = $request->input('sectorId');
            $query->where(function (Builder $sectorQuery) use ($sectorId) {
                $sectorQuery
                    ->where('sectorId', $sectorId)
                    ->orWhereHas('deliverySchedules', function (Builder $scheduleQuery) use ($sectorId) {
                        $scheduleQuery->where('sectorId', $sectorId);
                    });
            });
        }

        if ($request->filled('projectId')) {
            $query->where('projectId', $request->input('projectId'));
        }

        // Lets the PO-create screen show "previous purchase history" for a
        // given Purchase Requisition (POs already raised against any of its
        // line items), and lets the PR picker show partial/fully-ordered PRs.
        if ($request->filled('prId')) {
            $prId = $request->input('prId');
            $query->whereHas('items', function (Builder $itemQuery) use ($prId) {
                $itemQuery->whereIn('prItemId', function ($sub) use ($prId) {
                    $sub->select('id')
                        ->from('purchase_requisition_items')
                        ->where('prId', $prId);
                });
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('search')) {
            $this->applyPurchaseOrderSearch($query, (string) $request->input('search'));
        }

        $dateRangeType = strtolower((string) $request->input('dateRangeType', 'poDate'));
        $dateColumn = $dateRangeType === 'created' ? 'created_at' : ($dateRangeType === 'expected' ? 'expectedDeliveryDate' : 'poDate');

        $this->applyDateRangeFilter($request, $query, $dateColumn);

        return $query->orderBy($this->purchaseOrderSortColumn($request), $this->purchaseOrderSortDirection($request));
    }

    private function attachItemPreview($purchaseOrders): void
    {
        if ($purchaseOrders->isEmpty()) {
            return;
        }

        $hasLoadedItems = $purchaseOrders->every(fn ($po) => $po->relationLoaded('items'));

        if ($hasLoadedItems) {
            foreach ($purchaseOrders as $po) {
                $poItems = $po->items ?? collect();
                $preview = $poItems
                    ->take(3)
                    ->map(fn ($item) => [
                        'productId' => $item->product?->productId,
                        'productName' => $item->product?->productName,
                    ])
                    ->values()
                    ->all();

                $po->setAttribute('itemPreview', $preview);
                $po->setAttribute('itemPreviewOverflow', max($poItems->count() - count($preview), 0));
            }

            return;
        }

        $itemsByPo = PurchaseOrderItem::query()
            ->with('product:id,productId,productName')
            ->whereIn('poId', $purchaseOrders->pluck('id')->all())
            ->orderBy('id')
            ->get(['id', 'poId', 'productId'])
            ->groupBy('poId');

        foreach ($purchaseOrders as $po) {
            $poItems = $itemsByPo->get($po->id, collect());
            $preview = $poItems
                ->take(3)
                ->map(fn ($item) => [
                    'productId' => $item->product?->productId,
                    'productName' => $item->product?->productName,
                ])
                ->values()
                ->all();

            $po->setAttribute('itemPreview', $preview);
            $po->setAttribute('itemPreviewOverflow', max($poItems->count() - count($preview), 0));
        }
    }

    private function purchaseOrderSummaryPayload(Builder $baseQuery): array
    {
        $statusCounts = (clone $baseQuery)
            ->reorder()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($value) => (int) $value)
            ->all();

        $totalMatchingRows = (clone $baseQuery)->reorder()->count();
        $totalEstimatedAmount = (float) (clone $baseQuery)->reorder()->sum('grandTotal');
        $overdueCount = (clone $baseQuery)
            ->reorder()
            ->whereNotIn('status', ['fully_received', 'invoiced', 'closed', 'cancelled'])
            ->whereDate('expectedDeliveryDate', '<', now()->toDateString())
            ->count();

        return [
            'totalMatchingRows' => (int) $totalMatchingRows,
            'totalEstimatedAmount' => $totalEstimatedAmount,
            'statusCounts' => $statusCounts,
            'overdueCount' => (int) $overdueCount,
            'recentRequests' => collect(),
        ];
    }

    private function purchaseOrderWorkspaceFilters(): array
    {
        $companies = PurchaseOrder::query()
            ->join('companies', 'purchase_orders.companyId', '=', 'companies.id')
            ->select('companies.id', 'companies.nameEn', 'companies.nameBn')
            ->distinct()
            ->orderBy('companies.nameEn')
            ->orderBy('companies.nameBn')
            ->get()
            ->map(fn ($company) => [
                'id' => (int) $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ])
            ->values();

        $sectors = PurchaseOrder::query()
            ->join('sectors', 'purchase_orders.sectorId', '=', 'sectors.id')
            ->select(
                'sectors.id',
                'purchase_orders.companyId',
                'sectors.name',
                'sectors.salesPointName',
                'sectors.sectorType',
                'sectors.isFarm'
            )
            ->distinct()
            ->orderBy('sectors.name')
            ->orderBy('sectors.salesPointName')
            ->get()
            ->map(fn ($sector) => [
                'id' => (int) $sector->id,
                'companyId' => $sector->companyId !== null ? (int) $sector->companyId : null,
                'name' => $sector->name,
                'salesPointName' => $sector->salesPointName,
                'sectorType' => $sector->sectorType,
                'isFarm' => (bool) $sector->isFarm,
            ])
            ->values();

        $itemFilterQuery = PurchaseOrderItem::query()
            ->join('purchase_orders', 'purchase_order_items.poId', '=', 'purchase_orders.id')
            ->join('products', 'purchase_order_items.productId', '=', 'products.id')
            ->whereNull('purchase_orders.deleted_at');

        $categories = (clone $itemFilterQuery)
            ->join('categories', 'products.categoryId', '=', 'categories.id')
            ->select('categories.id', 'categories.name')
            ->distinct()
            ->orderBy('categories.name')
            ->get()
            ->map(fn ($category) => [
                'id' => (int) $category->id,
                'name' => $category->name,
            ])
            ->values();

        $subCategories = (clone $itemFilterQuery)
            ->join('sub_categories', 'products.subCategoryId', '=', 'sub_categories.id')
            ->select('sub_categories.id', 'sub_categories.categoryId', 'sub_categories.subCategoryName')
            ->distinct()
            ->orderBy('sub_categories.subCategoryName')
            ->get()
            ->map(fn ($subCategory) => [
                'id' => (int) $subCategory->id,
                'categoryId' => $subCategory->categoryId !== null ? (int) $subCategory->categoryId : null,
                'subCategoryName' => $subCategory->subCategoryName,
            ])
            ->values();

        $products = (clone $itemFilterQuery)
            ->select(
                'products.id',
                'products.categoryId',
                'products.subCategoryId',
                'products.productId',
                'products.productName'
            )
            ->distinct()
            ->orderBy('products.productName')
            ->get()
            ->map(fn ($product) => [
                'id' => (int) $product->id,
                'categoryId' => $product->categoryId !== null ? (int) $product->categoryId : null,
                'subCategoryId' => $product->subCategoryId !== null ? (int) $product->subCategoryId : null,
                'productId' => $product->productId,
                'productName' => $product->productName,
            ])
            ->values();

        $vendors = PurchaseOrder::query()
            ->join('vendors', 'purchase_orders.vendorId', '=', 'vendors.id')
            ->select('vendors.id', 'vendors.display_name as name', 'vendors.legal_name', 'vendors.vendor_code')
            ->distinct()
            ->orderBy('vendors.display_name')
            ->get()
            ->map(fn ($vendor) => [
                'id' => (int) $vendor->id,
                'name' => $vendor->name,
                'vendorName' => $vendor->name,
                'legalName' => $vendor->legal_name,
                'vendorCode' => $vendor->vendor_code,
            ])
            ->values();

        return [
            'companies' => $companies,
            'sectors' => $sectors,
            'categories' => $categories,
            'subCategories' => $subCategories,
            'products' => $products,
            'vendors' => $vendors,
        ];
    }

    public function workspace(Request $request)
    {
        return response()->json([
            'data' => [
                'filters' => $this->purchaseOrderWorkspaceFilters(),
                'summary' => $this->purchaseOrderSummaryPayload($this->purchaseOrderListQuery($request, false)),
            ],
        ]);
    }

    public function index(Request $request)
    {
        $purchaseOrders = $this->purchaseOrderListQuery($request)
            ->paginate($this->resolvePurchaseOrderPaginationLimit($request));

        $this->attachItemPreview($purchaseOrders->getCollection());

        return response()->json([
            'success' => true,
            'data' => PurchaseOrderResource::collection($purchaseOrders->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($purchaseOrders),
            'summary' => $this->purchaseOrderSummaryPayload($this->purchaseOrderListQuery($request, false)),
        ], 200);
    }

    public function summary(Request $request)
    {
        return response()->json([
            'data' => $this->purchaseOrderSummaryPayload($this->purchaseOrderListQuery($request, false)),
        ]);
    }

    public function store(StorePurchaseOrderRequest $request)
    {
        $po = $this->service->create($request->validated() + ['createdBy' => auth()->id()]);

        return new PurchaseOrderResource($po->load($this->detailRelations())->loadCount(['items', 'deliverySchedules', 'approvals', 'grns', 'supplierInvoices']));
    }

    public function createFromQuotation(CreatePoFromQuotationRequest $request)
    {
        $quotation = VendorQuotation::findOrFail($request->quotationId);
        $po = $this->service->createFromQuotation($quotation, $request->validated() + ['createdBy' => auth()->id()]);

        return new PurchaseOrderResource($po->load($this->detailRelations())->loadCount(['items', 'deliverySchedules', 'approvals', 'grns', 'supplierInvoices']));
    }

    public function createFromPr(CreatePoFromPrRequest $request)
    {
        $purchaseRequisition = PurchaseRequisition::findOrFail($request->prId);
        $po = $this->service->createFromPr(
            $purchaseRequisition,
            $request->vendorId,
            $request->validated() + ['createdBy' => auth()->id()]
        );

        return new PurchaseOrderResource($po->load($this->detailRelations())->loadCount(['items', 'deliverySchedules', 'approvals', 'grns', 'supplierInvoices']));
    }

    public function show(PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $purchaseOrder->load($this->detailRelations())->loadCount(['items', 'deliverySchedules', 'approvals', 'grns', 'supplierInvoices'])
        );
    }

    public function update(UpdatePurchaseOrderRequest $request, PurchaseOrder $purchaseOrder)
    {
        $po = $this->service->update($purchaseOrder, $request->validated());

        return new PurchaseOrderResource($po->load($this->detailRelations())->loadCount(['items', 'deliverySchedules', 'approvals', 'grns', 'supplierInvoices']));
    }

    public function destroy(PurchaseOrder $purchaseOrder)
    {
        $this->service->delete($purchaseOrder);

        return response()->noContent();
    }

    /* ================= Items ================= */

    public function addItem(StorePoItemRequest $request, PurchaseOrder $purchaseOrder)
    {
        $this->assertEditablePurchaseOrderItem($purchaseOrder);

        $item = $this->service->addItem($purchaseOrder, $request->validated());

        return new PurchaseOrderItemResource($item->load('product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId'));
    }

    public function updateItem(UpdatePoItemRequest $request, PurchaseOrder $purchaseOrder, PurchaseOrderItem $item)
    {
        $this->assertEditablePurchaseOrderItem($purchaseOrder, $item);

        $item = $this->service->updateItem($item, $request->validated());

        return new PurchaseOrderItemResource($item->load('product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId'));
    }

    public function removeItem(PurchaseOrder $purchaseOrder, PurchaseOrderItem $item)
    {
        $this->assertEditablePurchaseOrderItem($purchaseOrder, $item);

        $this->service->removeItem($item);

        return response()->noContent();
    }

    public function getGrns(PurchaseOrder $purchaseOrder)
    {
        return $purchaseOrder->grns()->with('items')->get();
    }

    public function getInvoices(PurchaseOrder $purchaseOrder)
    {
        return $purchaseOrder->supplierInvoices()->with('items')->get();
    }

    /* ================= Delivery Schedule ================= */

    public function getSchedules(PurchaseOrder $purchaseOrder)
    {
        return PoDeliveryScheduleResource::collection(
            $purchaseOrder->deliverySchedules
        );
    }

    public function addSchedule(StorePoScheduleRequest $request, PurchaseOrder $purchaseOrder)
    {
        $schedule = $this->service->addDeliverySchedule($purchaseOrder, $request->validated());

        return new PoDeliveryScheduleResource($schedule);
    }

    public function updateSchedule(
        StorePoScheduleRequest $request,
        PurchaseOrder $purchaseOrder,
        PoDeliverySchedule $schedule
    ) {
        if ((int) $schedule->poId !== (int) $purchaseOrder->id) {
            abort(404);
        }

        $schedule->update($request->validated());

        return new PoDeliveryScheduleResource($schedule);
    }

    /* ================= Status ================= */

    public function submit(PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->submit($purchaseOrder)->load(self::COMPACT_RELATIONS)->loadCount(['items'])
        );
    }

    public function approve(ApprovePoRequest $request, PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->approve($purchaseOrder, auth()->id(), $request->comments)
                ->load(self::COMPACT_RELATIONS)
                ->loadCount(['items'])
        );
    }

    public function reject(RejectPoRequest $request, PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->reject($purchaseOrder, auth()->id(), $request->reason)
                ->load(self::COMPACT_RELATIONS)
                ->loadCount(['items'])
        );
    }

    public function send(PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->send($purchaseOrder)->load(self::COMPACT_RELATIONS)->loadCount(['items'])
        );
    }

    public function sendSms(PurchaseOrder $purchaseOrder)
    {
        $result = $this->service->sendApprovalSmsToVendor($purchaseOrder);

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

    public function acknowledge(AcknowledgePoRequest $request, PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->acknowledge($purchaseOrder, $request->remarks)
                ->load(self::COMPACT_RELATIONS)
                ->loadCount(['items'])
        );
    }

    public function cancel(CancelPoRequest $request, PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->cancel($purchaseOrder, $request->reason)
                ->load(self::COMPACT_RELATIONS)
                ->loadCount(['items'])
        );
    }

    public function close(PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->close($purchaseOrder)->load(self::COMPACT_RELATIONS)->loadCount(['items'])
        );
    }

    public function complete(PurchaseOrder $purchaseOrder)
    {
        return new PurchaseOrderResource(
            $this->service->complete($purchaseOrder)->load(self::COMPACT_RELATIONS)->loadCount(['items'])
        );
    }

    /* ================= Approvals ================= */

    public function pendingApprovals()
    {
        return PurchaseOrderResource::collection(
            $this->service->getPendingForApproval(auth()->id())
                ->load(self::COMPACT_RELATIONS)
                ->loadCount(['items'])
        );
    }

    public function approvalHistory(PurchaseOrder $purchaseOrder)
    {
        return PoApprovalResource::collection($purchaseOrder->approvals);
    }

    /* ================= Reports ================= */

    public function analytics(Request $request)
    {
        return response()->json(
            $this->service->getPoAnalytics($request->all())
        );
    }

    public function pendingDeliveries()
    {
        return PurchaseOrderResource::collection(
            $this->service->getPendingDelivery()
        );
    }

    public function overdueDeliveries()
    {
        return PurchaseOrderResource::collection(
            $this->service->getOverdueDeliveries()
        );
    }

    public function export(Request $request)
    {
        return response()->json(['message' => 'Export queued']);
    }

    /* ================= Print / PDF ================= */

    public function print(PurchaseOrder $purchaseOrder)
    {
        return view('purchase-orders.print', compact('purchaseOrder'));
    }

    public function downloadPdf(PurchaseOrder $purchaseOrder)
    {
        return response()->download(
            $this->service->generatePdf($purchaseOrder)
        );
    }

    public function emailToVendor(PurchaseOrder $purchaseOrder)
    {
        $this->service->sendToVendorEmail($purchaseOrder);

        return response()->json(['message' => 'Email sent']);
    }

    private function detailRelations(): array
    {
        return array_merge(self::COMPACT_RELATIONS, self::ITEM_RELATIONS, [
            'deliverySchedules',
            'approvals',
        ]);
    }

    private function assertEditablePurchaseOrderItem(PurchaseOrder $purchaseOrder, ?PurchaseOrderItem $item = null): void
    {
        if (! $purchaseOrder->canEdit()) {
            throw ValidationException::withMessages([
                'status' => ['Only draft or pending-approval purchase orders can be modified item-by-item.'],
            ]);
        }

        if ($item !== null && (int) $item->poId !== (int) $purchaseOrder->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this purchase order.'],
            ]);
        }
    }
}