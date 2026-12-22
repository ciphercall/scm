<?php

namespace App\Services;

use App\Models\{
    CompanyMainInventorySector,
    Product,
    PurchaseRequisition,
    PurchaseRequisitionItem,
    ProductRequest,
    ProductRequestItem,
    RequisitionRequest,
    Stock,
    PrApproval,
    Rfq,
    Sector,
    User,
    VendorQuotation,
    VendorQuotationItem,
};
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class PurchaseRequisitionService
{
    /**
     * Product request header statuses the planner may still process.
     * Kept in sync with PLANNABLE_REQUEST_STATUSES in the frontend planner utils.
     */
    protected const PLANNABLE_REQUEST_STATUSES = [
        'approved',
        'partially_fulfilled',
        'acknowledged',
        'transfer',
    ];

    /** Max individual offenders named in one validation message. */
    protected const UNPLANNABLE_REPORT_LIMIT = 5;

    //  CRUD
    

    public function create(array $data, array $items = []): PurchaseRequisition
    {
        return DB::transaction(function () use ($data, $items) {
            $companyId = $data['companyId'] ?? $data['company'] ?? null;

            if (! $companyId) {
                throw new \RuntimeException('Company is required to create a purchase requisition');
            }

            $purchaseRequisition = PurchaseRequisition::create([
                ...$data,
                'companyId' => $companyId,
                'prNo' => $this->generatePrNo(),
                'prDate' => $data['prDate'] ?? now()->toDateString(),
                'status' => $data['status'] ?? 'draft',
                'createdBy' => $data['createdBy'] ?? Auth::id(),
                'productRequestReferences' => $data['productRequestReferences'] ?? null,
            ]);

            foreach ($items as $item) {
                $purchaseRequisition->items()->create($this->normalizeItemPayload($item));
            }

            $this->calculateTotals($purchaseRequisition);

            return $purchaseRequisition;
        });
    }

    public function update(PurchaseRequisition $pr, array $data): PurchaseRequisition
    {
        $data['updatedBy'] = $data['updatedBy'] ?? Auth::id();
        $pr->update($data);
        return $pr->fresh();
    }

    public function delete(PurchaseRequisition $pr): bool
    {
        return $pr->delete();
    }

  
    //  Create from Product Requests
    

    // public function createFromRequests(array $requestIds, array $prData): PurchaseRequisition
    // {
    //     return DB::transaction(function () use ($requestIds, $prData) {

    //         $requests = ProductRequest::whereIn('id', $requestIds)
    //             ->where('status', 'approved')
    //             ->whereDoesntHave('requisitions')
    //             ->get();

    //         if ($requests->isEmpty()) {
    //             throw new \RuntimeException('No convertible requests found');
    //         }

    //         $pr = $this->create($prData + [
    //             'isFromRequests'        => true,
    //             'linkedRequestsCount'  => $requests->count(),
    //         ]);

    //         foreach ($requests as $request) {
    //             foreach ($request->items as $item) {
    //                 $this->addItem($pr, [
    //                     'productId'     => $item->productId,
    //                     'quantity'      => $item->quantity,
    //                     'uom'           => $item->uom,
    //                     'requestItemId' => $item->id,
    //                 ]);
    //             }

    //             RequisitionRequest::create([
    //                 'prId'      => $pr->id,
    //                 'requestId' => $request->id,
    //             ]);
    //         }

    //         return $pr->fresh(['items']);
    //     });
    // }

    public function getConvertibleRequests(): Collection
    {
        return ProductRequest::where('status', 'approved')
            ->whereDoesntHave('requisitions')
            ->get();
    }

    public function getPlanningSnapshot(?int $referenceMainSectorId = null, bool $includeInactive = false): array
    {
        $requests = ProductRequest::query()
            ->with([
                'company',
                'sector',
                'items.product.category',
                'items.product.unit:id,name',
                'items.unit:id,name',
                'items.department',
            ])
            ->whereIn('status', self::PLANNABLE_REQUEST_STATUSES)
            ->orderBy('requiredDate')
            ->orderBy('id')
            ->get();

        $companyIds = $requests->pluck('companyId')->filter()->unique()->values()->all();
        $mainSectorMap = $this->resolveMainSectorMap($companyIds);

        $lines = [];

        foreach ($requests as $request) {
            $mainSectors = $mainSectorMap[(int) $request->companyId] ?? collect();

            foreach ($request->items as $item) {
                $line = $this->buildPlanningLine($request, $item, $mainSectors, $includeInactive);

                if ($line === null) {
                    continue;
                }

                $lines[] = $line;
            }
        }

        $lineCollection = collect($lines);
        $enrichedLines = $this->enrichPlanningLinesWithStock(
            $lineCollection->values()->all(),
            $referenceMainSectorId,
        );

        return [
            'generatedAt' => now()->toIso8601String(),
            'summary' => [
                'requestCount' => $lineCollection->pluck('requestId')->unique()->count(),
                'requestLineCount' => $lineCollection->count(),
                'productCount' => $lineCollection->map(fn (array $line) => $line['companyId'] . ':' . $line['productId'])->unique()->count(),
                'totalOutstandingQty' => $this->roundQty($lineCollection->sum('outstandingQty')),
            ],
            'mainSectors' => $this->buildGlobalMainSectorsSnapshot(),
            'lines' => $enrichedLines,
        ];
    }

    /**
     * Attach summed available stock per product and sector for planner grid display.
     *
     * @param  array<int, array<string, mixed>>  $lines
     * @return array<int, array<string, mixed>>
     */
    protected function enrichPlanningLinesWithStock(array $lines, ?int $referenceMainSectorId = null): array
    {
        if ($lines === []) {
            return [];
        }

        $productIds = [];
        $sectorIds = [];

        foreach ($lines as $line) {
            $productIds[] = (int) $line['productId'];
            $sectorIds[] = (int) $line['sectorId'];

            if ($referenceMainSectorId !== null && $referenceMainSectorId > 0) {
                $sectorIds[] = $referenceMainSectorId;
            }
        }

        $productIds = array_values(array_unique($productIds));
        $sectorIds = array_values(array_unique($sectorIds));

        $stockTotals = [];

        if ($productIds !== [] && $sectorIds !== []) {
            // Issuable stock only: custody-backed (in_custody) rows are not issuable.
            $rows = Stock::query()
                ->select('productId', 'sectorId', DB::raw('SUM("availableQty") as total_available'))
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->whereIn('productId', $productIds)
                ->whereIn('sectorId', $sectorIds)
                ->groupBy('productId', 'sectorId')
                ->get();

            foreach ($rows as $row) {
                $stockTotals[(int) $row->productId . ':' . (int) $row->sectorId] = $this->roundQty((float) ($row->total_available ?? 0));
            }
        }

        $hasReferenceSector = $referenceMainSectorId !== null && $referenceMainSectorId > 0;

        return array_map(function (array $line) use ($stockTotals, $hasReferenceSector, $referenceMainSectorId) {
            $productId = (int) $line['productId'];
            $requestingSectorId = (int) $line['sectorId'];
            $requestingKey = $productId . ':' . $requestingSectorId;

            $line['requestingSectorStockQty'] = $stockTotals[$requestingKey] ?? 0.0;

            if ($hasReferenceSector) {
                $referenceKey = $productId . ':' . (int) $referenceMainSectorId;
                $line['referenceMainSectorStockQty'] = $stockTotals[$referenceKey] ?? 0.0;
            } else {
                $line['referenceMainSectorStockQty'] = null;
            }

            return $line;
        }, $lines);
    }

    /**
     * Catalog products for the direct requisition planner tab with sector-scoped stock status.
     *
     * @param  array<string, mixed>  $filters
     * @return array{products: array<int, array<string, mixed>>, meta: array{sectorId: int, limit: int, count: int}}
     */
    public function getPlannerDirectProducts(array $filters): array
    {
        $sectorId = (int) ($filters['sectorId'] ?? 0);

        if ($sectorId <= 0) {
            throw ValidationException::withMessages([
                'sectorId' => ['Select a sector to load direct requisition products.'],
            ]);
        }

        $limit = min(max((int) ($filters['limit'] ?? 50), 1), 100);
        $search = trim((string) ($filters['search'] ?? ''));
        $showLowStock = filter_var($filters['showLowStock'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $showOutOfStock = filter_var($filters['showOutOfStock'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $applyStockFilter = $showLowStock || $showOutOfStock;

        $query = Product::query()
            ->with([
                'category:id,name',
                'subCategory:id,categoryId,subCategoryName',
                'childCategory:id,subCategoryId,childCategoryName',
                'unit:id,name',
            ])
            ->select([
                'id',
                'categoryId',
                'subCategoryId',
                'childCategoryId',
                'unitId',
                'productId',
                'productName',
                'status',
                'basePrice',
                'averagePurchasePrice',
                'lastPurchasePrice',
                'minQuantity',
                'reorderLevel',
            ])
            ->orderBy('productName');

        if (Schema::hasColumn('products', 'status')) {
            $query->where('status', 'approved');
        }

        if (! empty($filters['categoryId'])) {
            $query->where('categoryId', (int) $filters['categoryId']);
        }

        if (! empty($filters['subCategoryId'])) {
            $query->where('subCategoryId', (int) $filters['subCategoryId']);
        }

        if (! empty($filters['childCategoryId'])) {
            $query->where('childCategoryId', (int) $filters['childCategoryId']);
        }

        if (! empty($filters['productId'])) {
            $query->where('id', (int) $filters['productId']);
        }

        if ($search !== '') {
            $term = '%' . $search . '%';
            $operator = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';

            $query->where(function ($builder) use ($term, $operator) {
                $builder
                    ->where('productName', $operator, $term)
                    ->orWhere('productId', $operator, $term);
            });
        }

        $candidateLimit = $applyStockFilter ? max($limit * 10, 500) : $limit;
        $rows = $query->limit($candidateLimit)->get();

        $stockTotals = [];
        $productIds = $rows->pluck('id')->map(fn ($id) => (int) $id)->all();

        if ($productIds !== []) {
            // Issuable stock only: custody-backed (in_custody) rows are not issuable.
            $stockRows = Stock::query()
                ->select('productId', DB::raw('SUM("availableQty") as total_available'))
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->whereIn('productId', $productIds)
                ->where('sectorId', $sectorId)
                ->groupBy('productId')
                ->get();

            foreach ($stockRows as $stockRow) {
                $stockTotals[(int) $stockRow->productId] = $this->roundQty((float) ($stockRow->total_available ?? 0));
            }
        }

        $products = [];

        foreach ($rows as $product) {
            $availableQty = $stockTotals[(int) $product->id] ?? 0.0;
            $threshold = $this->resolveProductStockThreshold($product);
            $isOutOfStock = $this->isProductOutOfStock($availableQty);
            $isLowStock = $this->isProductLowStock($availableQty, $threshold);

            if ($applyStockFilter) {
                $matches = ($showOutOfStock && $isOutOfStock) || ($showLowStock && $isLowStock);

                if (! $matches) {
                    continue;
                }
            }

            $products[] = [
                'id' => (int) $product->id,
                'productId' => (int) $product->id,
                'productCode' => $product->productId,
                'productName' => $product->productName,
                'category' => $product->category ? [
                    'id' => (int) $product->category->id,
                    'name' => $product->category->name,
                ] : null,
                'subCategory' => $product->subCategory ? [
                    'id' => (int) $product->subCategory->id,
                    'categoryId' => $product->subCategory->categoryId !== null ? (int) $product->subCategory->categoryId : null,
                    'subCategoryName' => $product->subCategory->subCategoryName,
                ] : null,
                'childCategory' => $product->childCategory ? [
                    'id' => (int) $product->childCategory->id,
                    'subCategoryId' => $product->childCategory->subCategoryId !== null ? (int) $product->childCategory->subCategoryId : null,
                    'childCategoryName' => $product->childCategory->childCategoryName,
                ] : null,
                'unit' => $product->unit ? [
                    'id' => (int) $product->unit->id,
                    'name' => $product->unit->name,
                ] : null,
                'sectorStockQty' => $availableQty,
                'minQuantity' => $product->minQuantity !== null ? (float) $product->minQuantity : null,
                'reorderLevel' => $product->reorderLevel !== null ? (float) $product->reorderLevel : null,
                'isLowStock' => $isLowStock,
                'isOutOfStock' => $isOutOfStock,
                'estimatedUnitPrice' => $this->resolveProductEstimatedPrice($product),
            ];

            if (count($products) >= $limit) {
                break;
            }
        }

        return [
            'products' => $products,
            'meta' => [
                'sectorId' => $sectorId,
                'limit' => $limit,
                'count' => count($products),
            ],
        ];
    }

    protected function resolveProductStockThreshold(Product $product): float
    {
        $minQuantity = (float) ($product->minQuantity ?? 0);

        if ($minQuantity > 0) {
            return $minQuantity;
        }

        return (float) ($product->reorderLevel ?? 0);
    }

    protected function isProductLowStock(float $availableQty, float $threshold): bool
    {
        return $threshold > 0 && $availableQty > 0 && $availableQty <= $threshold;
    }

    protected function isProductOutOfStock(float $availableQty): bool
    {
        return $availableQty <= 0;
    }

    // protected function resolveProductEstimatedPrice(?Product $product): float
    // {
    //     if (! $product) {
    //         return 0.0;
    //     }

    //     if ($product->lastPurchasePrice !== null && (float) $product->lastPurchasePrice > 0) {
    //         return (float) $product->lastPurchasePrice;
    //     }

    //     if ($product->averagePurchasePrice !== null && (float) $product->averagePurchasePrice > 0) {
    //         return (float) $product->averagePurchasePrice;
    //     }

    //     return (float) ($product->basePrice ?? 0);
    // }


    protected function resolveProductEstimatedPrice(?Product $product): float
    {
        if (! $product) {
            return 0.0;
        }

        // Product's own (master) price first, so direct requisitions are not
        // affected by batch-wise / last-purchase price changes.
        if ($product->basePrice !== null && (float) $product->basePrice > 0) {
            return (float) $product->basePrice;
        }

        // Fallbacks only when the product has no base price set.
        if ($product->averagePurchasePrice !== null && (float) $product->averagePurchasePrice > 0) {
            return (float) $product->averagePurchasePrice;
        }

        return (float) ($product->lastPurchasePrice ?? 0);
    }


    /**
     * All approved main-inventory sectors (global), deduped by sector id for the planner dropdown.
     *
     * @return array<int, array{companyId: int, sectorId: int, sectorName: string|null, storeType: mixed}>
     */
    protected function buildGlobalMainSectorsSnapshot(): array
    {
        return Sector::query()
            ->where('status', 'approved')
            ->where('isMainInventory', true)
            ->orderBy('id')
            ->get()
            ->unique(fn (Sector $sector) => (int) $sector->id)
            ->values()
            ->map(fn (Sector $sector) => [
                'companyId' => (int) $sector->companyId,
                'sectorId' => (int) $sector->id,
                'sectorName' => $sector->name,
                'storeType' => $sector->storeType,
            ])
            ->all();
    }

    /**
     * Planner reference sector: approved main-inventory sector only (sector-first; not tied to request company).
     */
    protected function assertPlannerReferenceMainSector(int $referenceMainSectorId): Sector
    {
        if (Sector::onlyTrashed()->whereKey($referenceMainSectorId)->exists()) {
            throw ValidationException::withMessages([
                'referenceMainSectorId' => ['That sector was deleted. Refresh the planner and choose a main inventory sector from the list.'],
            ]);
        }

        $candidate = Sector::query()->whereKey($referenceMainSectorId)->first();

        if (! $candidate) {
            throw ValidationException::withMessages([
                'referenceMainSectorId' => ['The selected sector does not exist. Refresh the planner snapshot and try again.'],
            ]);
        }

        $label = $candidate->name ? sprintf('"%s"', $candidate->name) : sprintf('#%d', $candidate->id);

        if ($candidate->status !== 'approved') {
            throw ValidationException::withMessages([
                'referenceMainSectorId' => [
                    sprintf(
                        'Sector %s is not approved (current status: %s). Approve it under Sales Points, then refresh this page.',
                        $label,
                        (string) ($candidate->status ?? 'unknown')
                    ),
                ],
            ]);
        }

        if (! $candidate->isMainInventory) {
            throw ValidationException::withMessages([
                'referenceMainSectorId' => [
                    sprintf(
                        'Sector %s is not flagged as main inventory. Enable Is Main Inventory, then refresh.',
                        $label
                    ),
                ],
            ]);
        }

        return $candidate;
    }

    public function processPlanner(array $data, ?int $userId = null): array
    {
        $userId = $userId ?: Auth::id();

        return DB::transaction(function () use ($data, $userId) {
            $referenceMainSectorId = (int) ($data['referenceMainSectorId'] ?? 0);

            if ($referenceMainSectorId <= 0) {
                throw ValidationException::withMessages([
                    'referenceMainSectorId' => ['Select the reference main inventory sector for this planner run.'],
                ]);
            }

            $selectedRequestPlans = collect($data['requestPlans'] ?? [])
                ->filter(fn (array $plan) => ! empty($plan['selected']))
                ->keyBy(fn (array $plan) => (int) $plan['requestItemId']);

            $selectedDirectPlans = collect($data['directProductPlans'] ?? [])
                ->filter(fn (array $plan) => ! empty($plan['selected']))
                ->keyBy(fn (array $plan) => (int) $plan['productId']);

            if ($selectedRequestPlans->isEmpty() && $selectedDirectPlans->isEmpty()) {
                throw ValidationException::withMessages([
                    'requestPlans' => ['Select at least one request line or direct product to process.'],
                ]);
            }

            $referenceSector = $this->assertPlannerReferenceMainSector($referenceMainSectorId);
            $companyIdForPr = (int) ($referenceSector->companyId ?? 0);

            if ($companyIdForPr <= 0) {
                throw ValidationException::withMessages([
                    'referenceMainSectorId' => ['The reference main sector must have a company assigned.'],
                ]);
            }

            $requestItems = collect();
            $lineOperations = [];
            $partialOperations = [];
            $processedGroupedPurchaseKeys = [];
            $unplannableRequestPlans = [];

            if ($selectedRequestPlans->isNotEmpty()) {
                $plannerItemIds = $selectedRequestPlans
                    ->flatMap(function (array $plan) {
                        $ids = collect($plan['requestItemIds'] ?? [])
                            ->map(fn ($id) => (int) $id)
                            ->filter(fn ($id) => $id > 0);

                        if ($ids->isEmpty() && ! empty($plan['requestItemId'])) {
                            $ids = collect([(int) $plan['requestItemId']]);
                        }

                        return $ids;
                    })
                    ->unique()
                    ->values();

                $requestItems = ProductRequestItem::query()
                    ->with([
                        'request.company',
                        'request.sector',
                        'product.category',
                        'product.unit:id,name',
                        'unit:id,name',
                        'department',
                    ])
                    ->whereIn('id', $plannerItemIds)
                    ->get()
                    ->keyBy('id');

                $missingItemIds = $plannerItemIds->diff($requestItems->keys());

                if ($missingItemIds->isNotEmpty()) {
                    throw ValidationException::withMessages([
                        'requestPlans' => ['One or more selected request lines no longer exist. Refresh the planner and try again.'],
                    ]);
                }

                $products = Product::query()
                    ->with('category:id,name')
                    ->whereIn('id', $requestItems->pluck('productId')->unique())
                    ->get()
                    ->keyBy('id');

                foreach ($selectedRequestPlans as $requestItemId => $plan) {
                /** @var ProductRequestItem $item */
                $item = $requestItems->get($requestItemId);
                $request = $item->request;

                // Collect every unusable line rather than failing on the first one, so a
                // batch submit reports all offenders in a single response.
                if (! $request || ! in_array($request->status, self::PLANNABLE_REQUEST_STATUSES, true)) {
                    $unplannableRequestPlans[] = [
                        'requestItemId' => (int) $requestItemId,
                        'requestNo' => $request?->requestNo,
                        'productName' => $products->get($item->productId)?->productName,
                        'status' => $request?->status,
                    ];

                    continue;
                }

                $rawAction = (string) ($plan['action'] ?? 'purchase');
                $action = match ($rawAction) {
                    'decline' => 'decline',
                    'transfer' => 'transfer',
                    'partial_purchase' => 'partial_purchase',
                    'partial_transfer' => 'partial_transfer',
                    default => 'purchase',
                };

                if (in_array($action, ['transfer', 'partial_purchase', 'partial_transfer'], true)) {
                    $partialOperations[(int) $requestItemId] = [
                        'item' => $item,
                        'request' => $request,
                        'action' => $action,
                    ];

                    continue;
                }

                $outstandingQty = $this->getOutstandingRequestQty($item);

                if ($action !== 'decline' && $outstandingQty <= 0) {
                    continue;
                }

                $purchaseQty = $action === 'decline'
                    ? 0.0
                    : $this->roundQty((float) ($plan['groupPurchaseQty'] ?? $plan['purchaseQty'] ?? 0));

                if ($action === 'purchase' && $purchaseQty <= 0) {
                    throw ValidationException::withMessages([
                        'requestPlans' => ["Enter a purchase quantity greater than zero for {$request->requestNo} or choose decline."],
                    ]);
                }

                $groupedItemIds = collect($plan['requestItemIds'] ?? [])
                    ->map(fn ($id) => (int) $id)
                    ->filter(fn ($id) => $id > 0)
                    ->unique()
                    ->values()
                    ->all();

                if ($action === 'purchase' && $groupedItemIds === []) {
                    $groupedItemIds = [(int) $requestItemId];
                }

                if ($action === 'purchase' && count($groupedItemIds) > 1) {
                    $groupKey = implode(',', $groupedItemIds);
                    if (isset($processedGroupedPurchaseKeys[$groupKey])) {
                        continue;
                    }
                    $processedGroupedPurchaseKeys[$groupKey] = true;
                }

                $product = $products->get($item->productId);

                $lineOperations[(int) $requestItemId] = [
                    'item' => $item,
                    'request' => $request,
                    'product' => $product,
                    'requestingSectorId' => (int) $request->sectorId,
                    'requestNo' => $request->requestNo,
                    'productId' => (int) $item->productId,
                    'productName' => $product?->productName ?? $product?->name ?? (string) $item->productId,
                    'categoryId' => $product?->categoryId,
                    'categoryName' => $product?->category?->name
                        ?? ($product?->categoryId !== null ? 'Category #' . $product->categoryId : 'Uncategorized'),
                    'unit' => $this->resolveProductUnitName($product, $item),
                    'estimatedUnitPrice' => (float) ($item->estimatedUnitPrice ?? 0),
                    'action' => $action,
                    'outstandingQty' => $outstandingQty,
                    'purchaseQty' => $purchaseQty,
                    'groupedItemIds' => $groupedItemIds,
                    'remarks' => filled($plan['remarks'] ?? null) ? trim((string) $plan['remarks']) : null,
                ];
                }

                // Surface every unusable line at once, naming the request rather than a
                // bare surrogate key, before any partial-status writes are applied.
                if ($unplannableRequestPlans !== []) {
                    throw ValidationException::withMessages([
                        'requestPlans' => $this->formatUnplannableRequestMessages($unplannableRequestPlans),
                    ]);
                }

                foreach ($partialOperations as $partialOperation) {
                    $this->applyPartialPlannerStatus(
                        $partialOperation['item'],
                        $partialOperation['action'],
                    );
                }
            }

            if ($lineOperations === [] && $partialOperations === [] && $selectedDirectPlans->isEmpty()) {
                throw ValidationException::withMessages([
                    'requestPlans' => ['No lines have outstanding quantity to process.'],
                ]);
            }

            // $plannerBaseTitle = $this->buildPlannerBaseTitle($lineOperations);

            $requestNoById = [];
foreach ($lineOperations as $operation) {
    $rid = (int) ($operation['request']->id ?? 0);
    if ($rid > 0 && ! isset($requestNoById[$rid])) {
        $no = trim((string) ($operation['requestNo'] ?? ''));
        $requestNoById[$rid] = $no !== '' ? $no : 'Request #' . $rid;
    }
}

            $purchaseGroups = [];
            $mainSectorLabel = $referenceSector->name ?? 'Main inventory';

            foreach ($lineOperations as $requestItemId => $operation) {
                if ($operation['action'] === 'decline') {
                    continue;
                }

                $purchaseQty = (float) ($operation['purchaseQty'] ?? 0);

                if ($purchaseQty <= 0) {
                    continue;
                }

                $categoryKey = $operation['categoryId'] ?? 'uncategorized';
                $groupKey = $companyIdForPr . ':' . $categoryKey;
                $productId = (int) $operation['productId'];
                $productGroupKey = $groupKey . ':' . $productId;

                if (! isset($purchaseGroups[$groupKey])) {
                    $purchaseGroups[$groupKey] = [
                        'companyId' => $companyIdForPr,
                        'sectorId' => (int) $referenceSector->id,
                        'sectorName' => $mainSectorLabel,
                        'categoryId' => $operation['categoryId'],
                        'categoryName' => $operation['categoryName'],
                        'requestIds' => [],
                        'references' => [],
                        'items' => [],
                        'productBuckets' => [],
                    ];
                }

                $groupedItemIds = $operation['groupedItemIds'] ?? [(int) $requestItemId];

                if (! isset($purchaseGroups[$groupKey]['productBuckets'][$productGroupKey])) {
                    $purchaseGroups[$groupKey]['productBuckets'][$productGroupKey] = [
                        'productId' => $productId,
                        'quantity' => $this->roundQty($purchaseQty),
                        'unit' => $operation['unit'] ?: null,
                        'estimatedUnitPrice' => (float) ($operation['estimatedUnitPrice'] ?? 0),
                        'specifications' => $operation['item']->specifications ?? null,
                        'remarks' => filled($operation['remarks'] ?? null)
                            ? $operation['remarks']
                            : null,
                        'requestItemIds' => [],
                        'referenceEntries' => [],
                    ];
                }

                foreach ($groupedItemIds as $groupedItemId) {
                    $groupedItem = $requestItems->get($groupedItemId);
                    if (! $groupedItem) {
                        continue;
                    }

                    $groupedRequest = $groupedItem->request;
                    if (! $groupedRequest) {
                        continue;
                    }

                    $requestId = (int) $groupedRequest->id;
                    $purchaseGroups[$groupKey]['requestIds'][$requestId] = $requestId;

                    if (! in_array($groupedItemId, $purchaseGroups[$groupKey]['productBuckets'][$productGroupKey]['requestItemIds'], true)) {
                        $purchaseGroups[$groupKey]['productBuckets'][$productGroupKey]['requestItemIds'][] = $groupedItemId;
                    }

                    $purchaseGroups[$groupKey]['productBuckets'][$productGroupKey]['referenceEntries'][] = [
                        'requestId' => $requestId,
                        'sectorId' => (int) $groupedRequest->sectorId,
                        'productId' => $productId,
                        'qty' => $this->roundQty((float) ($groupedItem->requestedQty ?? 0)),
                    ];
                }
            }

            foreach ($purchaseGroups as $gk => $group) {
                foreach ($group['productBuckets'] ?? [] as $bucket) {
                    foreach ($bucket['referenceEntries'] as $entry) {
                        $this->accumulatePlannerReference(
                            $purchaseGroups[$gk]['references'],
                            (int) $entry['requestId'],
                            $entry,
                        );
                    }

                    $primaryRequestItemId = $bucket['requestItemIds'][0] ?? null;

                    $purchaseGroups[$gk]['items'][] = [
                        'productId' => $bucket['productId'],
                        'quantity' => $bucket['quantity'],
                        'orderedQty' => 0,
                        'uomId' => app(UomResolverService::class)->resolveUomId(
                            null,
                            $bucket['unit'] ?: null,
                            (int) $bucket['productId'],
                            (int) $companyIdForPr
                        ),
                        'conversionFactor' => 1,
                        'baseQuantity' => (float) $bucket['quantity'],
                        'estimatedPrice' => $bucket['estimatedUnitPrice'],
                        'taxRate' => 0,
                        'specifications' => $bucket['specifications'],
                        'remarks' => $bucket['remarks'],
                        'requestItemId' => $primaryRequestItemId,
                        'linkedRequestItemIds' => $bucket['requestItemIds'],
                        'status' => 'pending',
                    ];
                }

                unset($purchaseGroups[$gk]['productBuckets']);
            }

            foreach ($purchaseGroups as $gk => $group) {
                $purchaseGroups[$gk]['references'] = array_values($group['references']);
            }

            $directPurchaseGroups = [];
            $directProcessedLineCount = 0;

            if ($selectedDirectPlans->isNotEmpty()) {
                $directProducts = Product::query()
                    ->with('category:id,name')
                    ->whereIn('id', $selectedDirectPlans->keys()->all())
                    ->get()
                    ->keyBy('id');

                $sourceSectorIds = $selectedDirectPlans
                    ->pluck('sourceSectorId')
                    ->map(fn ($id) => (int) $id)
                    ->filter(fn ($id) => $id > 0)
                    ->unique()
                    ->values()
                    ->all();

                $sourceSectors = $sourceSectorIds === []
                    ? collect()
                    : Sector::query()->whereIn('id', $sourceSectorIds)->get()->keyBy('id');

                foreach ($selectedDirectPlans as $productId => $plan) {
                    $product = $directProducts->get($productId);

                    if (! $product) {
                        throw ValidationException::withMessages([
                            'directProductPlans' => ["Product {$productId} no longer exists. Refresh the planner and try again."],
                        ]);
                    }

                    $purchaseQty = $this->roundQty((float) ($plan['groupPurchaseQty'] ?? $plan['purchaseQty'] ?? 0));

                    if ($purchaseQty <= 0) {
                        throw ValidationException::withMessages([
                            'directProductPlans' => ["Enter a purchase quantity greater than zero for {$product->productName}."],
                        ]);
                    }

                    $sourceSectorId = (int) ($plan['sourceSectorId'] ?? 0);
                    $sourceSector = $sourceSectorId > 0 ? $sourceSectors->get($sourceSectorId) : null;
                    $sourceSectorName = $sourceSector?->name ?? ($sourceSectorId > 0 ? 'Sector #' . $sourceSectorId : null);

                    $categoryKey = $product->categoryId ?? 'uncategorized';
                    $categoryName = $product->category?->name
                        ?? ($product->categoryId !== null ? 'Category #' . $product->categoryId : 'Uncategorized');
                    $groupKey = $companyIdForPr . ':' . $categoryKey;
                    $productGroupKey = $groupKey . ':' . $productId;

                    if (! isset($directPurchaseGroups[$groupKey])) {
                        $directPurchaseGroups[$groupKey] = [
                            'companyId' => $companyIdForPr,
                            'sectorId' => (int) $referenceSector->id,
                            'categoryId' => $product->categoryId,
                            'categoryName' => $categoryName,
                            'references' => [],
                            'items' => [],
                            'productBuckets' => [],
                        ];
                    }

                    if (! isset($directPurchaseGroups[$groupKey]['productBuckets'][$productGroupKey])) {
                        $directPurchaseGroups[$groupKey]['productBuckets'][$productGroupKey] = [
                            'productId' => (int) $productId,
                            'quantity' => $purchaseQty,
                            'unit' => $this->resolveProductUnitName($product),
                            'estimatedUnitPrice' => $this->resolveProductEstimatedPrice($product),
                            'remarks' => filled($plan['remarks'] ?? null)
                                ? trim((string) $plan['remarks'])
                                : null,
                            'referenceEntries' => [],
                        ];
                    } else {
                        $directPurchaseGroups[$groupKey]['productBuckets'][$productGroupKey]['quantity'] = $this->roundQty(
                            (float) $directPurchaseGroups[$groupKey]['productBuckets'][$productGroupKey]['quantity'] + $purchaseQty
                        );
                    }

                    if ($sourceSectorId > 0) {
                        $referenceKey = $sourceSectorId . ':' . $productId;
                        $this->accumulateDirectPlannerReference(
                            $directPurchaseGroups[$groupKey]['references'],
                            $referenceKey,
                            [
                                'sectorId' => $sourceSectorId,
                                'productId' => (int) $productId,
                                'qty' => $purchaseQty,
                            ],
                        );
                    }

                    $directProcessedLineCount++;
                }

                foreach ($directPurchaseGroups as $gk => $group) {
                    foreach ($group['productBuckets'] ?? [] as $bucket) {
                        $directPurchaseGroups[$gk]['items'][] = [
                            'productId' => $bucket['productId'],
                            'quantity' => $bucket['quantity'],
                            'orderedQty' => 0,
                            'uomId' => app(UomResolverService::class)->resolveUomId(
                                null,
                                $bucket['unit'] ?: null,
                                (int) $bucket['productId'],
                                (int) $companyIdForPr
                            ),
                            'conversionFactor' => 1,
                            'baseQuantity' => (float) $bucket['quantity'],
                            'estimatedPrice' => $bucket['estimatedUnitPrice'],
                            'taxRate' => 0,
                            'specifications' => null,
                            'remarks' => $bucket['remarks'],
                            'status' => 'pending',
                        ];
                    }

                    unset($directPurchaseGroups[$gk]['productBuckets']);
                    $directPurchaseGroups[$gk]['references'] = array_values($group['references']);
                }
            }

            $groupRequestIds = collect($purchaseGroups)
    ->flatMap(fn ($g) => array_values($g['requestIds'] ?? []))
    ->unique()
    ->values()
    ->all();

$requestNoById = $groupRequestIds === []
    ? []
    : \App\Models\ProductRequest::query()
        ->whereIn('id', $groupRequestIds)
        ->pluck('requestNo', 'id')
        ->map(fn ($no) => trim((string) $no))
        ->all();

            $createdRequisitions = collect();
            $createdDirectRequisitions = collect();
            $createdTransferRequisitions = collect();

            foreach ($purchaseGroups as $group) {
                // $baseTitle = $plannerBaseTitle;
                // $groupLabel = trim((string) $group['categoryName']);
                // $title = $baseTitle !== ''
                //     ? trim($baseTitle . ' - ' . $groupLabel)
                //     : 'Demand Planning - ' . $groupLabel;

                $title = $this->buildGroupTitle(
                    (string) $group['categoryName'],
                    $group['requestIds'],
                    $requestNoById
                );

                $itemsForCreate = array_map(function (array $item) {
                    unset($item['linkedRequestItemIds']);

                    return $item;
                }, $group['items']);

                $pr = $this->create([
                    'companyId' => $group['companyId'],
                    'sectorId' => $group['sectorId'],
                    'departmentId' => null,
                    'projectId' => null,
                    'prType' => $data['prType'],
                    'priority' => $data['priority'],
                    'prDate' => $data['prDate'],
                    'requiredDate' => $data['requiredDate'],
                    'validUntil' => $data['validUntil'] ?? null,
                    'title' => $title,
                    'justification' => $data['justification'] ?? '',
                    'termsConditions' => $data['termsConditions'] ?? '',
                    'note' => $data['note'] ?? '',
                    'status' => 'draft',
                    'createdBy' => $userId,
                    'isFromRequests' => true,
                    'linkedRequestsCount' => count($group['requestIds']),
                    'productRequestReferences' => $group['references'],
                ], $itemsForCreate);

                foreach ($group['requestIds'] as $requestId) {
                    RequisitionRequest::query()->firstOrCreate([
                        'prId' => $pr->id,
                        'requestId' => $requestId,
                    ]);
                }

                $createdRequisitions->push($pr);
            }

            foreach ($directPurchaseGroups as $group) {
                $groupLabel = trim((string) $group['categoryName']);
                // $title = 'Direct Requisition - ' . $groupLabel;
$title = \Illuminate\Support\Str::limit('Direct Requisition - ' . $groupLabel, 255, '');

                $pr = $this->create([
                    'companyId' => $group['companyId'],
                    'sectorId' => $group['sectorId'],
                    'departmentId' => null,
                    'projectId' => null,
                    'prType' => $data['prType'],
                    'priority' => $data['priority'],
                    'prDate' => $data['prDate'],
                    'requiredDate' => $data['requiredDate'],
                    'validUntil' => $data['validUntil'] ?? null,
                    'title' => $title,
                    'justification' => $data['justification'] ?? '',
                    'termsConditions' => $data['termsConditions'] ?? '',
                    'note' => $data['note'] ?? '',
                    'status' => 'draft',
                    'createdBy' => $userId,
                    'isFromRequests' => false,
                    'linkedRequestsCount' => 0,
                    'productRequestReferences' => $group['references'] ?: null,
                ], $group['items']);

                $createdDirectRequisitions->push($pr);
            }

            $allCreatedRequisitions = $createdRequisitions
                ->merge($createdDirectRequisitions)
                ->merge($createdTransferRequisitions);
            $prItemMap = $requestItems->isNotEmpty()
                ? $this->buildPlannerPrItemMap($allCreatedRequisitions, $requestItems)
                : [];

            foreach ($purchaseGroups as $group) {
                foreach ($group['items'] as $itemPayload) {
                    $primaryId = (int) ($itemPayload['requestItemId'] ?? 0);
                    if ($primaryId <= 0 || ! isset($prItemMap[$primaryId])) {
                        continue;
                    }

                    foreach ($itemPayload['linkedRequestItemIds'] ?? [] as $linkedId) {
                        $linkedId = (int) $linkedId;
                        if ($linkedId > 0) {
                            $prItemMap[$linkedId] = $prItemMap[$primaryId];
                        }
                    }
                }
            }

            $updatedRequestIds = collect();

            foreach ($lineOperations as $operation) {
                /** @var ProductRequestItem $requestItem */
                $requestItem = $operation['item'];

                $this->applyPlannerAcknowledgementToRequestItem(
                    $requestItem,
                    $prItemMap[(int) $requestItem->id] ?? null,
                    $operation['action'] ?? 'purchase',
                );

                $updatedRequestIds->push((int) $requestItem->requestId);
            }

            foreach ($partialOperations as $partialOperation) {
                $updatedRequestIds->push((int) $partialOperation['item']->requestId);
            }

            $updatedRequests = ProductRequest::query()
                ->with(['company', 'sector', 'items'])
                ->whereIn('id', $updatedRequestIds->unique()->values()->all())
                ->get()
                ->map(fn (ProductRequest $request) => $this->refreshPlannerAcknowledgementStatus($request));

            return [
                'requisitions' => $allCreatedRequisitions->all(),
                'summary' => [
                    'requisitionCount' => $createdRequisitions->count(),
                    'directRequisitionCount' => $createdDirectRequisitions->count(),
                    'transferCount' => $createdTransferRequisitions->count(),
                    'excessLineCount' => 0,
                    'processedLineCount' => count($lineOperations),
                    'directProcessedLineCount' => $directProcessedLineCount,
                    'declinedLineCount' => collect($lineOperations)->filter(fn (array $operation) => ($operation['action'] ?? null) === 'decline')->count(),
                    'updatedRequestCount' => $updatedRequests->count(),
                    'referenceMainSectorId' => (int) $referenceSector->id,
                ],
                'transfers' => $createdTransferRequisitions->all(),
                'autoRequests' => [],
                'updatedRequests' => $updatedRequests->map(fn (ProductRequest $request) => [
                    'id' => $request->id,
                    'requestNo' => $request->requestNo,
                    'status' => $request->status,
                    'companyId' => $request->companyId,
                    'sectorId' => $request->sectorId,
                ])->values()->all(),
            ];
        });
    }

    protected function buildPlanningLine(
        ProductRequest $request,
        ProductRequestItem $item,
        Collection $mainSectors,
        bool $includeInactive = false,
    ): ?array {
        $outstandingQty = $this->getOutstandingRequestQty($item);
        $isCompleted = $outstandingQty <= 0
            || in_array($item->status, ['issued', 'cancelled'], true)
            || in_array($request->status, ['fulfilled', 'cancelled'], true);
        $requiredDate = optional($request->requiredDate)->format('Y-m-d');
        $isExpired = $requiredDate && $requiredDate < now()->toDateString();

        if (! $includeInactive && ($outstandingQty <= 0 || $isCompleted)) {
            return null;
        }

        $product = $item->product;
        $approvedQty = (float) ($item->approvedQty ?? $item->requestedQty ?? 0);

        return [
            'id' => (int) $item->id,
            'requestId' => (int) $request->id,
            'requestNo' => $request->requestNo,
            'requestType' => $request->requestType,
            'requestStatus' => $request->status,
            'requestPriority' => $request->priority,
            'requestRequiredDate' => optional($request->requiredDate)->format('Y-m-d'),
            'requestCreatedAt' => optional($request->created_at)->format('Y-m-d'),
            'requestReason' => $request->reason,
            'companyId' => (int) $request->companyId,
            'companyName' => $request->company?->nameEn ?? $request->company?->name ?? 'Unknown Company',
            'sectorId' => (int) $request->sectorId,
            'sectorName' => $request->sector?->name ?? 'Unknown Sector',
            'departmentId' => $item->departmentId ? (int) $item->departmentId : null,
            'departmentName' => $item->department?->name,
            'mainSectorIds' => $mainSectors->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
            'mainSectorName' => $this->formatSectorNames($mainSectors),
            'productId' => (int) $item->productId,
            'productCode' => $product?->productId ?? $product?->sku ?? (string) $item->productId,
            'productName' => $product?->productName ?? $product?->name ?? (string) $item->productId,
            'categoryId' => $product?->categoryId,
            'categoryName' => $product?->category?->name
                ?? ($product?->categoryId !== null ? 'Category #' . $product->categoryId : 'Uncategorized'),
            'unit' => $this->resolveProductUnitName($product, $item),
            'requestedQty' => $this->roundQty((float) ($item->requestedQty ?? 0)),
            'approvedQty' => $this->roundQty($approvedQty),
            'processedQty' => $this->roundQty(max($approvedQty - $outstandingQty, 0)),
            'outstandingQty' => $outstandingQty,
            'shortageQty' => $this->roundQty($outstandingQty),
            'defaultPurchaseQty' => $this->roundQty((float) ($item->requestedQty ?? $outstandingQty)),
            'estimatedUnitPrice' => (float) ($item->estimatedUnitPrice ?? 0),
            'remarks' => $item->remarks,
            'specifications' => $item->specifications,
            'status' => $item->status,
            'itemStatus' => $item->status,
            'isExpired' => $isExpired,
            'isCompleted' => $isCompleted,
            'fulfillmentSource' => $item->fulfillmentSource,
        ];
    }

    /**
     * Build one validation message per unusable request line, naming the request and
     * product instead of a raw surrogate key, and capping the list so a large batch
     * stays readable.
     *
     * @param  array<int, array<string, mixed>>  $offenders
     * @return array<int, string>
     */
    protected function formatUnplannableRequestMessages(array $offenders): array
    {
        $messages = [];

        foreach (array_slice($offenders, 0, self::UNPLANNABLE_REPORT_LIMIT) as $offender) {
            $label = collect([
                $offender['requestNo'] ?? null,
                $offender['productName'] ?? null,
            ])->filter()->implode(' • ');

            $label = $label !== '' ? $label : "Request line #{$offender['requestItemId']}";
            $status = $offender['status'] ?? 'unknown';

            $messages[] = "{$label} is not available for planning (request status: {$status}).";
        }

        $remaining = count($offenders) - count($messages);

        if ($remaining > 0) {
            $messages[] = "{$remaining} more selected line(s) are also not available for planning.";
        }

        $messages[] = 'Refresh the planner and deselect or resubmit the affected request lines.';

        return $messages;
    }

    /**
     * Quantity already allocated onto purchase requisition lines for this request item.
     */
    protected function allocatedQtyViaPurchaseRequisitions(ProductRequestItem $item): float
    {
        $total = (float) PurchaseRequisitionItem::query()
            ->where('requestItemId', $item->id)
            ->whereHas('purchaseRequisition', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->sum('quantity');

        return $this->roundQty($total);
    }

    protected function getOutstandingRequestQty(ProductRequestItem $item): float
    {
        if (in_array($item->status, ['cancelled', 'rejected'], true)) {
            return 0.0;
        }

        $baseQty = (float) ($item->approvedQty ?? $item->requestedQty ?? 0);
        $pendingQty = (float) ($item->pendingQty ?? 0);
        $issuedQty = (float) ($item->issuedQty ?? 0);

        $raw = 0.0;

        if ($pendingQty > 0.0001) {
            $raw = $pendingQty;
        } elseif (in_array($item->status, ['pending', 'approved'], true) && $issuedQty <= 0.0001) {
            $raw = $baseQty;
        } else {
            $raw = max($baseQty - $issuedQty, 0);
        }

        $allocated = $this->allocatedQtyViaPurchaseRequisitions($item);

        return $this->roundQty(max(0, $raw - $allocated));
    }

    protected function resolveMainSectorMap(array $companyIds): array
    {
        if (empty($companyIds)) {
            return [];
        }

        $mappings = CompanyMainInventorySector::query()
            ->with('sector')
            ->whereIn('companyId', $companyIds)
            ->whereHas('sector', function ($q) {
                $q->where('status', 'approved')
                    ->where('isMainInventory', true);
            })
            ->orderBy('companyId')
            ->orderBy('id')
            ->get()
            ->groupBy('companyId');

        $resolved = [];

        foreach ($companyIds as $companyId) {
            $key = (int) $companyId;
            $bucket = $mappings->filter(fn ($_, $groupKey) => (int) $groupKey === $key)->first()
                ?? collect();

            $resolved[$key] = $bucket
                ->map(fn (CompanyMainInventorySector $mapping) => $mapping->sector)
                ->filter(fn ($sector) => $sector instanceof Sector)
                ->values();
        }

        return $resolved;
    }

    protected function formatSectorNames(Collection $sectors): ?string
    {
        $names = $sectors
            ->pluck('name')
            ->filter(fn ($name) => filled($name))
            ->unique()
            ->values();

        return $names->isNotEmpty() ? $names->implode(', ') : null;
    }

    protected function applyPartialPlannerStatus(ProductRequestItem $item, string $action): ProductRequestItem
    {
        $status = match ($action) {
            'transfer' => 'transfer',
            'partial_transfer' => 'partial_transfer',
            default => 'partial_purchase',
        };

        $item->forceFill([
            'status' => $status,
            'fulfillmentSource' => $item->fulfillmentSource ?? 'pending',
        ])->save();

        $request = $item->request;
        if ($request && $request->status === 'approved') {
            $request->update(['status' => 'partially_fulfilled']);
        }

        return $item->fresh();
    }

    protected function applyPlannerAcknowledgementToRequestItem(
        ProductRequestItem $item,
        ?int $prItemId,
        string $action,
    ): ProductRequestItem {
        if (in_array($action, ['transfer', 'partial_purchase', 'partial_transfer'], true)) {
            return $item;
        }

        if (in_array($action, ['purchase'], true) && $prItemId === null) {
            return $item;
        }

        if ($action === 'decline') {
            $baseQty = (float) ($item->approvedQty ?? $item->requestedQty ?? 0);

            $item->forceFill([
                'approvedQty' => $baseQty,
                'issuedQty' => (float) ($item->issuedQty ?? 0),
                'pendingQty' => 0,
                'status' => 'cancelled',
                'fulfillmentSource' => $item->fulfillmentSource ?? 'pending',
                'prItemId' => $item->prItemId,
            ])->save();

            return $item->fresh();
        }

        $fulfillmentSource = match ($action) {
            'purchase' => 'purchase',
            default => $item->fulfillmentSource ?? 'pending',
        };

        $item->forceFill([
            'prItemId' => $prItemId ?? $item->prItemId,
            'status' => $item->status === 'approved' ? 'approved' : $item->status,
            'fulfillmentSource' => $fulfillmentSource,
        ])->save();

        return $item->fresh();
    }

    protected function refreshPlannerAcknowledgementStatus(ProductRequest $request): ProductRequest
    {
        $request->loadMissing('items');

        $linkedItems = $request->items->filter(
            fn (ProductRequestItem $item) => ! empty($item->prItemId)
        );

        if ($linkedItems->isEmpty()) {
            return $request->fresh(['company', 'sector', 'items']);
        }

        $allStockLinked = $linkedItems->every(
            fn (ProductRequestItem $item) => ($item->fulfillmentSource ?? '') === 'stock'
        );

        $request->update([
            'isLinkedToPr' => true,
            'status' => $allStockLinked ? 'transfer' : 'acknowledged',
        ]);

        return $request->fresh(['company', 'sector', 'items']);
    }

protected function resolveProductUnitName(?Product $product, ?ProductRequestItem $item = null): ?string
    {
        if ($item?->unit?->name) {
            return (string) $item->unit->name;
        }

        if ($product?->unit?->name) {
            return (string) $product->unit->name;
        }

        return null;
    }

protected function resolveProductUnit(?Product $product): ?int
    {
        if (! $product) {
            return null;
        }

    if (is_object($product->unit ?? null) && isset($product->unit->id)) {
        return (int) $product->unit->id;
        }

    return $product->unitId ? (int) $product->unitId : null;
    }

    protected function roundQty(float $quantity): float
    {
        return round($quantity, 4);
    }

  
    //  Item Management
    

    public function addItem(PurchaseRequisition $pr, array $data): PurchaseRequisitionItem
    {
        return DB::transaction(function () use ($pr, $data) {

            $item = $pr->items()->create($this->normalizeItemPayload($data));

            $this->calculateTotals($pr);

            return $item;
        });
    }

    public function updateItem(PurchaseRequisitionItem $item, array $data): PurchaseRequisitionItem
    {
        $item->update($this->normalizeItemPayload(array_merge($item->getAttributes(), $data)));
        $this->calculateTotals($item->purchaseRequisition);

        return $item->fresh();
    }

    public function removeItem(PurchaseRequisitionItem $item): bool
    {
        $pr = $item->purchaseRequisition;
        $deleted = $item->delete();
        $this->calculateTotals($pr);

        return $deleted;
    }

  
    //  Status Management
    

    public function submit(PurchaseRequisition $pr, ?string $comments = null): PurchaseRequisition
    {
        if (! $pr->canSubmit()) {
            throw new \RuntimeException('Purchase requisition cannot be submitted');
        }

        return DB::transaction(function () use ($pr, $comments) {
            $pr->update([
                'status'      => 'submitted',
                'submittedBy' => Auth::id(),
                'submittedAt' => now(),
            ]);

            $this->createApprovalSteps($pr, $comments);

            // PCNS: the outbox row commits with the status change.
            $eventKey = \App\Pcns\Events::key('purchase_requisition.submitted');
            if (\App\Pcns\Outbox::enabled($eventKey)) {
                $record = \App\Pcns\Events::purchaseRequisition($pr->id);
                if ($record) {
                    \App\Pcns\Outbox::emit($eventKey, $record);
                }
            }

            return $pr->fresh(['approvals.assignedTo', 'approvals.actedBy']);
        });
    }

    public function approve(PurchaseRequisition $pr, int $userId, ?string $comments): PurchaseRequisition
    {
        if (! $pr->canApprove($userId)) {
            throw new \RuntimeException('You are not allowed to approve this purchase requisition');
        }

        $approval = $pr->approvals()
            ->where('status', 'pending')
            ->orderBy('stepOrder')
            ->firstOrFail();

        $approval->update([
            'status'        => 'approved',
            'actedByUserId' => $userId,
            'actedAt'       => now(),
            'comments'      => $comments,
        ]);

        if (!$pr->approvals()->where('status', 'pending')->exists()) {
            $pr->update([
                'status'     => 'approved',
                'approvedBy' => $userId,
                'approvedAt' => now(),
            ]);
        }

        return $pr->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    }

    public function reject(PurchaseRequisition $pr, int $userId, string $reason): PurchaseRequisition
    {
        if (! $pr->canApprove($userId)) {
            throw new \RuntimeException('You are not allowed to reject this purchase requisition');
        }

        $pr->update([
            'status'          => 'rejected',
            'rejectedBy'      => $userId,
            'rejectedAt'      => now(),
            'rejectionReason'=> $reason,
        ]);

        $pendingApprovals = $pr->approvals()->where('status', 'pending')->orderBy('stepOrder')->get();

        foreach ($pendingApprovals as $index => $approval) {
            $approval->update([
                'status' => $index === 0 ? 'rejected' : 'skipped',
                'actedByUserId' => $index === 0 ? $userId : $approval->actedByUserId,
                'actedAt' => $index === 0 ? now() : $approval->actedAt,
                'comments' => $index === 0 ? $reason : $approval->comments,
            ]);
        }

        return $pr->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    }

    public function cancel(PurchaseRequisition $pr): PurchaseRequisition
    {
        return DB::transaction(function () use ($pr) {
            if (
                $pr->purchaseOrders()
                    ->where('status', '!=', 'cancelled')
                    ->exists()
            ) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Cannot cancel: purchase order(s) exist for this requisition. Cancel or close POs first.',
                    ],
                ]);
            }

            $pr->rfqs()
                ->where('status', '!=', 'cancelled')
                ->get()
                ->each(fn ($rfq) => $rfq->cancel());

            if ($pr->isFromRecheck) {
                app(PurchaseRequisitionRecheckService::class)
                    ->revertForPr($pr);
            } else {
                $this->revertLinkedProductRequests($pr);
            }

            $pr->update([
                'status'    => 'cancelled',
                'updatedBy' => Auth::id(),
            ]);

            return $pr->fresh([
                'updater:id,name,username',
            ]);
        });
    }

    protected function revertLinkedProductRequests(PurchaseRequisition $pr): void
    {
        $pr->loadMissing(['items', 'productRequests']);

        $requestIds = $pr->productRequests->pluck('id');

        $requestIds = $requestIds
            ->merge(
                RequisitionRequest::query()
                    ->where('prId', $pr->id)
                    ->pluck('requestId'),
            )
            ->unique()
            ->filter()
            ->values();

        $prItemIds = $pr->items->pluck('id')->filter()->values();
        $requestItemIds = $pr->items->pluck('requestItemId')->filter()->values();

        $linkedRequestItems = ProductRequestItem::query()
            ->when(
                $requestItemIds->isNotEmpty() || $prItemIds->isNotEmpty(),
                function ($query) use ($requestItemIds, $prItemIds) {
                    $query->where(function ($inner) use ($requestItemIds, $prItemIds) {
                        if ($requestItemIds->isNotEmpty()) {
                            $inner->whereIn('id', $requestItemIds);
                        }
                        if ($prItemIds->isNotEmpty()) {
                            $inner->orWhereIn('prItemId', $prItemIds);
                        }
                    });
                },
                fn ($query) => $query->whereRaw('1 = 0'),
            )
            ->get();

        foreach ($linkedRequestItems as $item) {
            $requestIds->push((int) $item->requestId);

            $updates = ['prItemId' => null];

            if ($item->status === 'cancelled') {
                $baseQty = (float) ($item->approvedQty ?? $item->requestedQty ?? 0);
                $issuedQty = (float) ($item->issuedQty ?? 0);
                $updates['status'] = 'approved';
                $updates['pendingQty'] = $this->roundQty(max($baseQty - $issuedQty, 0));
            }

            $item->forceFill($updates)->save();
        }

        foreach ($requestIds->unique() as $requestId) {
            $request = ProductRequest::query()->find($requestId);

            if (! $request) {
                continue;
            }

            $request->approvals()->delete();
            $request->update([
                'status' => 'draft',
                'isLinkedToPr' => false,
                'submittedAt' => null,
                'submittedBy' => null,
                'approvedBy' => null,
                'approvedAt' => null,
            ]);
        }

        RequisitionRequest::query()->where('prId', $pr->id)->delete();
    }

    public function close(PurchaseRequisition $pr): PurchaseRequisition
    {
        $pr->update([
            'status'   => 'closed',
            'closedAt'=> now(),
        ]);

        return $pr;
    }

  
    //  Queries
    

    public function getPendingForApproval(int $userId): Collection
    {
        return PurchaseRequisition::whereHas('approvals', function ($q) use ($userId) {
            $q->where('assignedToUserId', $userId)
              ->where('status', 'pending');
        })->get();
    }

    public function getApprovedForRfq(): Collection
    {
        return PurchaseRequisition::where('status', 'approved')->get();
    }

    public function getApprovedForPo(): Collection
    {
        return PurchaseRequisition::whereIn('status', ['approved', 'rfq_created'])->get();
    }

    public function getByStatus(string $status): Collection
    {
        return PurchaseRequisition::where('status', $status)->get();
    }

  
    //  Analytics
    

    public function getPrAgingReport(): Collection
    {
        return PurchaseRequisition::selectRaw('
            id, prNo, status,
            DATEDIFF(COALESCE(closedAt, NOW()), prDate) as agingDays
        ')->get();
    }

    public function getPrToPoConversionRate(array $filters = []): array
    {
        $total = PurchaseRequisition::count();
        $converted = PurchaseRequisition::whereIn('status', [
            'po_created', 'fully_ordered'
        ])->count();

        return [
            'total_prs'      => $total,
            'converted_prs'  => $converted,
            'conversionRate' => $total > 0
                ? round(($converted / $total) * 100, 2)
                : 0,
        ];
    }

    public function getAnalytics(array $filters = []): array
    {
        return [
            'by_status' => PurchaseRequisition::selectRaw('status, COUNT(*) as total')
                ->groupBy('status')
                ->pluck('total', 'status'),
            'total_value' => PurchaseRequisition::sum('grandTotal'),
        ];
    }

  
    //  PR Number Generation
    

//     public function generatePrNo(int $companyId): string
// {
//     $year = now()->format('y');   
//     $month = now()->format('m');  

//     $prefix = "PR-{$year}{$month}";

//     $last = PurchaseRequisition::withTrashed()
//         ->where('prNo', 'like', "{$prefix}%")
//         ->lockForUpdate()
//         ->orderByDesc('id')
//         ->first();

//     $number = $last
//         ? intval(substr($last->prNo, strlen($prefix))) + 1
//         : 1;

//     return $prefix . $number;
// }

public function generatePrNo(): string
{
    return DB::transaction(function () {
        $prefix = 'PR-' . now()->format('ym');
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = PurchaseRequisition::withTrashed()
            ->where('prNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $nextSequence = $last
            ? ((int) substr($last->prNo, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
    });
}

  
    //  Update Progress
    

    /**
     * Sum awarded quotation quantities per purchase_requisition_items.id for this PR.
     *
     * @return array<int, float> prItemId => quantity
     */
    public function sumAwardedQuantityByPrItemId(PurchaseRequisition $pr): array
    {
        $prId = (int) $pr->id;
        $rfqIds = Rfq::query()->where('prId', $prId)->pluck('id');

        $rows = VendorQuotationItem::query()
            ->with(['quotation:id,prId,rfqId,status', 'rfqItem:id,prItemId'])
            ->where('isAwarded', true)
            ->whereHas('quotation', function ($q) use ($prId, $rfqIds) {
                $q->whereIn('status', ['selected', 'approved'])
                    ->where(function ($inner) use ($prId, $rfqIds) {
                        $inner->where('prId', $prId);
                        if ($rfqIds->isNotEmpty()) {
                            $inner->orWhereIn('rfqId', $rfqIds);
                        }
                    });
            })
            ->get(['id', 'quotationId', 'prItemId', 'rfqItemId', 'quantity', 'awardedQty']);

        $sums = [];
        foreach ($rows as $row) {
            $pid = (int) ($row->prItemId ?: $row->rfqItem?->prItemId);
            if ($pid <= 0) {
                continue;
            }
            $qty = $row->awardedQty !== null ? (float) $row->awardedQty : (float) $row->quantity;
            $sums[$pid] = ($sums[$pid] ?? 0) + $qty;
        }

        return $sums;
    }

    /**
     * Quoted demand coverage per PR line for active phone/PR quotations.
     * Coverage is SUM(MAX(quantity) per quotation group). Missing group ids
     * are treated as their own group keyed by quotation id.
     *
     * @param  array<int, int>  $prIds
     * @return array<int, float> prItemId => covered qty
     */
    public function sumPhonePrQuotedCoverageByPrItemId(
        array $prIds,
        ?int $excludeQuotationId = null,
        ?string $excludeGroupId = null,
    ): array {
        $prIds = array_values(array_unique(array_filter(array_map('intval', $prIds))));
        if ($prIds === []) {
            return [];
        }

        [$excludeGroupIds, $excludeQuotationIds] = $this->resolvePhonePrCoverageExclusions(
            $excludeQuotationId,
            $excludeGroupId,
        );

        $query = VendorQuotationItem::query()
            ->select([
                'vendor_quotation_items.prItemId',
                'vendor_quotation_items.quantity',
                'vendor_quotations.id as vqId',
                'vendor_quotations.quotationGroupId',
            ])
            ->join('vendor_quotations', 'vendor_quotations.id', '=', 'vendor_quotation_items.quotationId')
            ->join('purchase_requisition_items', 'purchase_requisition_items.id', '=', 'vendor_quotation_items.prItemId')
            ->whereIn('purchase_requisition_items.prId', $prIds)
            ->where('vendor_quotations.captureSource', 'phone_pr')
            ->whereNotIn('vendor_quotations.status', ['cancelled', 'rejected'])
            ->whereNull('vendor_quotations.deleted_at')
            ->whereNotNull('vendor_quotation_items.prItemId');

        if ($excludeGroupIds !== []) {
            $query->where(function (Builder $inner) use ($excludeGroupIds) {
                $inner->whereNull('vendor_quotations.quotationGroupId')
                    ->orWhereNotIn('vendor_quotations.quotationGroupId', $excludeGroupIds);
            });
        }

        if ($excludeQuotationIds !== []) {
            $query->whereNotIn('vendor_quotations.id', $excludeQuotationIds);
        }

        $byItemGroup = [];
        foreach ($query->get() as $row) {
            $prItemId = (int) $row->prItemId;
            if ($prItemId <= 0) {
                continue;
            }

            $groupKey = $row->quotationGroupId
                ? (string) $row->quotationGroupId
                : ('q:' . (int) $row->vqId);
            $qty = (float) $row->quantity;
            $current = $byItemGroup[$prItemId][$groupKey] ?? 0.0;
            if ($qty > $current) {
                $byItemGroup[$prItemId][$groupKey] = $qty;
            }
        }

        $coverage = [];
        foreach ($byItemGroup as $prItemId => $groups) {
            $coverage[(int) $prItemId] = array_sum($groups);
        }

        return $coverage;
    }

    public function manualQuoteRemainingQty(PurchaseRequisitionItem $prItem, float $coverage): float
    {
        return max(0, (float) ($prItem->quantity ?? 0) - $coverage);
    }

    /**
     * Keep approved PRs that still have unquoted phone/PR demand.
     */
    public function applyHasUnquotedManualQuotationDemand(
        Builder $query,
        ?int $includePrId = null,
        ?int $excludeQuotationId = null,
    ): void {
        [$excludeGroupIds, $excludeQuotationIds] = $this->resolvePhonePrCoverageExclusions($excludeQuotationId, null);
        $excludeGroupId = $excludeGroupIds[0] ?? null;

        $query->where(function (Builder $outer) use ($includePrId, $excludeGroupId, $excludeQuotationIds) {
            $outer->whereExists(function ($sub) use ($excludeGroupId, $excludeQuotationIds) {
                [$coverageSql, $bindings] = $this->phonePrQuotedCoverageSubselectSql($excludeGroupId, $excludeQuotationIds);
                $sub->selectRaw('1')
                    ->from('purchase_requisition_items as pri')
                    ->whereColumn('pri.prId', 'purchase_requisitions.id')
                    ->whereRaw("pri.quantity > COALESCE(({$coverageSql}), 0) + 0.0001", $bindings);
            });

            if ($includePrId) {
                $outer->orWhere('purchase_requisitions.id', $includePrId);
            }
        });
    }

    /**
     * Attach quotedQty / remainingQuoteQty / isQuoteComplete on loaded PR items.
     *
     * @param  iterable<int, PurchaseRequisition>|PurchaseRequisition  $requisitions
     */
    public function attachManualQuoteCoverageToRequisitions(
        mixed $requisitions,
        ?int $excludeQuotationId = null,
    ): void {
        $collection = $requisitions instanceof PurchaseRequisition
            ? collect([$requisitions])
            : collect($requisitions);

        $prIds = $collection
            ->map(fn ($pr) => (int) ($pr->id ?? 0))
            ->filter()
            ->unique()
            ->values()
            ->all();

        if ($prIds === []) {
            return;
        }

        $coverage = $this->sumPhonePrQuotedCoverageByPrItemId($prIds, $excludeQuotationId);

        foreach ($collection as $pr) {
            if (! $pr instanceof PurchaseRequisition || ! $pr->relationLoaded('items')) {
                continue;
            }

            foreach ($pr->items as $item) {
                $quoted = (float) ($coverage[(int) $item->id] ?? 0);
                $remaining = $this->manualQuoteRemainingQty($item, $quoted);
                $item->setAttribute('quotedQty', $quoted);
                $item->setAttribute('remainingQuoteQty', $remaining);
                $item->setAttribute('isQuoteComplete', $remaining <= 0.0001);
            }
        }
    }

    /**
     * @return array{0: array<int, string>, 1: array<int, int>}
     */
    public function resolvePhonePrCoverageExclusions(?int $excludeQuotationId, ?string $excludeGroupId): array
    {
        $groupIds = [];
        $quotationIds = [];

        if (is_string($excludeGroupId) && $excludeGroupId !== '') {
            $groupIds[] = $excludeGroupId;
        }

        if ($excludeQuotationId) {
            $quote = VendorQuotation::query()->find($excludeQuotationId);
            if ($quote) {
                if ($quote->quotationGroupId) {
                    $groupIds[] = (string) $quote->quotationGroupId;
                } else {
                    $quotationIds[] = (int) $quote->id;
                }
            }
        }

        return [
            array_values(array_unique($groupIds)),
            array_values(array_unique($quotationIds)),
        ];
    }

    /**
     * @param  array<int, int>  $excludeQuotationIds
     * @return array{0: string, 1: array<int, mixed>}
     */
    private function phonePrQuotedCoverageSubselectSql(?string $excludeGroupId, array $excludeQuotationIds): array
    {
        $sql = <<<'SQL'
SELECT SUM(g.max_qty)
FROM (
    SELECT MAX(vqi.quantity) AS max_qty
    FROM vendor_quotation_items AS vqi
    INNER JOIN vendor_quotations AS vq ON vq.id = vqi."quotationId"
    WHERE vqi."prItemId" = pri.id
      AND vq."captureSource" = 'phone_pr'
      AND vq.status NOT IN ('cancelled', 'rejected')
      AND vq.deleted_at IS NULL
SQL;

        $bindings = [];

        if ($excludeGroupId) {
            $sql .= ' AND vq."quotationGroupId" IS DISTINCT FROM ?::uuid';
            $bindings[] = $excludeGroupId;
        }

        foreach ($excludeQuotationIds as $id) {
            $sql .= ' AND vq.id <> ?';
            $bindings[] = (int) $id;
        }

        $sql .= <<<'SQL'

    GROUP BY COALESCE(vq."quotationGroupId"::text, CONCAT('q:', vq.id::text))
) AS g
SQL;

        return [$sql, $bindings];
    }

    public function resolvePrLineRemainingQty(PurchaseRequisitionItem $prItem): float
    {
        if ($prItem->pendingQty !== null && $prItem->pendingQty !== '') {
            return max(0, (float) $prItem->pendingQty);
        }

        $quantity = (float) ($prItem->quantity ?? 0);
        $ordered = (float) ($prItem->orderedQty ?? 0);

        return max(0, $quantity - $ordered);
    }

    public function assertQuantityWithinPrLineRemaining(
        PurchaseRequisitionItem $prItem,
        float $quantity,
        string $fieldKey,
        string $message = 'Quantity cannot exceed the remaining quantity on the purchase requisition line.',
    ): void {
        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                $fieldKey => ['Quantity must be greater than zero.'],
            ]);
        }

        $remaining = $this->resolvePrLineRemainingQty($prItem);

        if ($quantity > $remaining + 0.0001) {
            throw ValidationException::withMessages([
                $fieldKey => [$message],
            ]);
        }
    }

    public function updateOrderedProgress(PurchaseRequisition $pr): void
    {
        $baseStatus = $this->resolveBaseOrderedStatus($pr);
        $pr->load('items');

        $totalQty = (float) $pr->items->sum('quantity');
        $orderedSum = (float) $pr->items->sum('orderedQty');
        $orderedPct = $totalQty > 0
            ? round(($orderedSum / $totalQty) * 100, 2)
            : 0;

        $awardedByPrItem = $this->sumAwardedQuantityByPrItemId($pr);
        $procurementSum = 0.0;
        foreach ($pr->items as $item) {
            $qty = (float) $item->quantity;
            $ord = (float) ($item->orderedQty ?? 0);
            $awd = (float) ($awardedByPrItem[$item->id] ?? 0);
            $procurementSum += min($qty, max($ord, $awd));
        }
        $procurementPct = $totalQty > 0
            ? min(100, round(($procurementSum / $totalQty) * 100, 2))
            : 0;

        $allLinesFullyOrdered = $pr->items->isNotEmpty()
            && $pr->items->every(fn (PurchaseRequisitionItem $item) => $item->status === 'fully_ordered');

        $pr->update([
            'orderedPercentage' => $orderedPct,
            'procurementProgressPercentage' => $procurementPct,
            'status' => match (true) {
                $allLinesFullyOrdered => 'fully_ordered',
                ($orderedPct > 0.0 || $procurementPct > 0.0) => 'partially_ordered',
                default => $baseStatus,
            },
        ]);
    }

    protected function resolveBaseOrderedStatus(PurchaseRequisition $pr): string
    {
        if (in_array($pr->status, ['draft', 'submitted', 'rejected', 'cancelled', 'closed'], true)) {
            return $pr->status;
        }

        $hasActiveRfq = $pr->rfqs()
            ->where('status', '!=', 'cancelled')
            ->exists();

        return $hasActiveRfq ? 'rfq_created' : 'approved';
    }

  
    //  Helpers
    

   public function calculateTotals(PurchaseRequisition $pr): void
{
    $totals = $pr->items()->selectRaw('
        SUM("amount") as amount,
        SUM("taxAmount") as tax,
        SUM("totalAmount") as total
    ')->first();

    $pr->update([
        'totalAmount' => $totals->amount ?? 0,
        'taxAmount'   => $totals->tax ?? 0,
        'grandTotal'  => $totals->total ?? 0,
    ]);
}

    public function createFromRequests(array $requestIds, array $prData): PurchaseRequisition
{
    return DB::transaction(function () use ($requestIds, $prData) {

        // Fetch approved product requests that aren't already linked to a PR
        $requests = ProductRequest::with(['items.unit', 'items.product', 'items.product.unit'])
            ->whereIn('id', $requestIds)
            ->where('status', 'approved')
            ->whereDoesntHave('requisitions')
            ->get();

        if ($requests->isEmpty()) {
            throw new \RuntimeException('No convertible requests found');
        }

        // Map companyId to key expected by create()
        if (!isset($prData['company'])) {
            $prData['company'] = $prData['companyId'] ?? null;
        }

        // Create the PR
        $pr = $this->create($prData + [
            'isFromRequests'      => true,
            'linkedRequestsCount' => $requests->count(),
        ]);

        foreach ($requests as $request) {
    foreach ($request->items as $item) {
        $this->addItem($pr, [
            'productId'      => $item->productId,
            'quantity'       => $item->requestedQty, 
            'orderedQty'     => 0,
            'uomId'          => app(UomResolverService::class)->resolveUomId(
                $item->uomId,
                $item->unit?->name ?? null,
                (int) $item->productId,
                (int) $pr->companyId
            ),
            'conversionFactor' => 1,
            'baseQuantity'   => (float) $item->requestedQty,
            'estimatedPrice' => $item->estimatedUnitPrice, 
            'specifications' => $item->specifications,
            'remarks'        => $item->remarks,
            'requestItemId'  => $item->id,
        ]);
    }
            RequisitionRequest::create([
                'prId'      => $pr->id,
                'requestId' => $request->id,
            ]);
        }

        // Return fresh PR with items
        return $pr->fresh(['items.product', 'productRequests']);
    });
}

public function convertFromRequests(array $requestIds, array $prData): PurchaseRequisition
{
    return $this->createFromRequests($requestIds, $prData);

}

public function getPendingApprovalsForUser($user): Collection
{
    if ($user?->isSuperAdmin || $user?->isAdmin) {
        return PurchaseRequisition::whereHas('approvals', function ($query) {
            $query->where('status', 'pending');
        })->get();
    }

    return PurchaseRequisition::whereHas('approvals', function ($query) use ($user) {
        $query->where('assignedToUserId', $user->id)
            ->where('status', 'pending');
    })->get();
}

protected function createApprovalSteps(PurchaseRequisition $pr, ?string $comments = null): void
{
    $pr->approvals()->delete();

    $approverId = User::query()
        ->where(function ($query) {
            $query->where('isSuperAdmin', true)
                ->orWhere('isAdmin', true);
        })
        ->where('id', '!=', (int) $pr->submittedBy)
        ->orderBy('id')
        ->value('id');

    if (! $approverId) {
        $approverId = User::query()
            ->where(function ($query) {
                $query->where('isSuperAdmin', true)
                    ->orWhere('isAdmin', true);
            })
            ->orderBy('id')
            ->value('id');
    }

    if (! $approverId) {
        throw new \RuntimeException('Unable to resolve a requisition approver');
    }

    $pr->approvals()->create([
        'stepOrder' => 1,
        'stepName' => 'Administrative Approval',
        'assignedToUserId' => $approverId,
        'status' => 'pending',
        'assignedAt' => now(),
        'comments' => $comments,
    ]);
}

/**
 * Merge planner product-request reference rows per request id (sums qty).
 *
 * @param  array<int, array<string, mixed>>  $references
 */
protected function accumulatePlannerReference(array &$references, int $requestId, array $entry): void
{
    if (! isset($references[$requestId])) {
        $references[$requestId] = $entry;

        return;
    }

    $existing = $references[$requestId];
    $existingQty = (float) ($existing['qty'] ?? 0);
    $entryQty = (float) ($entry['qty'] ?? 0);

    $references[$requestId] = array_merge($existing, $entry, [
        'qty' => $this->roundQty($existingQty + $entryQty),
    ]);
}

/**
 * Merge direct planner reference rows per sector/product key (sums qty).
 *
 * @param  array<string, array<string, mixed>>  $references
 */
protected function accumulateDirectPlannerReference(array &$references, string $key, array $entry): void
{
    if (! isset($references[$key])) {
        $references[$key] = $entry;

        return;
    }

    $existing = $references[$key];
    $existingQty = (float) ($existing['qty'] ?? 0);
    $entryQty = (float) ($entry['qty'] ?? 0);

    $references[$key] = array_merge($existing, $entry, [
        'qty' => $this->roundQty($existingQty + $entryQty),
    ]);
}

    /**
     * Build planner base title: one "Category — RequestNo" line per unique combination.
     *
     * @param  array<int, array<string, mixed>>  $lineOperations
     */
    // private function buildPlannerBaseTitle(array $lineOperations): string
    // {
    //     $seen = [];
    //     $titles = [];

    //     foreach ($lineOperations as $operation) {
    //         $categoryId = $operation['categoryId'] ?? '';
    //         $categoryName = trim((string) ($operation['categoryName'] ?? 'Uncategorized'));
    //         $requestId = (int) ($operation['request']->id ?? 0);
    //         $requestNo = trim((string) ($operation['requestNo'] ?? ''));
    //         if ($requestNo === '' && $requestId > 0) {
    //             $requestNo = 'Request #' . $requestId;
    //         }

    //         $key = $categoryId . ':' . $categoryName . '|' . $requestId . ':' . $requestNo;
    //         if (isset($seen[$key])) {
    //             continue;
    //         }

    //         $seen[$key] = true;
    //         $titles[] = $categoryName . ' — ' . $requestNo;
    //     }

    //     $combined = trim(implode("\n", $titles));

    //     if ($combined === '') {
    //         return '';
    //     }

    //     if (strlen($combined) > 255) {
    //         return substr($combined, 0, 252) . '...';
    //     }

    //     return $combined;
    // }

    /**
 * Build the title for one planner PR group: "Category — REQ-1, REQ-2".
 * Lists only this group's requests and never exceeds 255 characters.
 *
 * @param  array<int|string, int>  $requestIds  Request ids belonging to this group
 * @param  array<int, string>      $requestNoById  Map of request id => request number
 */
private function buildGroupTitle(string $categoryName, array $requestIds, array $requestNoById): string
{
    $categoryName = trim($categoryName) !== '' ? trim($categoryName) : 'Uncategorized';

    $requestNos = collect($requestIds)
        ->map(fn ($rid) => $requestNoById[(int) $rid] ?? 'Request #' . (int) $rid)
        ->unique()
        ->values();

    $title = $requestNos->isEmpty()
        ? 'Demand Planning - ' . $categoryName
        : $categoryName . ' — ' . $requestNos->implode(', ');

    return \Illuminate\Support\Str::limit($title, 255, '...');
}

private function buildPlannerBaseTitle(array $lineOperations): string
{
    $seen = [];
    $titles = [];

    foreach ($lineOperations as $operation) {
        $categoryId = $operation['categoryId'] ?? '';
        $categoryName = trim((string) ($operation['categoryName'] ?? 'Uncategorized'));
        $requestId = (int) ($operation['request']->id ?? 0);
        $requestNo = trim((string) ($operation['requestNo'] ?? ''));
        if ($requestNo === '' && $requestId > 0) {
            $requestNo = 'Request #' . $requestId;
        }

        $key = $categoryId . ':' . $categoryName . '|' . $requestId . ':' . $requestNo;
        if (isset($seen[$key])) {
            continue;
        }

        $seen[$key] = true;
        $titles[] = $categoryName . ' — ' . $requestNo;
    }

    return trim(implode("\n", $titles));
}

/**
 * Map each planner source {@see ProductRequestItem} id to the PR line carrying traceability.
 *
 * @param  Collection<int, PurchaseRequisition>  $createdRequisitions
 * @param  Collection<int, ProductRequestItem>  $requestItemsById
 * @return array<int, int>
 */
protected function buildPlannerPrItemMap(Collection $createdRequisitions, Collection $requestItemsById): array
{
    if ($createdRequisitions->isEmpty()) {
        return [];
    }

    $prIds = $createdRequisitions->pluck('id')->filter()->values()->all();
    $prItems = PurchaseRequisitionItem::query()
        ->whereIn('prId', $prIds)
        ->whereNotNull('requestItemId')
        ->get();

    $byRequestItem = $prItems->groupBy(fn (PurchaseRequisitionItem $pi) => (int) $pi->requestItemId);
    $map = [];

    foreach ($requestItemsById as $item) {
        $itemId = (int) $item->id;
        $chosen = $byRequestItem->get($itemId, collect())->first();
        if ($chosen) {
            $map[$itemId] = (int) $chosen->id;
        }
    }

    return $map;
}

protected function normalizeItemPayload(array $item): array
{
    $item = app(UnitConversionService::class)->normalizeLineItem(
        $item,
        isset($item['productId']) ? (int) $item['productId'] : null,
        isset($item['companyId']) ? (int) $item['companyId'] : null,
        null,
        'purchase'
    );
    $quantity = (float) ($item['quantity'] ?? 0);
    $orderedQty = (float) ($item['orderedQty'] ?? 0);
    $estimatedPrice = (float) ($item['estimatedPrice'] ?? 0);
    $taxRate = (float) ($item['taxRate'] ?? 0);
    $amount = $quantity * $estimatedPrice;
    $taxAmount = $amount * ($taxRate / 100);

    return [
        ...$item,
        'orderedQty' => $orderedQty,
        'pendingQty' => max(0, $quantity - $orderedQty),
        'estimatedPrice' => $estimatedPrice,
        'amount' => $amount,
        'taxRate' => $taxRate,
        'taxAmount' => $taxAmount,
        'totalAmount' => $amount + $taxAmount,
        'status' => $item['status'] ?? 'pending',
        'conversionFactor' => (float) ($item['conversionFactor'] ?? 1),
        'baseQuantity' => (float) ($item['baseQuantity'] ?? ($quantity * (float) ($item['conversionFactor'] ?? 1))),
    ];
}
}