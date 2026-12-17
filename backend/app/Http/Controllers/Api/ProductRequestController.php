<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductRequestRequest;
use App\Http\Requests\UpdateProductRequestRequest;
use App\Http\Requests\StoreProductRequestItemRequest;
use App\Http\Requests\UpdateProductRequestItemRequest;
use App\Http\Requests\ApproveProductRequest;
use App\Http\Requests\RejectProductRequest;
use App\Http\Requests\UpdateProductRequestItemStatusRequest;
use App\Http\Resources\ProductRequestResource;
use App\Http\Resources\ProductRequestItemResource;
use App\Http\Resources\RequestApprovalResource;
use App\Models\Category;
use App\Models\Company;
use App\Models\Department;
use App\Models\Product;
use App\Models\ProductRequest;
use App\Models\ProductRequestItem;
use App\Models\Project;
use App\Models\MaterialIssue;
use App\Models\RequestApproval;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockAlert;
use App\Models\SubCategory;
use App\Models\Unit;
use App\Models\UserActivity;
use App\Services\ProductRequestService;
use App\Traits\UploadAble;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpFoundation\Response;

class ProductRequestController extends Controller
{
    use UploadAble;

    public function __construct(private ProductRequestService $productRequestService)
    {
    }


    private const VIEW_SECRET_PRODUCT_PERMISSION = 'product.view_secret_name';

private function canViewSecretProductName(): bool
{
    $user = auth()->user();

    if (!$user) {
        return false;
    }

    if (($user->isSuperAdmin ?? false) || ($user->isAdmin ?? false)) {
        return true;
    }

    if (method_exists($user, 'hasRolePermission')) {
        try {
            if ($user->hasRolePermission(self::VIEW_SECRET_PRODUCT_PERMISSION)) {
                return true;
            }
        } catch (\Throwable $e) {
            // fall through
        }
    }

    try {
        if ($user->can(self::VIEW_SECRET_PRODUCT_PERMISSION)) {
            return true;
        }
    } catch (\Throwable $e) {
        // fall through
    }

    return false;
}


private function maskSecretProductItems($items): void
{
    if (!$items) {
        return;
    }

    $canViewSecretName = $this->canViewSecretProductName();
    if ($canViewSecretName) {
        return;
    }

    $collection = $items instanceof \Illuminate\Support\Collection
        ? $items
        : collect($items);

    $collection->each(function ($item) {
        $product = $item->product ?? null;
        if ($product && (bool) ($product->isSecretCode ?? false)) {
            $product->setAttribute('productName', null);
            if ($product->offsetExists('shortName') || array_key_exists('shortName', $product->getAttributes())) {
                $product->setAttribute('shortName', null);
            }
        }
    });
}


    // Standard CRUD

    private function productRequestSearchOperator(): string
    {
        return DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
    }

    private function resolveProductRequestPaginationLimit(Request $request, int $default = 100): int
    {
        return max(100, $this->resolvePaginationLimit($request, $default, 500));
    }

    private function productRequestSortColumn(Request $request): string
    {
        return match ($request->input('sortBy')) {
            'requestNo' => 'requestNo',
            'requiredDate' => 'requiredDate',
            'priority' => 'priority',
            'status' => 'status',
            'totalAmount' => 'totalAmount',
            'updatedAt' => 'updated_at',
            default => 'created_at',
        };
    }

    private function productRequestSortDirection(Request $request): string
    {
        return strtolower((string) $request->input('sortDirection', 'desc')) === 'asc' ? 'asc' : 'desc';
    }

    private function applyProductRequestSearch(Builder $query, string $search): void
    {
        $operator = $this->productRequestSearchOperator();
        $term = '%' . trim($search) . '%';

        $query->where(function (Builder $builder) use ($operator, $term) {
            $builder
                ->where('requestNo', $operator, $term)
                ->orWhere('reason', $operator, $term)
                ->orWhere('justification', $operator, $term)
                ->orWhere('status', $operator, $term)
                ->orWhere('priority', $operator, $term)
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
                ->orWhereHas('department', fn (Builder $departmentQuery) => $departmentQuery->where('name', $operator, $term))
                ->orWhereHas('project', function (Builder $projectQuery) use ($operator, $term) {
                    $projectQuery
                        ->where('projectName', $operator, $term)
                        ->orWhere('projectCode', $operator, $term);
                })
                ->orWhereHas('creator', function (Builder $creatorQuery) use ($operator, $term) {
                    $creatorQuery
                        ->where('name', $operator, $term)
                        ->orWhere('username', $operator, $term);
                })
                ->orWhereHas('submitter', function (Builder $submitterQuery) use ($operator, $term) {
                    $submitterQuery
                        ->where('name', $operator, $term)
                        ->orWhere('username', $operator, $term);
                })
                ->orWhereHas('approver', function (Builder $approverQuery) use ($operator, $term) {
                    $approverQuery
                        ->where('name', $operator, $term)
                        ->orWhere('username', $operator, $term);
                })
                ->orWhereHas('items.product', function (Builder $productQuery) use ($operator, $term) {
                    $productQuery
                        ->where('productId', $operator, $term)
                        ->orWhere('productName', $operator, $term)
                        ->orWhere('secretCode', $operator, $term);
                });
        });
    }

    private function productRequestListQuery(Request $request, bool $withRelations = true): Builder
    {
        $query = ProductRequest::query()
            ->withCount('items');

        if ($withRelations) {
            $query
                ->with([
                    'company:id,nameEn,nameBn,image',
                    'sector:id,name,salesPointName,sectorType,isFarm',
                    'toSector:id,name,salesPointName,sectorType,isFarm',
                    'department:id,name',
                    'project:id,projectName,projectCode',
                    'creator:id,name,username',
                    'submitter:id,name,username',
                    'approver:id,name,username',
                ])
                ->addSelect([
                    'currentApprovalStep' => RequestApproval::query()
                        ->select('stepName')
                        ->whereColumn('requestId', 'product_requests.id')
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
                            'product:id,productId,productName,categoryId,subCategoryId,isSecretCode,secretCode',
                            'product.category:id,name',
                            'product.subCategory:id,subCategoryName',
                            'department:id,name',
                        ])
                        ->orderBy('id');
                },
            ]);
        }


        if ($request->filled('productId')) {
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('id', $request->input('productId')));
        }

        if ($request->filled('categoryId')) {
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('categoryId', $request->input('categoryId')));
        }

        if ($request->filled('subCategoryId')) {
            $query->whereHas('items.product', fn (Builder $productQuery) => $productQuery->where('subCategoryId', $request->input('subCategoryId')));
        }

        if ($request->filled('requestNo')) {
            $query->where('requestNo', $this->productRequestSearchOperator(), '%' . trim((string) $request->input('requestNo')) . '%');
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

    // Sector-tab filter (Product Request list "Central Firm" / "Engineering"
    // tabs): the frontend resolves the real sector ids for the active tab
    // (e.g. every sector whose name contains "Engineering") and sends them
    // here. This matches the request's TO sector — i.e. the sector the
    // request was routed to for fulfillment — not the requesting sector,
    // since that's the field the tabs are meant to filter by.
    if ($request->filled('toSectorIds')) {
        $toSectorIds = array_filter(
            array_map('intval', explode(',', (string) $request->input('toSectorIds'))),
        );

        if (!empty($toSectorIds)) {
            $query->whereIn('toSectorId', $toSectorIds);
        }
    }

        if ($request->filled('toSectorId')) { 
            $query->where('toSectorId', $request->input('toSectorId'));
        }

        if ($request->filled('departmentId')) {
            $query->where('departmentId', $request->input('departmentId'));
        }

        if ($request->filled('projectId')) {
            $query->where('projectId', $request->input('projectId'));
        }
        if ($request->boolean('excludeTransferred')) {
    $query->whereDoesntHave('stockTransfers');
}


if ($request->boolean('excludeIssued')) {
    $issuedRequestIds = MaterialIssue::query()
        ->where('status', '!=', 'cancelled')
        ->whereNotNull('requestIds')
        ->pluck('requestIds')
        ->flatMap(function ($ids) {
            // requestIds is stored as a JSON array string, e.g. "[9]"
            if (is_string($ids)) {
                $ids = json_decode($ids, true) ?? [];
            }
            return is_array($ids) ? $ids : [];
        })
        ->unique()
        ->values();

    if ($issuedRequestIds->isNotEmpty()) {
        $query->whereNotIn('id', $issuedRequestIds);
    }
}

// if ($request->boolean('excludeIssued')) {
//     $issuedRequestIds = MaterialIssue::query()
//         ->where('status', '!=', 'cancelled')
//         ->whereNotNull('requestIds')
//         ->pluck('requestIds')
//         ->flatten()
//         ->unique()
//         ->values();

//     if ($issuedRequestIds->isNotEmpty()) {
//         $query->whereNotIn('id', $issuedRequestIds);
//     }
// }


if ($request->has('status')) {
    $statuses = $request->input('status');

    if (is_string($statuses)) {
        $statuses = explode(',', $statuses);
    }

    $query->where(function($q) use ($statuses) {
        // 1. Match if the Parent Request matches the dropdown status strings
        $q->whereIn('status', $statuses)
        
        // 2. OR match if any individual item lines match the dropdown status strings
          ->orWhereHas('items', function($itemQuery) use ($statuses) {
              $itemQuery->whereIn('status', array_merge($statuses, ['partial_transfer', 'partial_purchase', 'transfer']));
          });
    });
}



//         if ($request->has('status')) {

// $statuses = $request->input('status');

// // If sent as comma-separated string
// if (is_string($statuses)) {
//     $statuses = explode(',', $statuses);
// }

// // Multiple statuses
// if (is_array($statuses)) {
//     $query->whereIn('status', $statuses);
// } else {
//     // Single status
//     $query->where('status', $statuses);
// }

// }


        if ($request->filled('priority')) {
            $query->where('priority', $request->input('priority'));
        }

        if ($request->filled('search')) {
            $this->applyProductRequestSearch($query, (string) $request->input('search'));
        }

        $dateRangeType = strtolower((string) $request->input('dateRangeType', 'required'));
        $dateColumn = $dateRangeType === 'created' ? 'created_at' : 'requiredDate';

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

        return $query->orderBy($this->productRequestSortColumn($request), $this->productRequestSortDirection($request));
    }

    private function attachItemPreview($requests): void
    {
        if ($requests->isEmpty()) {
            return;
        }

        $hasLoadedItems = $requests->every(fn (ProductRequest $productRequest) => $productRequest->relationLoaded('items'));

        if ($hasLoadedItems) {
            foreach ($requests as $productRequest) {
                $requestItems = $productRequest->items ?? collect();
                $preview = $requestItems
                    ->take(3)
                    ->map(fn (ProductRequestItem $item) => [
                        'productId' => $item->product?->productId,
                        'productName' => $item->product?->productName,
                        'isSecretCode' => (bool) ($item->product?->isSecretCode ?? false),
                        'secretCode' => $item->product?->secretCode,
                    ])
                    ->values()
                    ->all();

                $productRequest->setAttribute('itemPreview', $preview);
                $productRequest->setAttribute('itemPreviewOverflow', max($requestItems->count() - count($preview), 0));
            }

            return;
        }

        $itemsByRequest = ProductRequestItem::query()
            ->with('product:id,productId,productName,isSecretCode,secretCode')
            ->whereIn('requestId', $requests->pluck('id')->all())
            ->orderBy('id')
            ->get(['id', 'requestId', 'productId'])
            ->groupBy('requestId');

        foreach ($requests as $productRequest) {
            $requestItems = $itemsByRequest->get($productRequest->id, collect());
            $preview = $requestItems
                ->take(3)
                ->map(fn (ProductRequestItem $item) => [
                    'productId' => $item->product?->productId,
                    'productName' => $item->product?->productName,
                    'isSecretCode' => (bool) ($item->product?->isSecretCode ?? false),
                    'secretCode' => $item->product?->secretCode,
                ])
                ->values()
                ->all();

            $productRequest->setAttribute('itemPreview', $preview);
            $productRequest->setAttribute('itemPreviewOverflow', max($requestItems->count() - count($preview), 0));
        }
    }

    private function productRequestSummaryPayload(Builder $baseQuery): array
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
        $totalEstimatedAmount = (float) (clone $baseQuery)->reorder()->sum('totalAmount');
        $urgentCount = (clone $baseQuery)->reorder()->where('priority', 'urgent')->count();
        $overdueCount = (clone $baseQuery)
            ->reorder()
            ->whereNotIn('status', ['approved', 'rejected', 'cancelled'])
            ->whereDate('requiredDate', '<', now()->toDateString())
            ->count();
        $recentRequests = (clone $baseQuery)
            ->reorder('created_at', 'desc')
            ->limit(5)
            ->get(['id', 'requestNo', 'status', 'priority', 'requiredDate']);

        return [
            'totalMatchingRows' => (int) $totalMatchingRows,
            'totalEstimatedAmount' => $totalEstimatedAmount,
            'statusCounts' => $statusCounts,
            'priorityCounts' => $priorityCounts,
            'urgentCount' => (int) $urgentCount,
            'overdueCount' => (int) $overdueCount,
            'recentRequests' => $recentRequests->map(fn (ProductRequest $productRequest) => [
                'id' => $productRequest->id,
                'requestNo' => $productRequest->requestNo,
                'status' => $productRequest->status,
                'priority' => $productRequest->priority,
                'requiredDate' => $productRequest->requiredDate,
            ])->values(),
        ];
    }

    private function productRequestWorkspaceFilters(): array
    {
        $companies = ProductRequest::query()
            ->join('companies', 'product_requests.companyId', '=', 'companies.id')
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

        $sectors = ProductRequest::query()
            ->join('sectors', 'product_requests.sectorId', '=', 'sectors.id')
            ->select(
                'sectors.id',
                'product_requests.companyId',
                'sectors.name',
                'sectors.salesPointName',
                'sectors.sectorType',
                'sectors.storeType',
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
                'storeType' => $sector->storeType,
                'isFarm' => (bool) $sector->isFarm,
            ])
            ->values();

        $itemFilterQuery = ProductRequestItem::query()
            ->join('product_requests', 'product_request_items.requestId', '=', 'product_requests.id')
            ->join('products', 'product_request_items.productId', '=', 'products.id')
            ->whereNull('product_requests.deleted_at');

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
                'products.productName',
                'products.isSecretCode',
                'products.secretCode'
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
                'isSecretCode' => (bool) ($product->isSecretCode ?? false),
                'secretCode' => $product->secretCode,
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

    private function productRequestFormFilters(): array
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
            // sector status added to filter out inactive sectors from the form filters

        $sectors = Sector::query()
            ->select('id', 'companyId', 'name', 'status','salesPointName', 'sectorType','storeType', 'isFarm')
            ->orderBy('name')
            ->orderBy('salesPointName')
            ->get()
            ->map(fn (Sector $sector) => [
                'id' => (int) $sector->id,
                'companyId' => $sector->companyId !== null ? (int) $sector->companyId : null,
                'name' => $sector->name,
                'status' => $sector->status,
                'salesPointName' => $sector->salesPointName,
                'sectorType' => $sector->sectorType,
                'storeType' => $sector->storeType,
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

        $categories = Category::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn (Category $category) => [
                'id' => (int) $category->id,
                'name' => $category->name,
            ])
            ->values();

        $subCategories = SubCategory::query()
            ->select('id', 'categoryId', 'subCategoryName')
            ->orderBy('subCategoryName')
            ->get()
            ->map(fn (SubCategory $subCategory) => [
                'id' => (int) $subCategory->id,
                'categoryId' => $subCategory->categoryId !== null ? (int) $subCategory->categoryId : null,
                'subCategoryName' => $subCategory->subCategoryName,
            ])
            ->values();

        return [
            'companies' => $companies,
            'sectors' => $sectors,
            'departments' => $departments,
            'projects' => $projects,
            'units' => $units,
            'categories' => $categories,
            'subCategories' => $subCategories,
        ];
    }

    private function productRequestItemWorkspaceProducts(Request $request)
    {
        $limit = min(max((int) $request->input('limit', 50), 1), 100);
        $search = trim((string) $request->input('search', ''));
        $operator = $this->productRequestSearchOperator();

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
                'isSecretCode',
                'secretCode',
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
            $query->where('id', $request->input('productId'));
        }

        if ($search !== '') {
            $query->where(function (Builder $builder) use ($operator, $search) {
                $term = '%' . $search . '%';

                $builder
                    ->where('productName', $operator, $term)
                    ->orWhere('productId', $operator, $term)
                    ->orWhere('secretCode', $operator, $term);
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
                'isSecretCode' => (bool) ($product->isSecretCode ?? false),
                'secretCode' => $product->secretCode,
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

    private function productRequestItemWorkspaceStocks(Request $request)
    {
        if (!$request->filled('productId') || !$request->filled('sectorId')) {
            return collect();
        }

        return Stock::query()
            ->with([
                'product:id,productId,productName,unitId,isSecretCode,secretCode',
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
                'isSecretCode' => (bool) ($stock->product?->isSecretCode ?? false),
                'secretCode' => $stock->product?->secretCode,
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

    private function productRequestItemWorkspaceLowStock(Request $request)
    {
        return StockAlert::query()
            ->with([
                'product:id,productId,productName,isSecretCode,secretCode',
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
                'isSecretCode' => (bool) ($alert->product?->isSecretCode ?? false),
                'secretCode' => $alert->product?->secretCode,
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

    private function productRequestItemWorkspaceRecentDemand(Request $request): array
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

        $recentDemand = ProductRequestItem::query()
            ->join('product_requests', 'product_request_items.requestId', '=', 'product_requests.id')
            ->leftJoin('products', 'product_request_items.productId', '=', 'products.id')
            ->leftJoin('departments', 'product_request_items.departmentId', '=', 'departments.id')
            ->leftJoin('sectors', 'product_requests.sectorId', '=', 'sectors.id')
            ->leftJoin('units', 'product_request_items.uomId', '=', 'units.id')
            ->select([
                'product_request_items.id',
                'product_request_items.requestId as requestId',
                'product_request_items.productId as productId',
                'product_request_items.requestedQty as requestedQty',
                'product_request_items.uomId as uomId',
                'units.name as uomName',
                'product_request_items.estimatedAmount as estimatedAmount',
                'product_requests.requestNo as requestNo',
                'product_requests.status as requestStatus',
                'product_requests.companyId as companyId',
                'product_requests.sectorId as sectorId',
                'product_requests.requiredDate as requiredDate',
                'product_requests.created_at as requestCreatedAt',
                'products.productId as productCode',
                'products.productName as productName',
                'products.isSecretCode as isSecretCode',
                'products.secretCode as secretCode',
                'departments.name as departmentName',
                'sectors.name as sectorName',
            ])
            ->where('product_request_items.productId', $request->input('productId'))
            ->where('product_requests.sectorId', $request->input('sectorId'))
            ->when(
                $request->filled('companyId'),
                fn (Builder $query) => $query->where('product_requests.companyId', $request->input('companyId'))
            )
            ->when(
                $request->filled('excludeRequestId'),
                fn (Builder $query) => $query->where('product_requests.id', '!=', $request->input('excludeRequestId'))
            )
            ->orderByDesc('product_requests.created_at')
            ->paginate(min(max((int) $request->input('recentDemandLimit', 8), 1), 25));

        return [
            'items' => $recentDemand->getCollection()->map(fn ($row) => [
                'id' => $row->id,
                'requestId' => $row->requestId,
                'requestNo' => $row->requestNo,
                'requestStatus' => $row->requestStatus,
                'companyId' => $row->companyId,
                'sectorId' => $row->sectorId,
                'sectorName' => $row->sectorName,
                'requiredDate' => $row->requiredDate,
                'productId' => $row->productId,
                'productCode' => $row->productCode,
                'productName' => $row->productName,
                'isSecretCode' => (bool) ($row->isSecretCode ?? false),
                'secretCode' => $row->secretCode,
                'requestedQty' => (float) $row->requestedQty,
                'uomId' => $row->uomId ? (int) $row->uomId : null,
                'uomName' => $row->uomName,
                'unit' => $row->uomName,
                'estimatedAmount' => $row->estimatedAmount !== null ? (float) $row->estimatedAmount : null,
                'departmentName' => $row->departmentName,
                'createdAt' => $row->requestCreatedAt,
            ])->values(),
            'meta' => $this->paginationMeta($recentDemand),
        ];
    }

    public function workspace(Request $request)
    {
        return response()->json([
            'data' => [
                'requestBrief' => [
                    'filters' => $this->productRequestFormFilters(),
                ],
                'filters' => $this->productRequestWorkspaceFilters(),
                'summary' => $this->productRequestSummaryPayload($this->productRequestListQuery($request, false)),
            ],
        ]);
    }

    public function requestBrief(Request $request)
    {
        return response()->json([
            'data' => [
                'filters' => $this->productRequestFormFilters(),
            ],
        ]);
    }

    // request item status update

public function updateItemStatus(UpdateProductRequestItemStatusRequest $request, ProductRequest $productRequest, ProductRequestItem $item)
{
    if ($response = $this->ensureItemBelongsToRequest($productRequest, $item)) {
        return $response;
    }

    if ($response = $this->ensureRequestIsApproved($productRequest)) {
        return $response;
    }

    $item->updateStatus($request->validated('status'));

    return new ProductRequestItemResource($item->fresh(['product', 'department']));
}



private function ensureRequestIsApproved(ProductRequest $productRequest)
{
    if ($productRequest->status === 'approved') {
        return null;
    }

    return response()->json([
        'message' => 'Item status can only be updated after the request has been approved.',
    ], Response::HTTP_UNPROCESSABLE_ENTITY);
}

    public function itemWorkspace(Request $request)
    {
        $recentDemand = $this->productRequestItemWorkspaceRecentDemand($request);

        return response()->json([
            'data' => [
                'products' => $this->productRequestItemWorkspaceProducts($request),
                'productStocks' => $this->productRequestItemWorkspaceStocks($request),
                'lowStockProducts' => $this->productRequestItemWorkspaceLowStock($request),
                'recentDemand' => [
                    'items' => $recentDemand['items'],
                    'meta' => $recentDemand['meta'],
                ],
            ],
        ]);
    }


    public function index(Request $request)
    {

         $requests = $this->productRequestListQuery($request)
        ->paginate($this->resolveProductRequestPaginationLimit($request));

    foreach ($requests->getCollection() as $productRequest) {
        if ($productRequest->relationLoaded('items')) {
            $this->maskSecretProductItems($productRequest->items);
        }
    }

    $this->attachItemPreview($requests->getCollection());

        // $requests = $this->productRequestListQuery($request)
        //     ->paginate($this->resolveProductRequestPaginationLimit($request));

        // $this->attachItemPreview($requests->getCollection());

        return response()->json([
            'success' => true,
            'data' => ProductRequestResource::collection($requests->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($requests),
            'summary' => $this->productRequestSummaryPayload($this->productRequestListQuery($request, false)),
        ], 200);
    }

    public function summary(Request $request)
    {
        return response()->json([
            'data' => $this->productRequestSummaryPayload($this->productRequestListQuery($request, false)),
        ]);
    }

    public function recentDemand(Request $request)
    {
        $validated = $request->validate([
            'productId' => 'required|exists:products,id',
            'sectorId' => 'required|exists:sectors,id',
            'companyId' => 'nullable|exists:companies,id',
            'excludeRequestId' => 'nullable|exists:product_requests,id',
        ]);

        $recentDemand = ProductRequestItem::query()
            ->join('product_requests', 'product_request_items.requestId', '=', 'product_requests.id')
            ->leftJoin('products', 'product_request_items.productId', '=', 'products.id')
            ->leftJoin('departments', 'product_request_items.departmentId', '=', 'departments.id')
            ->leftJoin('sectors', 'product_requests.sectorId', '=', 'sectors.id')
            ->leftJoin('units', 'product_request_items.uomId', '=', 'units.id')
            ->select([
                'product_request_items.id',
                'product_request_items.requestId as requestId',
                'product_request_items.productId as productId',
                'product_request_items.requestedQty as requestedQty',
                'product_request_items.uomId as uomId',
                'units.name as uomName',
                'product_request_items.estimatedAmount as estimatedAmount',
                'product_request_items.created_at as createdAt',
                'product_requests.requestNo as requestNo',
                'product_requests.status as requestStatus',
                'product_requests.companyId as companyId',
                'product_requests.sectorId as sectorId',
                'product_requests.requiredDate as requiredDate',
                'product_requests.created_at as requestCreatedAt',
                'products.productId as productCode',
                'products.productName as productName',
                'products.isSecretCode as isSecretCode',
                'products.secretCode as secretCode',
                'departments.name as departmentName',
                'sectors.name as sectorName',
            ])
            ->where('product_request_items.productId', $validated['productId'])
            ->where('product_requests.sectorId', $validated['sectorId'])
            ->when(
                !empty($validated['companyId']),
                fn (Builder $query) => $query->where('product_requests.companyId', $validated['companyId'])
            )
            ->when(
                !empty($validated['excludeRequestId']),
                fn (Builder $query) => $query->where('product_requests.id', '!=', $validated['excludeRequestId'])
            )
            ->orderByDesc('product_requests.created_at')
            ->paginate($this->resolveProductRequestPaginationLimit($request));

        return response()->json([
            'data' => $recentDemand->getCollection()->map(fn ($row) => [
                'id' => $row->id,
                'requestId' => $row->requestId,
                'requestNo' => $row->requestNo,
                'requestStatus' => $row->requestStatus,
                'companyId' => $row->companyId,
                'sectorId' => $row->sectorId,
                'sectorName' => $row->sectorName,
                'requiredDate' => $row->requiredDate,
                'productId' => $row->productId,
                'productCode' => $row->productCode,
                'productName' => $row->productName,
                'isSecretCode' => (bool) ($row->isSecretCode ?? false),
                'secretCode' => $row->secretCode,
                'requestedQty' => (float) $row->requestedQty,
                'uomId' => $row->uomId ? (int) $row->uomId : null,
                'uomName' => $row->uomName,
                'unit' => $row->uomName,
                'estimatedAmount' => $row->estimatedAmount !== null ? (float) $row->estimatedAmount : null,
                'departmentName' => $row->departmentName,
                'createdAt' => $row->requestCreatedAt,
            ])->values(),
            'meta' => $this->paginationMeta($recentDemand),
        ]);
    }

    // public function store(StoreProductRequestRequest $request)
    // {
    //     DB::beginTransaction();

    //     try {
    //         $validated = $request->validated();
    //         $validated['createdBy'] = auth()->id();
    //         $validated['status'] = 'draft';
    //         $maxAttempts = 3;
    //         $attempt = 0;

    //         while (true) {
    //             try {
    //                 $validated['requestNo'] = $this->productRequestService->generateRequestNo();
    //                 $productRequest = $this->productRequestService->create($validated);
    //                 break;
    //             } catch (\Throwable $exception) {
    //                 $attempt++;

    //                 if ($attempt < $maxAttempts && $this->isRequestNoUniqueViolation($exception)) {
    //                     continue;
    //                 }

    //                 throw $exception;
    //             }
    //         }

    //         UserActivity::create([
    //             'user_id' => auth()->id(),
    //             'module_name' => 'Product Request',
    //             'message' => "Created Request: {$productRequest->requestNo}",
    //         ]);

    //         DB::commit();

    //         return response()->json([
    //             'message' => 'Request created successfully',
    //             'data' => new ProductRequestResource($productRequest->load($this->productRequestDetailRelations())),
    //         ], 200);
    //     } catch (\Exception $e) {
    //         DB::rollBack();

    //         return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    //     }
    // }

    public function show(ProductRequest $productRequest)

    {

     $productRequest->load($this->productRequestDetailRelations());
    $this->maskSecretProductItems($productRequest->items);

    return new ProductRequestResource($productRequest);
        // return new ProductRequestResource($productRequest->load($this->productRequestDetailRelations()));
    }

    // public function uploadItemImage(Request $request)
    // {
    //     $user = $request->user() ?? auth()->user();

    //     if (! $user) {
    //         return response()->json(['message' => 'Unauthenticated.'], 401);
    //     }

    //     if (! $user->isSuperAdmin) {
    //         $granted = $user->rolePermissionNames();
    //         $canUpload = in_array('product_request.create', $granted, true)
    //             || in_array('product_request.update', $granted, true);

    //         if (! $canUpload) {
    //             return response()->json(['message' => 'You do not have permission to upload item images.'], 403);
    //         }
    //     }

    //     $validated = $request->validate([
    //         // 'image' => 'required|image|mimes:jpeg,png,jpg,webp|max:5120',
    //         // 'image' => 'required|image|mimes:jpeg,png,jpg,webp',
    //         'multiImage' => 'required|array|max:2',
    //         'multiImage.*' => 'required|image|mimes:jpeg,png,jpg,webp',
    //     ]);

    //     try {
    //         $folder = config('imagepath.product_request_item');

    //         $paths = [];
    //         $urls = [];

    //         foreach ($validated['multiImage'] as $image) {
    //             $path = $this->uploadOne($image, 400, 400, $folder, false, 75);

    //             $paths[] = $path;
    //             $urls[] = rtrim($request->root(), '/') . '/'
    //                 . ltrim(trim($folder, '/') . $path, '/');
    //         }

    //         return response()->json([
    //             'message' => 'Images uploaded successfully',
    //             'data' => [
    //                 'paths' => $paths,
    //                 'imageUrls' => $urls,
    //             ],
    //         ]);
    //     } catch (\Throwable $exception) {
    //         Log::error('Product request item image upload failed', [
    //             'message' => $exception->getMessage(),
    //         ]);

    //         return response()->json([
    //             'message' => 'Unable to save product image. Please contact support if this continues.',
    //             'error' => $exception->getMessage(),
    //         ], 422);
    //     }
    // }

    public function uploadItemImage(Request $request)
{
    $user = $request->user() ?? auth()->user();

    if (! $user) {
        return response()->json(['message' => 'Unauthenticated.'], 401);
    }

    if (! $user->isSuperAdmin) {
        $granted = $user->rolePermissionNames();
        $canUpload = in_array('product_request.create', $granted, true)
            || in_array('product_request.update', $granted, true);

        if (! $canUpload) {
            return response()->json(['message' => 'You do not have permission to upload item images.'], 403);
        }
    }

    foreach ($request->file('multiImage', []) as $index => $uploaded) {
        if ($uploaded && ! $uploaded->isValid()) {
            $phpMessage = $uploaded->getErrorMessage();

            return response()->json([
                'message' => "Image ".($index + 1)." failed to upload: {$phpMessage}",
                'error' => $phpMessage,
            ], 422);
        }
    }

    $validated = $request->validate([
        'multiImage'   => 'required|array|max:2',
        'multiImage.*' => 'required|image|mimes:jpeg,png,jpg,webp|max:10240',
    ], [
        'multiImage.required' => 'At least one product image is required.',
        'multiImage.max' => 'You may upload at most 2 images per request.',
        'multiImage.*.required' => 'Each image file is required.',
        'multiImage.*.image' => 'Each file must be a valid image (JPEG, PNG, or WebP).',
        'multiImage.*.mimes' => 'Each image must be JPEG, PNG, or WebP.',
        'multiImage.*.max' => 'Each image may not be greater than 10 MB.',
        'multiImage.*.uploaded' => 'An image failed to upload. It may exceed the server size limit or the connection timed out. Try a smaller image.',
    ]);

    try {
        $folder = config('imagepath.product_request_item');

        $paths = [];
        $urls  = [];

        foreach ($validated['multiImage'] as $image) {
            $path    = $this->uploadOne($image, 400, 400, $folder, false, 75);
            $paths[] = $path;
            $urls[]  = rtrim($request->root(), '/') . '/'
                . ltrim(trim($folder, '/') . $path, '/');
        }

        return response()->json([
            'message' => 'Images uploaded successfully',
            'data'    => [
                'paths'     => $paths,
                'imageUrls' => $urls,
            ],
        ]);
    } catch (\Throwable $exception) {
        Log::error('Product request item image upload failed', [
            'message' => $exception->getMessage(),
        ]);

        // A disk/permission/GD failure is not a validation problem: say so,
        // and keep the raw detail in the log only.
        if ($exception instanceof \App\Support\StorageWriteFailedException
            || $exception instanceof \App\Support\StorageUnlinkedException) {
            return \App\Support\ApiError::storage($exception);
        }

        if ($exception instanceof \App\Support\ImageEngineUnavailableException) {
            return \App\Support\ApiError::from(
                $exception,
                \App\Support\ApiError::IMAGE_ENGINE_UNAVAILABLE,
                'The server could not process the image. Please contact support.'
            );
        }

        return \App\Support\ApiError::from(
            $exception,
            \App\Support\ApiError::IMAGE_ENGINE_UNAVAILABLE,
            'Unable to save the product image. Please contact support if this continues.'
        );
    }
}

    private function cleanupOrphanedItemImages(array $oldImages, array $newImages): void
    {
        $folder = config('imagepath.product_request_item');
        $orphaned = array_diff($oldImages, $newImages);

        foreach ($orphaned as $filename) {
            $stillReferenced = ProductRequestItem::query()
                ->where('image', $filename)
                ->exists();

            if (! $stillReferenced) {
                $this->deleteOne($folder, $filename);
            }
        }
    }

    // public function update(UpdateProductRequestRequest $request, ProductRequest $productRequest)
    // {
    //     if ($productRequest->status !== 'draft') {
    //         return response()->json(['message' => 'Only draft requests can be updated'], 422);
    //     }

    //     DB::beginTransaction();

    //     try {
    //         $validated = $request->validated();
    //         $items = $validated['items'] ?? null;

    //         unset($validated['items']);

    //         if (empty($validated['requestNo'])) {
    //             $validated['requestNo'] = $productRequest->requestNo;
    //         }

    //         $validated['updatedBy'] = auth()->id();

    //         $productRequest->update($validated);

    //         if (is_array($items)) {
    //             // $oldImages = $productRequest->items()
    //             //     ->whereNotNull('image')
    //             //     ->pluck('image')
    //             //     ->filter()
    //             //     ->all();

    //             $oldImages = $productRequest->items
    //                 ->flatMap(function ($item) {
    //                     return $item->multiImage ?? [];
    //                 })
    //                 ->filter()
    //                 ->values()
    //                 ->all();

    //             // $newImages = collect($items)->pluck('image')->filter()->all();
    //             $newImages = collect($items)
    //                 ->flatMap(function ($item) {
    //                     return $item['multiImage'] ?? [];
    //                 })
    //                 ->filter()
    //                 ->values()
    //                 ->all();

    //             $productRequest->items()->delete();

    //             foreach ($items as $itemData) {
    //                 $productRequest->items()->create($itemData);
    //             }

    //             $this->cleanupOrphanedItemImages($oldImages, $newImages);
    //         }

    //         $this->productRequestService->updateTotalAmount($productRequest);
    //         DB::commit();

    //         return response()->json([
    //             'message' => 'Updated successfully',
    //             'data' => new ProductRequestResource($productRequest->load($this->productRequestDetailRelations())),
    //         ]);
    //     } catch (\Exception $e) {
    //         DB::rollBack();
    //         return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    //     }
    // }


    public function update(UpdateProductRequestRequest $request, ProductRequest $productRequest)
    {
        if ($productRequest->status !== 'draft') {
            return response()->json(['message' => 'Only draft requests can be updated'], 422);
        }

        DB::beginTransaction();

        try {
            $validated = $request->validated();
            $items = $validated['items'] ?? null;

            unset($validated['items']);

            if (empty($validated['requestNo'])) {
                $validated['requestNo'] = $productRequest->requestNo;
            }

            $validated['updatedBy'] = auth()->id();

            $productRequest->update($validated);

            if (is_array($items)) {
                $oldImages = $productRequest->items
                    ->flatMap(function ($item) {
                        return $item->multiImage ?? [];
                    })
                    ->filter()
                    ->values()
                    ->all();

                $newImages = collect($items)
                    ->flatMap(function ($item) {
                        return $item['multiImage'] ?? $item['multiImage'] ?? [];
                    })
                    ->filter()
                    ->values()
                    ->all();

                $productRequest->items()->delete();

                foreach ($items as $itemData) {
                    if (isset($itemData['multiImage'])) {
                        $itemData['multiImage'] = $itemData['multiImage'];
                    }

                    // Add withSample
                    $itemData['withSample'] = filter_var(
                        $itemData['withSample'] ?? false,
                        FILTER_VALIDATE_BOOLEAN
                    );

                    $productRequest->items()->create($itemData);
                }

                $this->cleanupOrphanedItemImages($oldImages, $newImages);
            }

            $this->productRequestService->updateTotalAmount($productRequest);
            DB::commit();

            return response()->json([
                'message' => 'Updated successfully',
                'data' => new ProductRequestResource($productRequest->load($this->productRequestDetailRelations())),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function store(StoreProductRequestRequest $request)
    {
        DB::beginTransaction();

        try {
            $validated = $request->validated();
            $validated['createdBy'] = auth()->id();
            $validated['status'] = 'draft';
            $maxAttempts = 3;
            $attempt = 0;

            
          if (isset($validated['items']) && is_array($validated['items'])) {
    foreach ($validated['items'] as &$itemData) {
        if (isset($itemData['multiImage'])) {
            $itemData['multiImage'] = $itemData['multiImage'];
        }

        // Add withSample
        $itemData['withSample'] = filter_var(
            $itemData['withSample'] ?? false,
            FILTER_VALIDATE_BOOLEAN
        );
    }

    unset($itemData);
}

            while (true) {
                try {
                    // Each attempt runs in its own nested transaction (Postgres
                    // savepoint, since we're already inside the outer
                    // beginTransaction()). This matters for retries: without
                    // it, a unique constraint violation on create() marks the
                    // *entire* outer transaction as aborted at the database
                    // level, and the next loop iteration's generateRequestNo()
                    // call would itself fail with "current transaction is
                    // aborted, commands ignored until end of transaction
                    // block" instead of getting a clean retry.
                    DB::transaction(function () use (&$validated, &$productRequest) {
                        $validated['requestNo'] = $this->productRequestService->generateRequestNo();
                        $productRequest = $this->productRequestService->create($validated);
                    });
                    break;
                } catch (\Throwable $exception) {
                    $attempt++;

                    if ($attempt < $maxAttempts && $this->isRequestNoUniqueViolation($exception)) {
                        continue;
                    }

                    throw $exception;
                }
            }

            UserActivity::create([
                'user_id' => auth()->id(),
                'module_name' => 'Product Request',
                'message' => "Created Request: {$productRequest->requestNo}",
            ]);

            DB::commit();

            return response()->json([
                'message' => 'Request created successfully',
                'data' => new ProductRequestResource($productRequest->load($this->productRequestDetailRelations())),
            ], 200);
        } catch (\Exception $e) {
            DB::rollBack();

            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }
    public function destroy(ProductRequest $productRequest)
    {
        if ($productRequest->status !== 'draft') {
            return response()->json(['message' => 'Cannot delete active requests'], 422);
        }
        $productRequest->delete();
        return response()->json(['message' => 'Request deleted successfully'], 200);
    }


    // Status & Approval Actions


    public function submit(ProductRequest $productRequest)
    {
        try {
            $this->productRequestService->submit($productRequest);
            return response()->json(['message' => 'Submitted for approval']);
        } catch (\Exception $e) {
        $message = $e->getMessage();

        // The service throws plain messages for two very different outcomes;
        // classify them so a permission denial is not reported as a bad request.
        if (stripos($message, 'not allowed') !== false) {
            return \App\Support\ApiError::make(
                \App\Support\ApiError::FORBIDDEN,
                'You are not allowed to perform this action on this request.',
                403
            );
        }

        if (stripos($message, 'No approver') !== false) {
            return \App\Support\ApiError::from(
                $e,
                'APPROVER_NOT_CONFIGURED',
                'No approver is configured for this request. Please contact your administrator.',
                422
            );
        }

        if (stripos($message, 'cannot be') !== false || stripos($message, 'Cannot') !== false) {
            return \App\Support\ApiError::make(
                'INVALID_STATE',
                'This request cannot be submitted in its current state. Refresh and check its status.',
                409
            );
        }

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
    }
    }

  public function sectorApprove(ApproveProductRequest $request, ProductRequest $productRequest)
{
    try {
        $updated = $this->productRequestService->sectorApprove(
            $productRequest,
            auth()->id(),
            $request->comments
        );

        return response()->json([
            'message' => 'Sector approval completed',
            'data' => new ProductRequestResource($updated),
        ]);
    } catch (\Exception $e) {
        $message = $e->getMessage();

        if (stripos($message, 'not allowed') !== false) {
            return \App\Support\ApiError::make(
                \App\Support\ApiError::FORBIDDEN,
                'You are not allowed to approve this request.',
                403
            );
        }

        if (stripos($message, 'No approver') !== false) {
            return \App\Support\ApiError::from(
                $e,
                'APPROVER_NOT_CONFIGURED',
                'No approver is configured for this request. Please contact your administrator.',
                422
            );
        }

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The approval could not be completed.', 400);
    }
}

// Use id() to send the integer instead of the object
    public function approve(ApproveProductRequest $request, ProductRequest $productRequest)
{
    try {
        $this->productRequestService->approve($productRequest, auth()->id(), $request->comments);
        return response()->json(['message' => 'Request approved successfully']);
    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
    }
}

       public function transfer(ProductRequest $productRequest)
    {
        $this->productRequestService->transfer($productRequest);
        return response()->json(['message' => 'Request status updated']);
    }

    public function reject(RejectProductRequest $request, ProductRequest $productRequest)
    {
        $this->productRequestService->reject($productRequest, auth()->id(), $request->reason);
        return response()->json(['message' => 'Request rejected']);
    }

    // public function cancel(ProductRequest $productRequest)
    // {
    //     $this->productRequestService->cancel($productRequest);
    //     return response()->json(['message' => 'Request cancelled']);
    // }


    public function cancel(Request $request, ProductRequest $productRequest)
{
    $this->productRequestService->cancel($productRequest, auth()->id(), $request->input('reason'));
    return response()->json(['message' => 'Request cancelled']);
}

    // public function pendingApprovals(Request $request)
    // {
    //     $user = auth()->user();

    //     $requests = $this->productRequestListQuery($request)
    //         ->whereHas('approvals', function (Builder $approvalQuery) use ($user) {
    //             $approvalQuery->where('status', 'pending_sector_approval');

    //             if (!($user?->isSuperAdmin || $user?->isAdmin)) {
    //                 $approvalQuery->where('assignedToUserId', $user?->id);
    //             }
    //         })
    //         ->paginate($this->resolveProductRequestPaginationLimit($request));

    //     $this->attachItemPreview($requests->getCollection());

    //     return response()->json([
    //         'data' => ProductRequestResource::collection($requests->getCollection())->resolve($request),
    //         'meta' => $this->paginationMeta($requests),
    //     ]);
    // }

    public function pendingApprovals(Request $request)
{
    $user = auth()->user();

    // Check if user has permission or is admin
    $canApproveAny = $user?->isSuperAdmin 
    || $user?->isAdmin 
    || $user?->hasRolePermission('product_request.approve');

    $requests = $this->productRequestListQuery($request)
        ->whereHas('approvals', function (Builder $approvalQuery) use ($user, $canApproveAny) {
            $approvalQuery->where('status', 'pending');

            // Only restrict by assignedToUserId if they CANNOT approve via general permission
            if (! $canApproveAny) {
                $approvalQuery->where('assignedToUserId', $user?->id);
            }
        })
        ->paginate($this->resolveProductRequestPaginationLimit($request));

    $this->attachItemPreview($requests->getCollection());

    return response()->json([
        'data' => ProductRequestResource::collection($requests->getCollection())->resolve($request),
        'meta' => $this->paginationMeta($requests),
    ]);
}

    public function approvalHistory(ProductRequest $productRequest)
    {
        return response()->json([
            'data' => RequestApprovalResource::collection(
                $productRequest->approvals()->with(['assignedTo', 'actedBy'])->get()
            ),
        ]);
    }


    // Item Management (Partial Updates)


    public function addItem(StoreProductRequestItemRequest $request, ProductRequest $productRequest)
    {
        if ($response = $this->ensureDraftRequest($productRequest)) {
            return $response;
        }

        $item = $productRequest->items()->create($request->validated());
        $this->productRequestService->updateTotalAmount($productRequest);
        return new ProductRequestItemResource($item->load(['product', 'department']));
    }

    public function updateItem(UpdateProductRequestItemRequest $request, ProductRequest $productRequest, ProductRequestItem $item)
    {
        if ($response = $this->ensureDraftRequest($productRequest)) {
            return $response;
        }

        if ($response = $this->ensureItemBelongsToRequest($productRequest, $item)) {
            return $response;
        }

        $item->update($request->validated());
        $this->productRequestService->updateTotalAmount($productRequest);
        return new ProductRequestItemResource($item->load(['product', 'department']));
    }

    public function removeItem(ProductRequest $productRequest, ProductRequestItem $item)
    {
        if ($response = $this->ensureDraftRequest($productRequest)) {
            return $response;
        }

        if ($response = $this->ensureItemBelongsToRequest($productRequest, $item)) {
            return $response;
        }

        $item->delete();
        $this->productRequestService->updateTotalAmount($productRequest);
        return response()->json(['message' => 'Item removed']);
    }


    // Reports & Analytics


    public function analytics(Request $request)
    {
        $stats = DB::table('product_requests')
            ->select('status', DB::raw('count(*) as total'), DB::raw('sum(totalAmount) as total_value'))
            ->groupBy('status')
            ->get();

        return response()->json(['data' => $stats]);
    }

    public function pendingAging()
    {
        $aging = DB::table('product_requests')
            ->whereIn('status', ['pending_sector_approval', 'pending_final_approval'])
            ->select('id', 'requestNo', 'requiredDate', DB::raw('DATEDIFF(now(), created_at) as days_pending'))
            ->orderBy('days_pending', 'desc')
            ->get();

        return response()->json(['data' => $aging]);
    }

    public function export(Request $request)
    {
        return response()->json(['message' => 'Export initiated. Download will be available shortly.']);
    }

    public function print(ProductRequest $productRequest)
    {
        return response()->json([
            'company' => $productRequest->company,
            'request' => new ProductRequestResource($productRequest->load($this->productRequestDetailRelations())),
            'print_date' => now()->toDateTimeString()
        ]);
    }

    private function productRequestDetailRelations(): array
    {
        return [
            'company',
            'sector',
            'toSector',
            'department',
            'project',
            'creator',
            'submitter',
            'approver',
            'items.product',
            'items.product.category',
            'items.product.subCategory',
            'items.product.childCategory',
            'items.product.unit',
            'items.department',
            'approvals.assignedTo',
            'approvals.actedBy',
        ];
    }

    private function ensureDraftRequest(ProductRequest $productRequest)
    {
        if ($productRequest->status === 'draft') {
            return null;
        }

        return response()->json([
            'message' => 'Only draft requests can be modified',
        ], Response::HTTP_UNPROCESSABLE_ENTITY);
    }

    private function ensureItemBelongsToRequest(ProductRequest $productRequest, ProductRequestItem $item)
    {
        if ((int) $item->requestId === (int) $productRequest->id) {
            return null;
        }

        return response()->json([
            'message' => 'The selected item does not belong to this product request',
        ], Response::HTTP_NOT_FOUND);
    }

    private function isRequestNoUniqueViolation(\Throwable $exception): bool
    {
        if (!($exception instanceof \Illuminate\Database\QueryException)) {
            return false;
        }

        $sqlState = (string) ($exception->errorInfo[0] ?? $exception->getCode());
        $message = $exception->getMessage();

        return in_array($sqlState, ['23505', '23000'], true)
            && str_contains($message, 'product_requests_requestno_unique');
    }


    public function updatePriority(Request $request, productRequest $productRequest)
{
    $validated = $request->validate([
        'priority' => 'required|in:low,medium,high,urgent',
        'requiredDate' => 'nullable|date',
    ]);

    try {
        // Update only the current Work Order
        $productRequest->update([
            'priority'         => $validated['priority'],
            'requiredDate' => $validated['requiredDate'],
        ]);

        return response()->json([
            'status'  => 'success',
            'message' => 'Work order updated successfully',
            'data'    => $productRequest->fresh()
        ]);

    } catch (\Exception $e) {
        return response()->json([
            'status'  => 'error',
            'message' => 'Failed to update: ' . $e->getMessage()
        ], 500);
    }
}

}