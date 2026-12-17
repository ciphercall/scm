<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\RfqResource;
use App\Http\Resources\VendorSelectorResource;
use App\Models\{Rfq, PurchaseRequisition, Vendor};
use App\Services\RfqService;
use App\Http\Requests\AddVendorsRequest;
use App\Http\Requests\StoreRfqRequest;
use App\Http\Requests\UpdateRfqRequest;
use App\Http\Requests\CreateRfqFromPrRequest;
use Illuminate\Http\Request;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class RfqController extends Controller
{
    public function __construct(private RfqService $service) {}

    /* ================= Workspace & Filters ================= */

    private function rfqSearchOperator(): string
    {
        return DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
    }

    private function resolveRfqPaginationLimit(Request $request, int $default = 100): int
    {
        return max(100, $this->resolvePaginationLimit($request, $default, 500));
    }

    private function rfqSortColumn(Request $request): string
    {
        return match ($request->input('sortBy')) {
            'rfqNo' => 'rfqNo',
            'issueDate' => 'issueDate',
            'dueDate' => 'dueDate',
            'status' => 'status',
            'estimatedAmount' => 'estimatedTotal',
            'updatedAt' => 'updated_at',
            default => 'created_at',
        };
    }

    private function rfqSortDirection(Request $request): string
    {
        return strtolower((string) $request->input('sortDirection', 'desc')) === 'asc' ? 'asc' : 'desc';
    }

    private function applyRfqSearch(Builder $query, string $search): void
    {
        $operator = $this->rfqSearchOperator();
        $term = '%' . trim($search) . '%';

        $query->where(function (Builder $builder) use ($operator, $term) {
            $builder
                ->where('rfqNo', $operator, $term)
                ->orWhere('title', $operator, $term)
                ->orWhereHas('company', function (Builder $companyQuery) use ($operator, $term) {
                    $companyQuery
                        ->where('nameEn', $operator, $term)
                        ->orWhere('nameBn', $operator, $term);
                })
                ->orWhereHas('sector', function (Builder $sectorQuery) use ($operator, $term) {
                    $sectorQuery
                        ->where('name', $operator, $term)
                        ->orWhere('salesPointName', $operator, $term);
                })
                ->orWhereHas('purchaseRequisition', function (Builder $prQuery) use ($operator, $term) {
                    $prQuery
                        ->where('prNo', $operator, $term)
                        ->orWhere('title', $operator, $term);
                })
                ->orWhereHas('rfqVendors.vendor', function (Builder $vendorQuery) use ($operator, $term) {
                    $vendorQuery
                        ->where('vendor_code', $operator, $term)
                        ->orWhere('display_name', $operator, $term)
                        ->orWhere('legal_name', $operator, $term);
                });
        });
    }

    private function rfqListQuery(Request $request, bool $withRelations = true): Builder
    {
        $with = [
            'company:id,nameEn,nameBn',
            'sector:id,name,salesPointName,sectorType,isFarm',
            'purchaseRequisition:id,prNo,title,status,companyId,sectorId,productRequestReferences',
            'purchaseRequisition.productRequests:id,requestNo',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ];

        if ($withRelations) {
            $with[] = 'items.unit:id,name';
            $with[] = 'items.product:id,productId,productName,unitId,categoryId,subCategoryId';
            $with[] = 'rfqVendors.vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type';
            $with[] = 'quotations.vendor:id,vendor_code,display_name';
        }

        $query = Rfq::with($with)
            ->withCount(['items', 'rfqVendors', 'quotations']);

        if ($request->boolean('withDetails')) {
            $query->with([
                'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
                'rfqVendors.vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type,approval_status,status,company_id',
                'quotations.vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type,approval_status,status,company_id',
                'quotations.items.product'
            ]);
        }

        // Product filters
        if (!empty($request->productId)) {
            $query->whereHas('items.product', function ($q) use ($request) {
                $q->where('id', $request->productId);
            });
        }
        if ($request->filled('categoryId')) {
            $query->whereHas('items.product', function ($q) use ($request) {
                $q->where('categoryId', $request->categoryId);
            });
        }
        if ($request->filled('subCategoryId')) {
            $query->whereHas('items.product', function ($q) use ($request) {
                $q->where('subCategoryId', $request->subCategoryId);
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('companyId')) {
            $query->where('companyId', $request->input('companyId'));
        }

        if ($request->filled('sectorId')) {
            $query->where('sectorId', $request->input('sectorId'));
        }

        if ($request->filled('search')) {
            $this->applyRfqSearch($query, (string) $request->input('search'));
        }

        $this->applyDateRangeFilter($request, $query, 'issueDate');

        return $query->orderBy($this->rfqSortColumn($request), $this->rfqSortDirection($request));
    }

    private function attachItemPreview($rfqs): void
    {
        if ($rfqs->isEmpty()) {
            return;
        }

        $hasLoadedItems = $rfqs->every(fn (Rfq $rfq) => $rfq->relationLoaded('items'));

        if ($hasLoadedItems) {
            foreach ($rfqs as $rfq) {
                $rfqItems = $rfq->items ?? collect();
                $preview = $rfqItems
                    ->take(3)
                    ->map(fn ($item) => [
                        'productId' => $item->product?->productId,
                        'productName' => $item->product?->productName,
                    ])
                    ->values()
                    ->all();

                $rfq->setAttribute('itemPreview', $preview);
                $rfq->setAttribute('itemPreviewOverflow', max($rfqItems->count() - count($preview), 0));
            }
            return;
        }

        $itemsByRfq = Rfq::query()
            ->join('rfq_items', 'rfqs.id', '=', 'rfq_items.rfqId')
            ->leftJoin('products', 'rfq_items.productId', '=', 'products.id')
            ->whereIn('rfqs.id', $rfqs->pluck('id'))
            ->select('rfq_items.rfqId', 'products.productId', 'products.productName')
            ->get()
            ->groupBy('rfqId');

        foreach ($rfqs as $rfq) {
            $rfqItems = $itemsByRfq->get($rfq->id, collect());
            $preview = $rfqItems
                ->take(3)
                ->map(fn ($item) => [
                    'productId' => $item->productId,
                    'productName' => $item->productName,
                ])
                ->values()
                ->all();

            $rfq->setAttribute('itemPreview', $preview);
            $rfq->setAttribute('itemPreviewOverflow', max($rfqItems->count() - count($preview), 0));
        }
    }

    private function rfqSummaryPayload(Builder $baseQuery): array
    {
        $statusCounts = (clone $baseQuery)
            ->reorder()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($value) => (int) $value)
            ->all();

      $vendorResponseCounts = DB::table(function ($query) use ($baseQuery) {
    $query->from('rfqs')
        ->leftJoin('vendor_quotations', function ($join) {
            $join->on('rfqs.id', '=', 'vendor_quotations.rfqId')
                 ->whereNull('vendor_quotations.deleted_at');
        })
        ->whereNull('rfqs.deleted_at')
        ->selectRaw('
            rfqs.id,
            CASE 
                WHEN COUNT(vendor_quotations.id) > 0 THEN \'with_response\'
                ELSE \'no_response\'
            END as response_status
        ')
        ->groupBy('rfqs.id');
}, 'sub')
->selectRaw('response_status, COUNT(*) as total')
->groupBy('response_status')
->pluck('total', 'response_status')
->map(fn ($v) => (int) $v)
->all();

        $totalMatchingRows = (clone $baseQuery)->reorder()->count();
        $totalEstimatedAmount = (float) (clone $baseQuery)->reorder()->sum('estimatedTotal');
        $overdueCount = (clone $baseQuery)
            ->reorder()
            ->whereNotIn('status', ['closed', 'cancelled'])
            ->whereDate('dueDate', '<', now()->toDateString())
            ->count();
        $recentRfqs = (clone $baseQuery)
            ->reorder('created_at', 'desc')
            ->limit(5)
            ->get(['id', 'rfqNo', 'status', 'issueDate', 'dueDate']);

        return [
            'totalMatchingRows' => (int) $totalMatchingRows,
            'totalEstimatedAmount' => $totalEstimatedAmount,
            'statusCounts' => $statusCounts,
            'vendorResponseCounts' => $vendorResponseCounts,
            'overdueCount' => (int) $overdueCount,
            'recentRfqs' => $recentRfqs->map(fn (Rfq $rfq) => [
                'id' => $rfq->id,
                'rfqNo' => $rfq->rfqNo,
                'status' => $rfq->status,
                'issueDate' => $rfq->issueDate,
                'dueDate' => $rfq->dueDate,
            ])->values(),
        ];
    }

    private function rfqWorkspaceFilters(): array
    {
        $companies = Rfq::query()
            ->join('companies', 'rfqs.companyId', '=', 'companies.id')
            ->select('companies.id', 'companies.nameEn', 'companies.nameBn')
            ->distinct()
            ->orderBy('companies.nameEn')
            ->get()
            ->map(fn ($company) => [
                'id' => (int) $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ])
            ->values();

        $sectors = Rfq::query()
            ->join('sectors', 'rfqs.sectorId', '=', 'sectors.id')
            ->select(
                'sectors.id',
                'rfqs.companyId',
                'sectors.name',
                'sectors.salesPointName',
                'sectors.sectorType',
                'sectors.isFarm'
            )
            ->distinct()
            ->orderBy('sectors.name')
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

        $itemFilterQuery = Rfq::query()
            ->join('rfq_items', 'rfqs.id', '=', 'rfq_items.rfqId')
            ->join('products', 'rfq_items.productId', '=', 'products.id')
            ->whereNull('rfqs.deleted_at');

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

        return [
            'companies' => $companies,
            'sectors' => $sectors,
            'categories' => $categories,
            'subCategories' => $subCategories,
            'products' => $products,
        ];
    }

    private function rfqFormFilters(): array
    {
        return [
            'companies' => [],
            'sectors' => [],  
            'categories' => [],
            'subCategories' => [],
            'products' => [],
        ];
    }

    /* ================= Enhanced CRUD ================= */

    public function workspace(Request $request)
    {
        return response()->json([
            'data' => [
                'requestBrief' => [
                    'filters' => $this->rfqFormFilters(),
                ],
                'filters' => $this->rfqWorkspaceFilters(),
                'summary' => $this->rfqSummaryPayload($this->rfqListQuery($request, false)),
            ],
        ]);
    }

    public function index(Request $request)
    {
        $rfqs = $this->rfqListQuery($request)
            ->paginate($this->resolveRfqPaginationLimit($request));

        $this->attachItemPreview($rfqs->getCollection());

        $purchaseRequisitions = $rfqs->getCollection()
            ->pluck('purchaseRequisition')
            ->filter()
            ->unique('id')
            ->values();
        PurchaseRequisition::enrichProductRequestReferencesFor($purchaseRequisitions);

        return response()->json([
            'success' => true,
            'data' => RfqResource::collection($rfqs->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($rfqs),
            'summary' => $this->rfqSummaryPayload($this->rfqListQuery($request, false)),
        ]);
    }

    public function summary(Request $request)
    {
        return response()->json([
            'data' => $this->rfqSummaryPayload($this->rfqListQuery($request, false)),
        ]);
    }

    public function store(StoreRfqRequest $request)
    {
        return new RfqResource($this->service->create(
            $request->validated() + ['createdBy' => auth()->id()]
        )->load(['company','sector','purchaseRequisition','items.product','rfqVendors.vendor','quotations.vendor']));
    }

    public function createFromPr(CreateRfqFromPrRequest $request)
    {
        $pr = PurchaseRequisition::findOrFail($request->prId);

        return new RfqResource($this->service->createFromPr(
            $pr,
            $request->validated()
        )->load(['company','sector','purchaseRequisition','items.product','rfqVendors.vendor','quotations.vendor']));
    }

    public function show(Rfq $rfq)
    {
        return new RfqResource($rfq->load([
            'company',
            'sector',
            'purchaseRequisition',
            'items.product',
            'rfqVendors.vendor',
            'quotations.vendor',
            'quotations.items.product'
        ]));
    }

    public function update(UpdateRfqRequest $request, Rfq $rfq)
    {
        return new RfqResource($this->service->update($rfq, $request->validated())
            ->load(['company','sector','purchaseRequisition','items.product','rfqVendors.vendor','quotations.vendor']));
    }

    public function destroy(Rfq $rfq)
    {
        $this->service->delete($rfq);
        return response()->noContent();
    }

    /* ================= Vendor Management ================= */

    public function addVendors(AddVendorsRequest $request, Rfq $rfq)
    {
        $this->service->addVendors($rfq, $request->vendorIds);
        return response()->json(['message' => 'Vendors added']);
    }

    public function removeVendor(Rfq $rfq, Vendor $vendor)
    {
        $this->service->removeVendor($rfq, $vendor->id);
        return response()->json(['message' => 'Vendor removed']);
    }

    public function getSuggestedVendors(Rfq $rfq)
    {
        return VendorSelectorResource::collection($this->service->getSuggestedVendors($rfq));
    }

    public function send(Rfq $rfq)
    {
        return new RfqResource($this->service->send($rfq)
            ->load(['company','sector','purchaseRequisition','items.product','rfqVendors.vendor','quotations.vendor']));
    }

    public function sendToVendor(Rfq $rfq, Vendor $vendor)
    {
        $this->service->sendToVendor($rfq, $vendor->id);
        return response()->json(['message' => 'RFQ sent']);
    }

    /* ================= Status ================= */

    public function close(Rfq $rfq)
    {
        return new RfqResource($this->service->close($rfq)
            ->load(['company','sector','purchaseRequisition','items.product','rfqVendors.vendor','quotations.vendor']));
    }

    public function cancel(Rfq $rfq)
    {
        return new RfqResource($this->service->cancel($rfq)
            ->load(['company','sector','purchaseRequisition','items.product','rfqVendors.vendor','quotations.vendor']));
    }

    /* ================= Print & Export ================= */

    public function print(Rfq $rfq)
    {
        return view('rfqs.print', compact('rfq'));
    }

    public function export(Rfq $rfq)
    {
        return response()->json(['message' => 'Export started']);
    }

    // public function generateRfqNo(int $companyId): string
    // {
    //     $prefix = 'RFQ-' . now()->format('Ym');

    //     $last = Rfq::where('rfqNo', 'like', "$prefix%")
    //         ->orderByDesc('id')
    //         ->value('rfqNo');

    //     $next = $last
    //         ? ((int) substr($last, -4)) + 1
    //         : 1;

    //     return $prefix . '-' . str_pad($next, 4, '0', STR_PAD_LEFT);
    // }

    /* ================= Reports & Analytics ================= */

    public function analytics(Request $request)
    {
        $stats = DB::table('rfqs')
            ->select('status', DB::raw('count(*) as total'), DB::raw('sum(estimatedTotal) as total_value'))
            ->groupBy('status')
            ->get();

        return response()->json(['data' => $stats]);
    }

    public function overdueRfqs()
    {
        $overdue = DB::table('rfqs')
            ->whereNotIn('status', ['closed', 'cancelled'])
            ->whereDate('dueDate', '<', now()->toDateString())
            ->select('id', 'rfqNo', 'dueDate', DB::raw('DATEDIFF(now(), issueDate) as days_overdue'))
            ->orderBy('days_overdue', 'desc')
            ->get();

        return response()->json(['data' => $overdue]);
    }
}