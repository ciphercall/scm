<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePurchaseRequisitionRequest;
use App\Http\Requests\UpdatePurchaseRequisitionRequest;
use App\Http\Requests\StorePurchaseRequisitionItemRequest;
use App\Http\Requests\UpdatePurchaseRequisitionItemRequest;
use App\Http\Resources\PurchaseRequisitionResource;
use App\Http\Resources\PurchaseRequisitionItemResource;
use App\Http\Resources\RequestApprovalResource;
use App\Models\Company;
use App\Models\Department;
use App\Models\Product;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRequisitionItem;
use App\Models\Project;
use App\Models\RequestApproval;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockAlert;
use App\Models\Unit;
use App\Models\UserActivity;
use App\Services\PurchaseRequisitionService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\Response;
use App\Http\Requests\ProcessPurchaseRequisitionPlanRequest;
use App\Models\ProductRequest;
use App\Http\Requests\CreatePrFromRequestsRequest;
use App\Http\Requests\ApprovePrRequest;
use App\Http\Requests\RejectPrRequest;
use App\Http\Requests\StorePrItemRequest;
use App\Http\Requests\UpdatePrItemRequest;
use Illuminate\Validation\ValidationException;


class PurchaseRequisitionController extends Controller
{
    public function __construct(private PurchaseRequisitionService $purchaseRequisitionService)
    {
    }

    // Standard CRUD

    private function purchaseRequisitionSearchOperator(): string
    {
        return DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
    }

    private function resolvePurchaseRequisitionPaginationLimit(Request $request, int $default = 100): int
    {
        return max(100, $this->resolvePaginationLimit($request, $default, 500));
    }

    private function purchaseRequisitionSortColumn(Request $request): string
    {
        return match ($request->input('sortBy')) {
            'prNo' => 'prNo',
            'prDate' => 'prDate',
            'priority' => 'priority',
            'status' => 'status',
            'grandTotal' => 'grandTotal',
            'updatedAt' => 'updated_at',
            default => 'created_at',
        };
    }

    private function purchaseRequisitionSortDirection(Request $request): string
    {
        return strtolower((string) $request->input('sortDirection', 'desc')) === 'asc' ? 'asc' : 'desc';
    }

    // private function applyPurchaseRequisitionSearch(Builder $query, string $search): void
    // {
    //     $operator = $this->purchaseRequisitionSearchOperator();

    //     // Multi-term search: "wire dhaka" or "wire, dhaka" means every term
    //     // must match somewhere in the same requisition (PR no/title/reason,
    //     // company, sector, department/project/user, or product).
    //     $terms = collect(
    //         preg_split('/[\s,]+/u', trim($search), -1, PREG_SPLIT_NO_EMPTY) ?: []
    //     )
    //         ->map(fn ($term) => trim((string) $term))
    //         ->filter(fn ($term) => $term !== '')
    //         ->unique()
    //         ->values();

    //     foreach ($terms as $rawTerm) {
    //         $term = '%' . $rawTerm . '%';

    //         $query->where(function (Builder $builder) use ($operator, $term) {
    //             $builder
    //                 ->where('prNo', $operator, $term)
    //                 ->orWhere('title', $operator, $term)
    //                 ->orWhere('reason', $operator, $term)
    //                 ->orWhere('status', $operator, $term)
    //                 ->orWhere('priority', $operator, $term)
    //                 ->orWhereHas('company', function (Builder $companyQuery) use ($operator, $term) {
    //                     $companyQuery
    //                         ->where('nameEn', $operator, $term)
    //                         ->orWhere('nameBn', $operator, $term);
    //                 })
    //                 ->orWhereHas('sector', function (Builder $sectorQuery) use ($operator, $term) {
    //                     $sectorQuery
    //                         ->where('name', $operator, $term)
    //                         ->orWhere('salesPointName', $operator, $term);
    //                 })
    //                 ->orWhereHas('department', fn (Builder $departmentQuery) =>
    //                     $departmentQuery->where('name', $operator, $term)
    //                 )
    //                 ->orWhereHas('project', function (Builder $projectQuery) use ($operator, $term) {
    //                     $projectQuery
    //                         ->where('projectName', $operator, $term)
    //                         ->orWhere('projectCode', $operator, $term);
    //                 })
    //                 ->orWhereHas('creator', function (Builder $creatorQuery) use ($operator, $term) {
    //                     $creatorQuery
    //                         ->where('name', $operator, $term)
    //                         ->orWhere('username', $operator, $term);
    //                 })
    //                 ->orWhereHas('approver', function (Builder $approverQuery) use ($operator, $term) {
    //                     $approverQuery
    //                         ->where('name', $operator, $term)
    //                         ->orWhere('username', $operator, $term);
    //                 })
    //                 ->orWhereHas('items.product', function (Builder $productQuery) use ($operator, $term) {
    //                     $productQuery
    //                         ->where('productId', $operator, $term)
    //                         ->orWhere('productName', $operator, $term);
    //                 });
    //         });
    //     }
    // }

private function applyPurchaseRequisitionSearch(
    Builder $query,
    string $search
): void {
    $search = trim($search);

    if ($search === '') {
        return;
    }

    $operator = $this->purchaseRequisitionSearchOperator();

    // Support multiple search words:
    // "wire dhaka", "wire, dhaka"
    $terms = collect(
        preg_split('/[\s,]+/u', $search, -1, PREG_SPLIT_NO_EMPTY) ?: []
    )
        ->map(fn ($term) => trim((string) $term))
        ->filter()
        ->unique()
        ->values();

    foreach ($terms as $rawTerm) {

        $likeTerm = '%' . $rawTerm . '%';

        // PR-26090229 => PR26090229
        $normalizedTerm = strtolower(
            preg_replace('/[^a-zA-Z0-9]/', '', $rawTerm)
        );

        $query->where(function (Builder $builder) use (
            $operator,
            $likeTerm,
            $normalizedTerm
        ) {

            // -------------------------------------------------
            // PR NUMBER
            // -------------------------------------------------
            $builder->where('prNo', $operator, $likeTerm);

            // Also ignore -, / and spaces in PR number
            if ($normalizedTerm !== '') {
                $builder->orWhereRaw(
                    '
                    LOWER(
                        REPLACE(
                            REPLACE(
                                REPLACE("prNo", \'-\', \'\'),
                                \'/\',
                                \'\'
                            ),
                            \' \',
                            \'\'
                        )
                    ) LIKE ?
                    ',
                    ['%' . $normalizedTerm . '%']
                );
            }

            // -------------------------------------------------
            // BASIC PR FIELDS
            // -------------------------------------------------
            $builder
                ->orWhere('title', $operator, $likeTerm)
                // ->orWhere('reason', $operator, $likeTerm)
                ->orWhere('status', $operator, $likeTerm)
                ->orWhere('priority', $operator, $likeTerm)

                // -------------------------------------------------
                // COMPANY
                // -------------------------------------------------
                ->orWhereHas(
                    'company',
                    function (Builder $companyQuery) use (
                        $operator,
                        $likeTerm
                    ) {
                        $companyQuery
                            ->where('nameEn', $operator, $likeTerm)
                            ->orWhere(
                                'nameBn',
                                $operator,
                                $likeTerm
                            );
                    }
                )

                // -------------------------------------------------
                // SECTOR
                // -------------------------------------------------
                ->orWhereHas(
                    'sector',
                    function (Builder $sectorQuery) use (
                        $operator,
                        $likeTerm
                    ) {
                        $sectorQuery
                            ->where(
                                'name',
                                $operator,
                                $likeTerm
                            )
                            ->orWhere(
                                'salesPointName',
                                $operator,
                                $likeTerm
                            );
                    }
                )

                // -------------------------------------------------
                // DEPARTMENT
                // -------------------------------------------------
                ->orWhereHas(
                    'department',
                    fn (Builder $departmentQuery) =>
                        $departmentQuery->where(
                            'name',
                            $operator,
                            $likeTerm
                        )
                )

                // -------------------------------------------------
                // PROJECT
                // -------------------------------------------------
                ->orWhereHas(
                    'project',
                    function (Builder $projectQuery) use (
                        $operator,
                        $likeTerm
                    ) {
                        $projectQuery
                            ->where(
                                'projectName',
                                $operator,
                                $likeTerm
                            )
                            ->orWhere(
                                'projectCode',
                                $operator,
                                $likeTerm
                            );
                    }
                )

                // -------------------------------------------------
                // CREATED BY
                // -------------------------------------------------
                ->orWhereHas(
                    'creator',
                    function (Builder $creatorQuery) use (
                        $operator,
                        $likeTerm
                    ) {
                        $creatorQuery
                            ->where(
                                'name',
                                $operator,
                                $likeTerm
                            )
                            ->orWhere(
                                'username',
                                $operator,
                                $likeTerm
                            );
                    }
                )

                // -------------------------------------------------
                // APPROVED BY
                // -------------------------------------------------
                ->orWhereHas(
                    'approver',
                    function (Builder $approverQuery) use (
                        $operator,
                        $likeTerm
                    ) {
                        $approverQuery
                            ->where(
                                'name',
                                $operator,
                                $likeTerm
                            )
                            ->orWhere(
                                'username',
                                $operator,
                                $likeTerm
                            );
                    }
                )

                // -------------------------------------------------
                // PRODUCT CODE / NAME
                // -------------------------------------------------
                ->orWhereHas(
                    'items.product',
                    function (Builder $productQuery) use (
                        $operator,
                        $likeTerm
                    ) {
                        $productQuery
                            ->where(
                                'productId',
                                $operator,
                                $likeTerm
                            )
                            ->orWhere(
                                'productName',
                                $operator,
                                $likeTerm
                            );
                    }
                );
        });
    }
}

    private function purchaseRequisitionListQuery(Request $request, bool $withRelations = true): Builder
    {
        $query = PurchaseRequisition::query()
            ->withCount('items');

        if ($withRelations) {
            $query
                ->with([
                    'company:id,nameEn,nameBn',
                    'sector:id,name,salesPointName,sectorType,isFarm',
                    'department:id,name',
                    'project:id,projectName,projectCode',
                    'creator:id,name,username',
                    'updater:id,name,username',
                    'submitter:id,name,username',
                    'approver:id,name,username',
                    'purchaseOrders:id,poNo,status,prId',
                ])
                ->addSelect([
                    'currentApprovalStep' => RequestApproval::query()
                        ->select('stepName')
                        ->whereColumn('requestId', 'purchase_requisitions.id')
                        ->where('status', 'pending')
                        ->orderBy('stepOrder')
                        ->limit(1),
                ]);
        }

        if ($withRelations) {
            $query->with([
                'items' => function ($itemQuery) {
                    $itemQuery
                        ->with([
                            'unit:id,name',
                            'product:id,productId,productName,categoryId,subCategoryId,unitId',
                            'product.unit:id,name',
                            'product.category:id,name',
                            'product.subCategory:id,subCategoryName',
                            'preferredVendor:id,vendor_code,display_name',
                            'department:id,name',
                        ])
                        ->orderBy('id');
                },
            ]);
        }

        if ($request->filled('productId')) {
            $productKey = trim((string) $request->input('productId'));

            $query->whereHas('items.product', function (Builder $productQuery) use ($productKey) {
                $productQuery->where(function (Builder $match) use ($productKey) {
                    // Human-readable product code, e.g. P261536 (this is what the UI sends)
                    $match->where('products.productId', $productKey);

                    // Numeric primary key, only compared when the value is actually numeric,
                    // otherwise Postgres throws "invalid input syntax for type bigint"
                    if (ctype_digit($productKey)) {
                        $match->orWhere('products.id', (int) $productKey);
                    }
                });
            });
        }

        if ($request->filled('categoryIds')) {
            $rawCategoryIds = $request->input('categoryIds');
            $categoryIds = collect(is_array($rawCategoryIds) ? $rawCategoryIds : explode(',', (string) $rawCategoryIds))
                ->map(fn ($id) => trim((string) $id))
                ->filter(fn ($id) => $id !== '')
                ->values();

            if ($categoryIds->isNotEmpty()) {
                $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->whereIn('categoryId', $categoryIds));
            }
        } elseif ($request->filled('categoryId')) {
            // Backward-compatible single-value param (still used by other callers, e.g. summary/print).
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('categoryId', $request->input('categoryId')));
        }

        if ($request->filled('subCategoryId')) {
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('subCategoryId', $request->input('subCategoryId')));
        }

        if ($request->filled('prNo')) {
            $query->where('prNo', $this->purchaseRequisitionSearchOperator(), '%' . trim((string) $request->input('prNo')) . '%');
        }

        if ($request->filled('requestType')) {
            $query->where('requestType', $request->input('requestType'));
        }

        if ($request->filled('companyId')) {
            $query->where('companyId', $request->input('companyId'));
        }

        if ($request->filled('sectorId')) {
            $query->where('sectorId', $request->input('sectorId'));
        }

        if ($request->filled('departmentId')) {
            $query->where('departmentId', $request->input('departmentId'));
        }

        if ($request->filled('projectId')) {
            $query->where('projectId', $request->input('projectId'));
        }

        if ($request->boolean('forManualQuotation')) {
            // A PR stays eligible for manual quotation as long as it's still
            // "active" overall (not draft/rejected/cancelled/closed/fully_ordered),
            // even if one of its lines has already progressed to PO/GRN and
            // flipped the PR's aggregate status to partially_ordered. Per-item
            // coverage (below) decides which lines still need quoting.
            $query->whereIn('status', [
                'approved',
                'rfq_created',
                'partially_ordered',
            ]);
        } elseif ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('priority')) {
            $query->where('priority', $request->input('priority'));
        }

        if ($request->filled('search')) {
            $this->applyPurchaseRequisitionSearch($query, (string) $request->input('search'));
        }

        if ($request->boolean('forManualQuotation')) {
            $this->purchaseRequisitionService->applyHasUnquotedManualQuotationDemand(
                $query,
                $request->filled('includePrId') ? (int) $request->input('includePrId') : null,
                $request->filled('excludeQuotationId') ? (int) $request->input('excludeQuotationId') : null,
            );
        }

        $dateRangeType = strtolower((string) $request->input('dateRangeType', 'required'));
        $dateColumn = $dateRangeType === 'created' ? 'created_at' : 'prDate';

        if ($dateColumn === 'created_at') {
            $startDate = $this->firstFilledInput($request, ['startDate', 'fromDate']);
            $endDate = $this->firstFilledInput($request, ['endDate', 'toDate']);

            if ($startDate !== null) {
                $query->whereDate('created_at', '>=', $startDate);
            }

            if ($endDate !== null) {
                $query->whereDate('created_at', '<=', $endDate);
            }
        } else {
            $this->applyDateRangeFilter($request, $query, $dateColumn);
        }

        return $query->orderBy($this->purchaseRequisitionSortColumn($request), $this->purchaseRequisitionSortDirection($request));
    }

    private function attachManualQuotationCoverageIfRequested(Request $request, mixed $requisitions): void
    {
        if (! $request->boolean('forManualQuotation')) {
            return;
        }

        $this->purchaseRequisitionService->attachManualQuoteCoverageToRequisitions(
            $requisitions,
            $request->filled('excludeQuotationId') ? (int) $request->input('excludeQuotationId') : null,
        );
    }

    private function attachItemPreview($requests): void
    {
        if ($requests->isEmpty()) {
            return;
        }

        $hasLoadedItems = $requests->every(fn (PurchaseRequisition $purchaseRequisition) => $purchaseRequisition->relationLoaded('items'));

        if ($hasLoadedItems) {
            foreach ($requests as $purchaseRequisition) {
                $requestItems = $purchaseRequisition->items ?? collect();
                $preview = $requestItems
                    ->take(3)
                    ->map(fn (PurchaseRequisitionItem $item) => [
                        'productId' => $item->product?->productId,
                        'productName' => $item->product?->productName,
                    ])
                    ->values()
                    ->all();

                $purchaseRequisition->setAttribute('itemPreview', $preview);
                $purchaseRequisition->setAttribute('itemPreviewOverflow', max($requestItems->count() - count($preview), 0));
            }

            return;
        }

        $itemsByRequest = PurchaseRequisitionItem::query()
            ->with('product:id,productId,productName')
            ->whereIn('prId', $requests->pluck('id')->all())
            ->orderBy('id')
            ->get(['id', 'prId', 'productId'])
            ->groupBy('prId');

        foreach ($requests as $purchaseRequisition) {
            $requestItems = $itemsByRequest->get($purchaseRequisition->id, collect());
            $preview = $requestItems
                ->take(3)
                ->map(fn (PurchaseRequisitionItem $item) => [
                    'productId' => $item->product?->productId,
                    'productName' => $item->product?->productName,
                ])
                ->values()
                ->all();

            $purchaseRequisition->setAttribute('itemPreview', $preview);
            $purchaseRequisition->setAttribute('itemPreviewOverflow', max($requestItems->count() - count($preview), 0));
        }
    }

    /**
     * Product-category-wise requisition status for the index overview cards.
     *
     * Groups draft and approved requisitions by the product category of their
     * line items (a requisition with items in several categories appears under
     * each, counting only that category's items). It reuses the list filters
     * (company, sector, date range, product, category...) but deliberately
     * ignores `status`, `search` and pagination, so the cards always show the
     * full picture and don't collapse when a card entry is clicked.
     */
    private function purchaseRequisitionCategoryOverview(Request $request): array
    {
        $draftStatuses = ['draft'];
        $approvedStatuses = ['approved'];

        $overviewRequest = $request->duplicate(
            collect($request->query())
                ->except(['status', 'search', 'page', 'limit', 'forManualQuotation'])
                ->all()
        );

        $requisitions = $this->purchaseRequisitionListQuery($overviewRequest, false)
            ->reorder()
            ->whereIn('status', array_merge($draftStatuses, $approvedStatuses))
            ->with([
                'items.product:id,productName,categoryId',
                'items.product.category:id,name',
            ])
            ->orderByDesc('created_at')
            ->get();

        $categories = [];
        $totals = ['draft' => 0, 'approved' => 0];

        foreach ($requisitions as $requisition) {
            $isDraft = in_array($requisition->status, $draftStatuses, true);

            $groups = $requisition->items->groupBy(
                fn ($item) => (string) ($item->product?->categoryId ?? 0)
            );

            if ($groups->isEmpty()) {
                $groups = collect(['0' => collect()]);
            }

            foreach ($groups as $categoryKey => $groupItems) {
                $categoryKey = (string) $categoryKey;
                $first = $groupItems->first();
                $itemCount = max(1, $groupItems->count());
                $primaryProduct = $first?->product?->productName;

                if (! isset($categories[$categoryKey])) {
                    $categories[$categoryKey] = [
                        'categoryKey' => $categoryKey,
                        'categoryId' => $categoryKey === '0' ? null : (int) $categoryKey,
                        'categoryName' => $first?->product?->category?->name ?? 'Uncategorized',
                        'draftCount' => 0,
                        'approvedCount' => 0,
                        'entries' => [],
                    ];
                }

                $categories[$categoryKey][$isDraft ? 'draftCount' : 'approvedCount'] += $itemCount;
                $totals[$isDraft ? 'draft' : 'approved'] += $itemCount;

                $categories[$categoryKey]['entries'][] = [
                    'id' => $requisition->id,
                    'prNo' => $requisition->prNo,
                    'status' => $requisition->status,
                    'itemCount' => $itemCount,
                    'productLabel' => $primaryProduct
                        ? $primaryProduct . ($itemCount > 1 ? ' +' . ($itemCount - 1) : '')
                        : $itemCount . ' line item(s)',
                    'totalQty' => round((float) $groupItems->sum('quantity'), 4),
                    'draftCount' => $isDraft ? $itemCount : 0,
                    'approvedCount' => $isDraft ? 0 : $itemCount,
                ];
            }
        }

        $categoryList = array_values($categories);

        // Busiest category first, then A-Z.
        usort($categoryList, function (array $a, array $b) {
            $totalA = $a['draftCount'] + $a['approvedCount'];
            $totalB = $b['draftCount'] + $b['approvedCount'];

            return $totalB <=> $totalA ?: strcasecmp($a['categoryName'], $b['categoryName']);
        });

        return [
            'totals' => $totals,
            'categories' => $categoryList,
        ];
    }

    private function purchaseRequisitionSummaryPayload(Builder $baseQuery): array
    {
        $statusCounts = (clone $baseQuery)
            ->reorder()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($value) => (int) $value)
            ->all();

        $priorityCounts = (clone $baseQuery)
            ->reorder()
            ->select('priority', DB::raw('COUNT(*) as total'))
            ->groupBy('priority')
            ->pluck('total', 'priority')
            ->map(fn ($value) => (int) $value)
            ->all();

        $totalMatchingRows = (clone $baseQuery)->reorder()->count();
        $totalEstimatedAmount = (float) (clone $baseQuery)->reorder()->sum('grandTotal');
        $urgentCount = (clone $baseQuery)->reorder()->where('priority', 'urgent')->count();
        $overdueCount = (clone $baseQuery)
            ->reorder()
            ->whereNotIn('status', ['approved', 'rejected', 'cancelled', 'closed'])
            ->whereDate('prDate', '<', now()->toDateString())
            ->count();
        $recentRequests = (clone $baseQuery)
            ->reorder('created_at', 'desc')
            ->limit(5)
            ->get(['id', 'prNo', 'status', 'priority', 'prDate']);

        return [
            'totalMatchingRows' => (int) $totalMatchingRows,
            'totalEstimatedAmount' => $totalEstimatedAmount,
            'statusCounts' => $statusCounts,
            'priorityCounts' => $priorityCounts,
            'urgentCount' => (int) $urgentCount,
            'overdueCount' => (int) $overdueCount,
            'recentRequests' => $recentRequests->map(fn (PurchaseRequisition $purchaseRequisition) => [
                'id' => $purchaseRequisition->id,
                'prNo' => $purchaseRequisition->prNo,
                'status' => $purchaseRequisition->status,
                'priority' => $purchaseRequisition->priority,
                'prDate' => $purchaseRequisition->prDate,
            ])->values(),
        ];
    }

    private function purchaseRequisitionWorkspaceFilters(): array
    {
        $companies = PurchaseRequisition::query()
            ->join('companies', 'purchase_requisitions.companyId', '=', 'companies.id')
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

        $sectors = PurchaseRequisition::query()
            ->join('sectors', 'purchase_requisitions.sectorId', '=', 'sectors.id')
            ->select(
                'sectors.id',
                'purchase_requisitions.companyId',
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

        $itemFilterQuery = PurchaseRequisitionItem::query()
            ->join('purchase_requisitions', 'purchase_requisition_items.prId', '=', 'purchase_requisitions.id')
            ->join('products', 'purchase_requisition_items.productId', '=', 'products.id')
            ->whereNull('purchase_requisitions.deleted_at');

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

    private function purchaseRequisitionFormFilters(): array
    {
        $companies = Company::query()
            ->select('id', 'nameEn', 'nameBn')
            ->orderBy('nameEn')
            ->orderBy('nameBn')
            ->get()
            ->map(fn (Company $company) => [
                'id' => (int) $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ])
            ->values();

        $sectors = Sector::query()
            ->select('id', 'companyId', 'name', 'salesPointName', 'sectorType', 'isFarm')
            ->orderBy('name')
            ->orderBy('salesPointName')
            ->get()
            ->map(fn (Sector $sector) => [
                'id' => (int) $sector->id,
                'companyId' => $sector->companyId !== null ? (int) $sector->companyId : null,
                'name' => $sector->name,
                'salesPointName' => $sector->salesPointName,
                'sectorType' => $sector->sectorType,
                'isFarm' => (bool) $sector->isFarm,
            ])
            ->values();

        $departments = Department::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn (Department $department) => [
                'id' => (int) $department->id,
                'name' => $department->name,
            ])
            ->values();

        $projects = Project::query()
            ->select('id', 'companyId', 'sectorId', 'projectName', 'projectCode')
            ->orderBy('projectName')
            ->orderBy('projectCode')
            ->get()
            ->map(fn (Project $project) => [
                'id' => (int) $project->id,
                'companyId' => $project->companyId !== null ? (int) $project->companyId : null,
                'sectorId' => $project->sectorId !== null ? (int) $project->sectorId : null,
                'projectName' => $project->projectName,
                'projectCode' => $project->projectCode,
            ])
            ->values();

        $units = Unit::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn (Unit $unit) => [
                'id' => (int) $unit->id,
                'name' => $unit->name,
            ])
            ->values();

        return [
            'companies' => $companies,
            'sectors' => $sectors,
            'departments' => $departments,
            'projects' => $projects,
            'units' => $units,
        ];
    }

    private function purchaseRequisitionItemWorkspaceProducts(Request $request)
    {
        $limit = min(max((int) $request->input('limit', 50), 1), 100);
        $search = trim((string) $request->input('search', ''));
        $operator = $this->purchaseRequisitionSearchOperator();

        $query = Product::query()
            ->with([
                'category:id,name',
                'subCategory:id,categoryId,subCategoryName',
                'unit:id,name',
            ])
            ->select([
                'id',
                'categoryId',
                'subCategoryId',
                'unitId',
                'productId',
                'productName',
                'status',
                'basePrice',
                'averagePurchasePrice',
                'lastPurchasePrice',
                'reorderLevel',
            ])
            ->orderBy('productName');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        } elseif (Schema::hasColumn('products', 'status')) {
            $query->where('status', 'approved');
        }

        if ($request->filled('categoryId')) {
            $query->where('categoryId', $request->input('categoryId'));
        }

        if ($request->filled('subCategoryId')) {
            $query->where('subCategoryId', $request->input('subCategoryId'));
        }

        if ($request->filled('productId')) {
            $productKey = trim((string) $request->input('productId'));

            $query->where(function (Builder $match) use ($productKey) {
                $match->where('productId', $productKey);
                if (ctype_digit($productKey)) {
                    $match->orWhere('id', (int) $productKey);
                }
            });
        }

        if ($search !== '') {
            $query->where(function (Builder $builder) use ($operator, $search) {
                $term = '%' . $search . '%';

                $builder
                    ->where('productName', $operator, $term)
                    ->orWhere('productId', $operator, $term);
            });
        }

        return $query
            ->limit($limit)
            ->get()
            ->map(fn (Product $product) => [
                'id' => (int) $product->id,
                'categoryId' => $product->categoryId !== null ? (int) $product->categoryId : null,
                'subCategoryId' => $product->subCategoryId !== null ? (int) $product->subCategoryId : null,
                'productId' => $product->productId,
                'productName' => $product->productName,
                'status' => $product->status,
                'basePrice' => $product->basePrice !== null ? (float) $product->basePrice : null,
                'averagePurchasePrice' => $product->averagePurchasePrice !== null ? (float) $product->averagePurchasePrice : null,
                'lastPurchasePrice' => $product->lastPurchasePrice !== null ? (float) $product->lastPurchasePrice : null,
                'reorderLevel' => $product->reorderLevel !== null ? (float) $product->reorderLevel : null,
                'category' => $product->category ? [
                    'id' => (int) $product->category->id,
                    'name' => $product->category->name,
                ] : null,
                'subCategory' => $product->subCategory ? [
                    'id' => (int) $product->subCategory->id,
                    'categoryId' => $product->subCategory->categoryId !== null ? (int) $product->subCategory->categoryId : null,
                    'subCategoryName' => $product->subCategory->subCategoryName,
                ] : null,
                'unit' => $product->unit ? [
                    'id' => (int) $product->unit->id,
                    'name' => $product->unit->name,
                ] : null,
            ])
            ->values();
    }

    private function purchaseRequisitionItemWorkspaceStocks(Request $request)
    {
        if (!$request->filled('productId') || !$request->filled('sectorId')) {
            return collect();
        }

        return Stock::query()
            ->with([
                'product:id,productId,productName,unitId',
                'product.unit:id,name',
                'sector:id,name,salesPointName',
            ])
            ->where('productId', $request->input('productId'))
            ->where('sectorId', $request->input('sectorId'))
            // Only issuable (available-pool) rows — custody-backed stock is not issuable.
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->orderByDesc('updated_at')
            ->limit(12)
            ->get()
            ->map(fn (Stock $stock) => [
                'id' => (int) $stock->id,
                'productId' => $stock->productId !== null ? (int) $stock->productId : null,
                'productName' => $stock->product?->productName,
                'sku' => $stock->product?->productId,
                'sectorId' => $stock->sectorId !== null ? (int) $stock->sectorId : null,
                'sectorName' => $stock->sector?->name ?: $stock->sector?->salesPointName,
                'qty' => (float) ($stock->quantity ?? 0),
                'availableQty' => (float) ($stock->availableQty ?? 0),
                'reservedQty' => (float) ($stock->reservedQty ?? 0),
                'unitCost' => $stock->unitCost !== null ? (float) $stock->unitCost : 0,
                'totalValue' => $stock->totalValue !== null ? (float) $stock->totalValue : 0,
                'unit' => $stock->product?->unit?->name,
                'status' => $stock->status ?? 'available',
            ])
            ->values();
    }

    private function purchaseRequisitionItemWorkspaceLowStock(Request $request)
    {
        return StockAlert::query()
            ->with([
                'product:id,productId,productName',
                'sector:id,name,salesPointName',
            ])
            ->where('alertType', 'low_stock')
            ->when(
                $request->filled('sectorId'),
                fn (Builder $query) => $query->where('sectorId', $request->input('sectorId'))
            )
            ->whereIn('status', ['active', 'acknowledged'])
            ->orderByDesc('updated_at')
            ->limit(8)
            ->get()
            ->map(fn (StockAlert $alert) => [
                'id' => (int) $alert->id,
                'productId' => $alert->productId !== null ? (int) $alert->productId : null,
                'productName' => $alert->product?->productName,
                'sku' => $alert->product?->productId,
                'sectorId' => $alert->sectorId !== null ? (int) $alert->sectorId : null,
                'sectorName' => $alert->sector?->name ?: $alert->sector?->salesPointName,
                'currentQty' => $alert->currentQty !== null ? (float) $alert->currentQty : 0,
                'thresholdQty' => $alert->thresholdQty !== null ? (float) $alert->thresholdQty : 0,
                'reorderQty' => $alert->reorderQty !== null ? (float) $alert->reorderQty : 0,
                'severity' => $alert->severity ?? 'info',
                'status' => $alert->status,
            ])
            ->values();
    }

 private function attachAvailableSectorStocks($requests): void
    {
        $this->attachPriceReferences($requests);

        foreach ($requests as $pr) {
            $productIds = collect($pr->items ?? [])
                ->pluck('productId')
                ->filter()
                ->unique()
                ->values();

            if ($productIds->isEmpty() || !$pr->sectorId) {
                continue;
            }

            $stocks = Stock::query()
                ->with([
                    'sector:id,name,salesPointName',
                    'product:id,productId,productName,unitId',
                    'product.unit:id,name',
                ])
                ->whereIn('productId', $productIds)
                ->where('sectorId', $pr->sectorId) // IMPORTANT
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 0)
                ->get()
                ->groupBy('productId');

            foreach ($pr->items ?? [] as $item) {
                $itemStocks = $stocks->get($item->productId, collect());

                $item->setAttribute(
                    'availableSectorStocks',
                    $itemStocks
                        ->groupBy('sectorId')
                        ->map(function ($sectorRows) {
                            $first = $sectorRows->first();

                            return [
                                'sectorId' => (int) $first->sectorId,
                                'sectorName' => $first->sector?->name
                                    ?: $first->sector?->salesPointName
                                    ?: 'Unknown Sector',
                                'availableQty' => (float) $sectorRows->sum(
                                    fn ($stock) => (float) $stock->availableQty
                                ),
                                'unit' => $first->product?->unit?->name ?: '',
                            ];
                        })
                        ->values()
                        ->all()
                );
            }
        }
    }

    private function purchaseRequisitionItemWorkspaceRecentDemand(Request $request): array
    {
        if (!$request->filled('productId') || !$request->filled('sectorId')) {
            return [
                'items' => collect(),
                'meta' => [
                    'currentPage' => 1,
                    'perPage' => 0,
                    'total' => 0,
                    'lastPage' => 1,
                ],
            ];
        }

        $recentDemand = PurchaseRequisitionItem::query()
            ->join('purchase_requisitions', 'purchase_requisition_items.prId', '=', 'purchase_requisitions.id')
            ->leftJoin('products', 'purchase_requisition_items.productId', '=', 'products.id')
            ->leftJoin('departments', 'purchase_requisition_items.departmentId', '=', 'departments.id')
            ->leftJoin('sectors', 'purchase_requisitions.sectorId', '=', 'sectors.id')
            ->leftJoin('units', 'purchase_requisition_items.uomId', '=', 'units.id')
            ->select([
                'purchase_requisition_items.id',
                'purchase_requisition_items.prId as prId',
                'purchase_requisition_items.productId as productId',
                'purchase_requisition_items.requestedQty as requestedQty',
                'purchase_requisition_items.uomId as uomId',
                'units.name as uomName',
                'purchase_requisition_items.estimatedAmount as estimatedAmount',
                'purchase_requisitions.prNo as prNo',
                'purchase_requisitions.status as prStatus',
                'purchase_requisitions.companyId as companyId',
                'purchase_requisitions.sectorId as sectorId',
                'purchase_requisitions.prDate as prDate',
                'purchase_requisitions.created_at as prCreatedAt',
                'products.productId as productCode',
                'products.productName as productName',
                'departments.name as departmentName',
                'sectors.name as sectorName',
            ])
            ->where('purchase_requisition_items.productId', $request->input('productId'))
            ->where('purchase_requisitions.sectorId', $request->input('sectorId'))
            ->when(
                $request->filled('companyId'),
                fn (Builder $query) => $query->where('purchase_requisitions.companyId', $request->input('companyId'))
            )
            ->when(
                $request->filled('excludePrId'),
                fn (Builder $query) => $query->where('purchase_requisitions.id', '!=', $request->input('excludePrId'))
            )
            ->orderByDesc('purchase_requisitions.created_at')
            ->paginate(min(max((int) $request->input('recentDemandLimit', 8), 1), 25));

        return [
            'items' => $recentDemand->getCollection()->map(fn ($row) => [
                'id' => $row->id,
                'prId' => $row->prId,
                'prNo' => $row->prNo,
                'prStatus' => $row->prStatus,
                'companyId' => $row->companyId,
                'sectorId' => $row->sectorId,
                'sectorName' => $row->sectorName,
                'prDate' => $row->prDate,
                'productId' => $row->productId,
                'productCode' => $row->productCode,
                'productName' => $row->productName,
                'requestedQty' => (float) $row->requestedQty,
                'uomId' => $row->uomId ? (int) $row->uomId : null,
                'uomName' => $row->uomName,
                'unit' => $row->uomName,
                'estimatedAmount' => $row->estimatedAmount !== null ? (float) $row->estimatedAmount : null,
                'departmentName' => $row->departmentName,
                'createdAt' => $row->prCreatedAt,
            ])->values(),
            'meta' => $this->paginationMeta($recentDemand),
        ];
    }

    public function workspace(Request $request)
    {
        return response()->json([
            'data' => [
                'requestBrief' => [
                    'filters' => $this->purchaseRequisitionFormFilters(),
                ],
                'filters' => $this->purchaseRequisitionWorkspaceFilters(),
                'summary' => $this->purchaseRequisitionSummaryPayload($this->purchaseRequisitionListQuery($request, false)),
            ],
        ]);
    }

    public function itemWorkspace(Request $request)
    {
        $recentDemand = $this->purchaseRequisitionItemWorkspaceRecentDemand($request);

        return response()->json([
            'data' => [
                'products' => $this->purchaseRequisitionItemWorkspaceProducts($request),
                'productStocks' => $this->purchaseRequisitionItemWorkspaceStocks($request),
                'lowStockProducts' => $this->purchaseRequisitionItemWorkspaceLowStock($request),
                'recentDemand' => [
                    'items' => $recentDemand['items'],
                    'meta' => $recentDemand['meta'],
                ],
            ],
        ]);
    }

    public function index(Request $request)
    {
        \Log::info('PR search request', $request->all());
        $requests = $this->purchaseRequisitionListQuery($request)
            ->paginate($this->resolvePurchaseRequisitionPaginationLimit($request));

       $this->attachItemPreview($requests->getCollection());
        PurchaseRequisition::enrichProductRequestReferencesFor($requests->getCollection());
        $this->attachAvailableSectorStocks($requests->getCollection()); // add
        $this->attachManualQuotationCoverageIfRequested($request, $requests->getCollection());
        
        return response()->json([
            'success' => true,
            'data' => PurchaseRequisitionResource::collection($requests->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($requests),
            'summary' => array_merge(
                $this->purchaseRequisitionSummaryPayload($this->purchaseRequisitionListQuery($request, false)),
                ['categoryOverview' => $this->purchaseRequisitionCategoryOverview($request)]
            ),
        ], 200);
    }

    public function summary(Request $request)
    {
        return response()->json([
            'data' => $this->purchaseRequisitionSummaryPayload($this->purchaseRequisitionListQuery($request, false)),
        ]);
    }

    public function recentDemand(Request $request)
    {
        $validated = $request->validate([
            'productId' => 'required|exists:products,id',
            'sectorId' => 'required|exists:sectors,id',
            'companyId' => 'nullable|exists:companies,id',
            'excludePrId' => 'nullable|exists:purchase_requisitions,id',
        ]);

        $recentDemand = PurchaseRequisitionItem::query()
            ->join('purchase_requisitions', 'purchase_requisition_items.prId', '=', 'purchase_requisitions.id')
            ->leftJoin('products', 'purchase_requisition_items.productId', '=', 'products.id')
            ->leftJoin('departments', 'purchase_requisition_items.departmentId', '=', 'departments.id')
            ->leftJoin('sectors', 'purchase_requisitions.sectorId', '=', 'sectors.id')
            ->leftJoin('units', 'purchase_requisition_items.uomId', '=', 'units.id')
            ->select([
                'purchase_requisition_items.id',
                'purchase_requisition_items.prId as prId',
                'purchase_requisition_items.productId as productId',
                'purchase_requisition_items.requestedQty as requestedQty',
                'purchase_requisition_items.uomId as uomId',
                'units.name as uomName',
                'purchase_requisition_items.estimatedAmount as estimatedAmount',
                'purchase_requisition_items.created_at as createdAt',
                'purchase_requisitions.prNo as prNo',
                'purchase_requisitions.status as prStatus',
                'purchase_requisitions.companyId as companyId',
                'purchase_requisitions.sectorId as sectorId',
                'purchase_requisitions.prDate as prDate',
                'purchase_requisitions.created_at as prCreatedAt',
                'products.productId as productCode',
                'products.productName as productName',
                'departments.name as departmentName',
                'sectors.name as sectorName',
            ])
            ->where('purchase_requisition_items.productId', $validated['productId'])
            ->where('purchase_requisitions.sectorId', $validated['sectorId'])
            ->when(
                !empty($validated['companyId']),
                fn (Builder $query) => $query->where('purchase_requisitions.companyId', $validated['companyId'])
            )
            ->when(
                !empty($validated['excludePrId']),
                fn (Builder $query) => $query->where('purchase_requisitions.id', '!=', $validated['excludePrId'])
            )
            ->orderByDesc('purchase_requisitions.created_at')
            ->paginate($this->resolvePurchaseRequisitionPaginationLimit($request));

        return response()->json([
            'data' => $recentDemand->getCollection()->map(fn ($row) => [
                'id' => $row->id,
                'prId' => $row->prId,
                'prNo' => $row->prNo,
                'prStatus' => $row->prStatus,
                'companyId' => $row->companyId,
                'sectorId' => $row->sectorId,
                'sectorName' => $row->sectorName,
                'prDate' => $row->prDate,
                'productId' => $row->productId,
                'productCode' => $row->productCode,
                'productName' => $row->productName,
                'requestedQty' => (float) $row->requestedQty,
                'uomId' => $row->uomId ? (int) $row->uomId : null,
                'uomName' => $row->uomName,
                'unit' => $row->uomName,
                'estimatedAmount' => $row->estimatedAmount !== null ? (float) $row->estimatedAmount : null,
                'departmentName' => $row->departmentName,
                'createdAt' => $row->prCreatedAt,
            ])->values(),
            'meta' => $this->paginationMeta($recentDemand),
        ]);
    }

    public function store(StorePurchaseRequisitionRequest $request)
    {
        DB::beginTransaction();

        try {
            $validated = $request->validated();
            $items = $validated['items'] ?? [];
            unset($validated['items']);

            $validated['prNo'] = $this->purchaseRequisitionService->generatePrNo($validated['companyId']);
            $validated['createdBy'] = auth()->id();
            $validated['status'] = 'draft';

            $purchaseRequisition = $this->purchaseRequisitionService->create($validated, $items);

            UserActivity::create([
                'user_id' => auth()->id(),
                'module_name' => 'Purchase Requisition',
                'message' => "Created PR: {$purchaseRequisition->prNo}",
            ]);

            DB::commit();

            $purchaseRequisition->load([
                'company',
                'sector',
                'department',
                'project',
                'creator',
                'items.unit',
                'items.product',
                'items.product.unit',
                'items.product.subCategory',
                'items.department',
            ]);
            PurchaseRequisition::enrichProductRequestReferencesFor([$purchaseRequisition]);

            return response()->json([
                'message' => 'PR created successfully',
                'data' => new PurchaseRequisitionResource($purchaseRequisition),
            ], 200);
        } catch (\Exception $e) {
            DB::rollBack();

            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function show(Request $request, PurchaseRequisition $purchaseRequisition)
    {
        $purchaseRequisition->load([
            'company',
            'sector',
            'department',
            'project',
            'creator',
            'updater',
            'submitter',
            'approver',
            'items.unit',
            'items.product',
            'items.product.unit',
            'items.product.subCategory',
            'items.department',
            'approvals.assignedTo',
            'approvals.actedBy',
        ]);
        PurchaseRequisition::enrichProductRequestReferencesFor([$purchaseRequisition]);
        $this->attachManualQuotationCoverageIfRequested($request, $purchaseRequisition);
        $this->attachAvailableSectorStocks([$purchaseRequisition]);
        
        return new PurchaseRequisitionResource($purchaseRequisition);
    }

   public function update(UpdatePurchaseRequisitionRequest $request, PurchaseRequisition $purchaseRequisition)
    {
        if (!in_array($purchaseRequisition->status, ['draft', 'submitted'])) {
    return response()->json(['message' => 'Only draft or submitted PRs can be updated'], 422);
}

        DB::beginTransaction();
        try {
            $validated = $request->validated();
            $items = $validated['items'] ?? [];

            unset($validated['items']);

            $validated['updatedBy'] = auth()->id();

            $purchaseRequisition->update($validated);

            if (is_array($items)) {
                $purchaseRequisition->items()->delete();
                foreach ($items as $itemData) {
                    $this->purchaseRequisitionService->addItem($purchaseRequisition, $itemData);
                }
            }

            $this->purchaseRequisitionService->calculateTotals($purchaseRequisition);
            DB::commit();
            $purchaseRequisition->load([
                'company',
                'sector',
                'department',
                'project',
                'creator',
                'approver',
                'items.unit',
                'items.product',
                'items.product.unit',
                'items.preferredVendor',
                'productRequests',
                'approvals.assignedTo',
                'approvals.actedBy',
            ]);
            PurchaseRequisition::enrichProductRequestReferencesFor([$purchaseRequisition]);

            return response()->json([
                'message' => 'PR updated successfully',
                'data' => new PurchaseRequisitionResource($purchaseRequisition),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function destroy(PurchaseRequisition $purchaseRequisition)
    {
        if ($purchaseRequisition->status !== 'draft') {
            return response()->json(['message' => 'Cannot delete active PRs'], 422);
        }
        $purchaseRequisition->delete();
        return response()->json(['message' => 'PR deleted successfully'], 200);
    }


     /**
     * Get list of approved requests ready for conversion.
     */
    public function getConvertibleRequests()
    {
        $requests = ProductRequest::where('status', 'approved')
            ->with([
                'company',
                'sector',
                'creator',
                'items' => function($q) {
                    $q->where('status', 'pending')->with('product');
                },
            ])
            ->get();
        return response()->json(['data' => $requests]);
    }

    public function plannerDirectProducts(Request $request)
    {
        $validated = $request->validate([
            'sectorId' => 'required|integer|exists:sectors,id',
            'categoryId' => 'nullable|integer|exists:categories,id',
            'subCategoryId' => 'nullable|integer|exists:sub_categories,id',
            'childCategoryId' => 'nullable|integer|exists:child_categories,id',
            'productId' => 'nullable|integer|exists:products,id',
            'showLowStock' => 'nullable|boolean',
            'showOutOfStock' => 'nullable|boolean',
            'search' => 'nullable|string|max:255',
            'limit' => 'nullable|integer|min:1|max:100',
        ]);

        return response()->json([
            'data' => $this->purchaseRequisitionService->getPlannerDirectProducts($validated),
        ]);
    }

    public function plannerSnapshot(Request $request)
    {
        $validated = $request->validate([
            'referenceMainSectorId' => 'nullable|integer|exists:sectors,id',
            'includeInactive' => 'nullable|boolean',
        ]);

        $referenceMainSectorId = isset($validated['referenceMainSectorId'])
            ? (int) $validated['referenceMainSectorId']
            : null;
        $includeInactive = filter_var(
            $validated['includeInactive'] ?? false,
            FILTER_VALIDATE_BOOLEAN,
        );

        return response()->json([
            'data' => $this->purchaseRequisitionService->getPlanningSnapshot(
                $referenceMainSectorId,
                $includeInactive,
            ),
        ]);
    }

    public function processPlanner(ProcessPurchaseRequisitionPlanRequest $request)
    {
        try {
            $result = $this->purchaseRequisitionService->processPlanner($request->validated(), auth()->id());

            $requisitions = collect($result['requisitions'] ?? [])
                ->map(fn (PurchaseRequisition $pr) => $pr->load([
                    'company',
                    'sector',
                    'department',
                    'project',
                    'creator',
                    'approver',
                    'items.product',
                    'items.preferredVendor',
                    'productRequests',
                    'approvals.assignedTo',
                    'approvals.actedBy',
                ]));
            PurchaseRequisition::enrichProductRequestReferencesFor($requisitions);

            $createdRequisitionCount = (int) ($result['summary']['requisitionCount'] ?? 0)
                + (int) ($result['summary']['directRequisitionCount'] ?? 0);

            return response()->json([
                'message' => $createdRequisitionCount > 0
                    ? 'Purchase requisition planning processed successfully'
                    : 'Planning processed successfully without new purchase requisitions',
                'data' => [
                    'requisitions' => PurchaseRequisitionResource::collection($requisitions)->resolve($request),
                    'summary' => $result['summary'] ?? [],
                    'transfers' => $result['transfers'] ?? [],
                    'autoRequests' => $result['autoRequests'] ?? [],
                    'updatedRequests' => $result['updatedRequests'] ?? [],
                ],
            ], 201);
        } catch (ValidationException $exception) {
            throw $exception;
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be processed.', 400);
        }
    }

    // Status & Approval Actions

    public function submit(PurchaseRequisition $purchaseRequisition)
    {
        try {
            $this->purchaseRequisitionService->submit($purchaseRequisition);
            return response()->json(['message' => 'Submitted for approval']);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
        }
    }

    public function approve(ApprovePrRequest $request, PurchaseRequisition $purchaseRequisition)
    {
        try {
            $this->purchaseRequisitionService->approve($purchaseRequisition, auth()->id(), $request->validated('comments'));
            return response()->json(['message' => 'PR approved successfully']);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
        }
    }

    public function reject(RejectPrRequest $request, PurchaseRequisition $purchaseRequisition)
    {
        try {
            $this->purchaseRequisitionService->reject($purchaseRequisition, auth()->id(), $request->validated('reason'));
            return response()->json(['message' => 'PR rejected']);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
        }
    }

    public function cancel(PurchaseRequisition $purchaseRequisition)
    {
        $this->purchaseRequisitionService->cancel($purchaseRequisition);
        return response()->json(['message' => 'PR cancelled']);
    }

    public function pendingApprovals(Request $request)
    {
        $user = auth()->user();

        $requests = $this->purchaseRequisitionListQuery($request)
            ->whereHas('approvals', function (Builder $approvalQuery) use ($user) {
                $approvalQuery->where('status', 'pending');

                if (!($user?->isSuperAdmin || $user?->isAdmin)) {
                    $approvalQuery->where('assignedToUserId', $user?->id);
                }
            })
            ->paginate($this->resolvePurchaseRequisitionPaginationLimit($request));

        $this->attachItemPreview($requests->getCollection());
        PurchaseRequisition::enrichProductRequestReferencesFor($requests->getCollection());
        $this->attachAvailableSectorStocks($requests->getCollection()); // add this

        return response()->json([
            'data' => PurchaseRequisitionResource::collection($requests->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($requests),
        ]);
    }

    public function approvalHistory(PurchaseRequisition $purchaseRequisition)
    {
        return response()->json([
            'data' => RequestApprovalResource::collection(
                $purchaseRequisition->approvals()->with(['assignedTo', 'actedBy'])->get()
            ),
        ]);
    }

    // Item Management (Partial Updates)

    public function addItem(StorePurchaseRequisitionItemRequest $request, PurchaseRequisition $purchaseRequisition)
    {
        if ($response = $this->ensureDraftRequest($purchaseRequisition)) {
            return $response;
        }

        $item = $purchaseRequisition->items()->create($request->validated());
        $this->purchaseRequisitionService->updateTotalAmount($purchaseRequisition);
        return new PurchaseRequisitionItemResource($item->load(['product', 'department']));
    }

    public function updateItem(UpdatePurchaseRequisitionItemRequest $request, PurchaseRequisition $purchaseRequisition, PurchaseRequisitionItem $item)
    {
        if ($response = $this->ensureDraftRequest($purchaseRequisition)) {
            return $response;
        }

        if ($response = $this->ensureItemBelongsToRequest($purchaseRequisition, $item)) {
            return $response;
        }

        $item->update($request->validated());
        $this->purchaseRequisitionService->updateTotalAmount($purchaseRequisition);
        return new PurchaseRequisitionItemResource($item->load(['product', 'department']));
    }

    public function removeItem(PurchaseRequisition $purchaseRequisition, PurchaseRequisitionItem $item)
    {
        if ($response = $this->ensureDraftRequest($purchaseRequisition)) {
            return $response;
        }

        if ($response = $this->ensureItemBelongsToRequest($purchaseRequisition, $item)) {
            return $response;
        }

        $item->delete();
        $this->purchaseRequisitionService->updateTotalAmount($purchaseRequisition);
        return response()->json(['message' => 'Item removed']);
    }

    // Reports & Analytics

    public function analytics(Request $request)
    {
        $stats = DB::table('purchase_requisitions')
            ->select('status', DB::raw('count(*) as total'), DB::raw('sum(grandTotal) as total_value'))
            ->groupBy('status')
            ->get();

        return response()->json(['data' => $stats]);
    }

    public function pendingAging()
    {
        $aging = DB::table('purchase_requisitions')
            ->whereIn('status', ['pending_approval', 'pending_final_approval'])
            ->select('id', 'prNo', 'prDate', DB::raw('DATEDIFF(now(), created_at) as days_pending'))
            ->orderBy('days_pending', 'desc')
            ->get();

        return response()->json(['data' => $aging]);
    }

    public function export(Request $request)
    {
        return response()->json(['message' => 'Export initiated. Download will be available shortly.']);
    }

    public function print(PurchaseRequisition $purchaseRequisition)
    {
        $purchaseRequisition->load('items.product');
        $this->attachPriceReferences([$purchaseRequisition]);
        PurchaseRequisition::enrichProductRequestReferencesFor([$purchaseRequisition]);

        return response()->json([
            'company' => $purchaseRequisition->company,
            'request' => new PurchaseRequisitionResource($purchaseRequisition),
            'print_date' => now()->toDateTimeString()
        ]);
    }

    private function ensureDraftRequest(PurchaseRequisition $purchaseRequisition)
    {
        if ($purchaseRequisition->status === 'draft') {
            return null;
        }

        return response()->json([
            'message' => 'Only draft PRs can be modified',
        ], Response::HTTP_UNPROCESSABLE_ENTITY);
    }

    private function ensureItemBelongsToRequest(PurchaseRequisition $purchaseRequisition, PurchaseRequisitionItem $item)
    {
        if ((int) $item->prId === (int) $purchaseRequisition->id) {
            return null;
        }

        return response()->json([
            'message' => 'The selected item does not belong to this purchase requisition',
        ], Response::HTTP_NOT_FOUND);
    }

    public function updatePriority(Request $request, PurchaseRequisition $purchaseRequisition)
    {
        $validated = $request->validate([
            'priority' => 'required|in:low,medium,high,urgent',
            'prDate' => 'nullable|date',
        ]);

        try {
            $purchaseRequisition->update([
                'priority' => $validated['priority'],
                'prDate' => $validated['prDate'],
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'Purchase requisition updated successfully',
                'data' => $purchaseRequisition->fresh()
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Failed to update: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Adds lastPoPrice (latest PO unit price for the product) to every PR item.
     */
    private function attachPriceReferences($requests): void
    {
        foreach ($requests as $pr) {
            $productIds = collect($pr->items ?? [])
                ->pluck('productId')->filter()->unique()->values()->all();

            if ($productIds === []) {
                continue;
            }

            $lastPoQuery = DB::table('purchase_order_items as poi')
                ->join('purchase_orders as po', 'po.id', '=', 'poi.poId')
                ->whereIn('poi.productId', $productIds)
                ->whereNotIn('po.status', ['cancelled', 'rejected'])
                ->where('poi.unitPrice', '>', 0);

            if (Schema::hasColumn('purchase_orders', 'deleted_at')) {
                $lastPoQuery->whereNull('po.deleted_at');
            }

            // Postgres DISTINCT ON: the newest PO line per product
            $lastPoPrices = $lastPoQuery
                ->selectRaw('DISTINCT ON (poi."productId") poi."productId" as "productId", poi."unitPrice" as "unitPrice"')
                ->orderBy('poi.productId')
                ->orderByDesc('po.poDate')
                ->orderByDesc('po.id')
                ->get()
                ->pluck('unitPrice', 'productId');

            foreach ($pr->items ?? [] as $item) {
                $last = $lastPoPrices->get($item->productId);
                $item->setAttribute('lastPoPrice', $last !== null ? (float) $last : null);
            }
        }
    }
}