<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\UnitConversionService;
use App\Http\Requests\ProductRequest;
use App\Http\Resources\ProductResource;
use App\Http\Resources\ProductSelectorResource;
use App\Http\Resources\VendorProductPriceResource;
use App\Models\Brand;
use App\Models\Product;
use App\Models\ProductAllowedUom;
use App\Models\Category;
use App\Models\SubCategory;
use App\Models\ChildCategory;
use App\Models\VendorProductPrice;
use App\Services\ProductStockService;
use App\Services\ProductUomEditGuardService;
use App\Services\ProductUnitCascadeService;
use Illuminate\Http\Request;
use App\Models\UserActivity;
use App\Traits\UploadAble;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Illuminate\Http\JsonResponse;

class ProductController extends Controller
{
    use UploadAble;

    public function __construct(
        private ProductStockService $productStockService,
        private ProductUomEditGuardService $productUomEditGuardService,
        private ProductUnitCascadeService $productUnitCascadeService,
    ) {
    }

    private function resolveSalesEndpointId(Request $request): ?int
    {
        $value = $request->input('salesEndpointId', $request->input('sectorId'));

        return is_numeric($value) ? (int) $value : null;
    }

    private function resolveBooleanInput(Request $request, string $key, mixed $fallback = false): bool
    {
        return $request->exists($key) ? $request->boolean($key) : (bool) $fallback;
    }

    /**
     * Secret product names are controlled centrally by the Product permission.
     *
     * Authorized users receive both secretCode + productName.
     * Unauthorized users receive secretCode, while productName/shortName are
     * redacted for products flagged with isSecretCode = true.
     */
    private const VIEW_SECRET_PRODUCT_PERMISSION = 'product.view_secret_name';

    private function canViewSecretProductName(): bool
    {
       $user = auth()->user();

    if (!$user) {
        return false;
    }

    // Super Admin / Admin bypass
    if (($user->isSuperAdmin ?? false) || ($user->isAdmin ?? false)) {
        return true;
    }

    // Preferred path: Laravel Gate / Spatie Permission integration.
    try {
        if ($user->can(self::VIEW_SECRET_PRODUCT_PERMISSION)) {
            return true;
        }
    } catch (\Throwable $e) {
        // Fall through to compatibility checks below.
    }

    // Compatibility with this app's own role/permission helper.
    if (method_exists($user, 'hasRolePermission')) {
        try {
            if ($user->hasRolePermission(self::VIEW_SECRET_PRODUCT_PERMISSION)) {
                return true;
            }
        } catch (\Throwable $e) {
            // Fall through to the checks below.
        }
    }
        // Compatibility with applications that expose a permissions relation
        // or array instead of registering permissions through Gate.
        try {
            $permissions = collect($user->permissions ?? []);

            return $permissions->contains(function ($permission) {
                if (is_string($permission)) {
                    return $permission === self::VIEW_SECRET_PRODUCT_PERMISSION;
                }

                $value = $permission->name
                    ?? $permission->slug
                    ?? $permission->permission
                    ?? $permission->permissionName
                    ?? null;

                return $value === self::VIEW_SECRET_PRODUCT_PERMISSION;
            });
        } catch (\Throwable $e) {
            return false;
        }
    }

    private function protectSecretProductForResponse(?Product $product, ?bool $canViewSecretName = null): ?Product
    {
        if (!$product) {
            return null;
        }

        $canViewSecretName ??= $this->canViewSecretProductName();
        $isSecret = (bool) ($product->isSecretCode ?? false);

        // Always normalize these attributes so ProductResource / direct JSON
        // responses have a predictable contract.
        $product->setAttribute('isSecretCode', $isSecret);
        $product->setAttribute('secretCode', $isSecret ? $product->secretCode : null);

        if ($isSecret && !$canViewSecretName) {
            // Do not send the real name (or short-name alias) to an
            // unauthorized client. This is backend enforcement, not merely UI masking.
            $product->setAttribute('productName', null);
            $product->setAttribute('shortName', null);
        }

        return $product;
    }

    private function protectSecretProductsForResponse($products)
    {
        $canViewSecretName = $this->canViewSecretProductName();

        $collection = method_exists($products, 'getCollection')
            ? $products->getCollection()
            : collect($products);

        $collection->each(function ($product) use ($canViewSecretName) {
            if ($product instanceof Product) {
                $this->protectSecretProductForResponse($product, $canViewSecretName);
            }
        });

        return $products;
    }

    private function protectSecretProductArrayForResponse(array $product, ?bool $canViewSecretName = null): array
    {
        $canViewSecretName ??= $this->canViewSecretProductName();
        $isSecret = (bool) ($product['isSecretCode'] ?? false);

        $product['isSecretCode'] = $isSecret;
        $product['secretCode'] = $isSecret ? ($product['secretCode'] ?? null) : null;

        if ($isSecret && !$canViewSecretName) {
            $product['productName'] = null;
            if (array_key_exists('shortName', $product)) {
                $product['shortName'] = null;
            }
        }

        return $product;
    }

    /**
     * Visible-name search used by the productName filter.
     *
     * Non-secret product: productName is searchable.
     * Secret + permission: productName OR secretCode is searchable.
     * Secret + no permission: ONLY secretCode is searchable.
     */
    private function applyVisibleProductNameSearch($query, string $value, string $operator = 'ILIKE'): void
    {
        $term = '%' . trim($value) . '%';
        $canViewSecretName = $this->canViewSecretProductName();

        $query->where(function ($outer) use ($term, $operator, $canViewSecretName) {
            $outer
                ->where(function ($normal) use ($term, $operator) {
                    $normal
                        ->where(function ($visibility) {
                            $visibility->where('isSecretCode', false)
                                ->orWhereNull('isSecretCode');
                        })
                        ->where('productName', $operator, $term);
                })
                ->orWhere(function ($secret) use ($term, $operator, $canViewSecretName) {
                    $secret->where('isSecretCode', true)
                        ->where(function ($fields) use ($term, $operator, $canViewSecretName) {
                            $fields->where('secretCode', $operator, $term);

                            if ($canViewSecretName) {
                                $fields->orWhere('productName', $operator, $term);
                            }
                        });
                });
        });
    }

    /**
     * Generic selector search. For a secret product without permission, the
     * query is deliberately restricted to secretCode only.
     */
    private function applyVisibleProductSelectorSearch($query, string $value): void
    {
        $term = '%' . trim($value) . '%';
        $canViewSecretName = $this->canViewSecretProductName();

        $query->where(function ($outer) use ($term, $canViewSecretName) {
            $outer
                ->where(function ($normal) use ($term) {
                    $normal
                        ->where(function ($visibility) {
                            $visibility->where('isSecretCode', false)
                                ->orWhereNull('isSecretCode');
                        })
                        ->where(function ($fields) use ($term) {
                            $fields->where('productName', 'ILIKE', $term)
                                ->orWhere('shortName', 'ILIKE', $term)
                                ->orWhere('productId', 'ILIKE', $term);
                        });
                })
                ->orWhere(function ($secret) use ($term, $canViewSecretName) {
                    $secret->where('isSecretCode', true)
                        ->where(function ($fields) use ($term, $canViewSecretName) {
                            $fields->where('secretCode', 'ILIKE', $term);

                            if ($canViewSecretName) {
                                $fields->orWhere('productName', 'ILIKE', $term)
                                    ->orWhere('shortName', 'ILIKE', $term)
                                    ->orWhere('productId', 'ILIKE', $term);
                            }
                        });
                });
        });
    }


    /**
 * Rank search results:
 * 0 = name is exactly the term        (name "36")
 * 1 = name starts with the term       (name "36 - feed medicine")
 * 2 = productId matches the term      (P2619036 ends with / contains 36)
 * 3 = name contains the term
 * 4 = anything else (shortName / secretCode match)
 *
 * Secret products without permission rank on secretCode, never on productName,
 * so ordering can't leak the hidden name.
 */
    private function applyProductSearchRanking($query, string $value): void
    {
        $raw  = mb_strtolower(trim($value));
        $like = addcslashes($raw, '\\%_');

        $nameExpr = $this->canViewSecretProductName()
            ? '"productName"'
            : 'CASE WHEN COALESCE("isSecretCode", false) = true THEN "secretCode" ELSE "productName" END';

        $query->orderByRaw(
            "CASE
                WHEN LOWER(TRIM({$nameExpr})) = ?            THEN 0
                WHEN {$nameExpr} ILIKE ?                     THEN 1
                WHEN \"productId\" ILIKE ?                   THEN 2
                WHEN {$nameExpr} ILIKE ?                     THEN 3
                ELSE 4
            END",
            [$raw, $like . '%', '%' . $like . '%', '%' . $like . '%']
        );
        // within the same rank: numeric-looking names sort naturally (3, 18, 36), then A-Z
        $query->orderByRaw("LENGTH({$nameExpr}) ASC")
            ->orderByRaw("{$nameExpr} ASC");
    }


    private function productRelations(): array
    {
        return [
            'preferredVendor',
            'company',
            'category',
            'subCategory',
            'childCategory',
            'unit',
            'uomGroup',
            'allowedUoms.unit',
            'createdBy',
            'approvedBy',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
            'brandRecord',
            'brandRecord.category',
        ];
    }

    public function unitOptions(Request $request, $id)
    {
        $usage = (string) $request->query('usage', 'purchase');
        $vendorId = $request->query('vendorId');

        $options = app(UnitConversionService::class)->unitOptions(
            (int) $id,
            $usage,
            $vendorId ? (int) $vendorId : null
        );

        return response()->json(['data' => $options]);
    }

    public function uomEditContext($id)
    {
        $product = Product::with(['unit', 'allowedUoms'])->find($id);

        if (!$product) {
            return response()->json(['message' => 'Product not found'], 404);
        }

        return response()->json([
            'data' => $this->productUomEditGuardService->buildContext($product),
        ]);
    }

    private function clearFoundationPackCache(?int $userId = null): void
    {
        $userId = $userId ?? auth()->id();

        if ($userId) {
            Cache::forget("scm.foundation-pack.v1:{$userId}");
        }
    }

    private function syncProductUomSettings(Product $product, Request $request): void
    {
        if (!$request->has('allowedUomIds')) {
            return;
        }

        $ids = collect($request->input('allowedUomIds', []))
            ->filter(fn ($id) => is_numeric($id))
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        ProductAllowedUom::query()->where('productId', $product->id)->delete();

        foreach ($ids as $unitId) {
            ProductAllowedUom::create([
                'productId' => $product->id,
                'unitId' => $unitId,
            ]);
        }
    }

    private function normalizeBrandName(string $value): string
    {
        return preg_replace('/\s+/', ' ', trim($value)) ?: trim($value);
    }

    private function resolveBrandCategoryId(Product $product, Request $request): ?int
    {
        $categoryId = $request->input('categoryId', $product->categoryId);

        return is_numeric($categoryId) ? (int) $categoryId : null;
    }

    private function ensureBrandCategoryContext(?int $categoryId): int
    {
        if ($categoryId !== null) {
            return $categoryId;
        }

        throw ValidationException::withMessages([
            'categoryId' => ['Select a category before assigning a brand.'],
        ]);
    }

    private function ensureBrandMatchesCategory(Brand $brand, int $categoryId): void
    {
        if ((int) $brand->categoryId !== $categoryId) {
            throw ValidationException::withMessages([
                'brandId' => ['The selected brand does not belong to the chosen category.'],
            ]);
        }
    }

    private function assignBrand(Product $product, Brand $brand): void
    {
        $product->brandId = $brand->id;
        $product->brand = $brand->name;
    }

    private function findBrandByName(string $value, int $categoryId): ?Brand
    {
        $normalized = $this->normalizeBrandName($value);

        return Brand::query()
            ->where('categoryId', $categoryId)
            ->whereRaw('LOWER(name) = ?', [strtolower($normalized)])
            ->first();
    }

    // private function syncBrandAssignment(Product $product, Request $request, bool $preserveExisting = false): void
    // {
    //     if (!$request->exists('brandId') && !$request->exists('brand') && $preserveExisting) {
    //         $requestedCategoryId = $this->resolveBrandCategoryId($product, $request);

    //         if (
    //             $requestedCategoryId !== null
    //             && (int) ($product->categoryId ?? 0) !== $requestedCategoryId
    //             && $product->brandId !== null
    //         ) {
    //             $brand = $product->relationLoaded('brandRecord')
    //                 ? $product->brandRecord
    //                 : Brand::query()->find($product->brandId);

    //             if ($brand) {
    //                 $this->ensureBrandMatchesCategory($brand, $this->ensureBrandCategoryContext($requestedCategoryId));
    //             }
    //         }

    //         return;
    //     }

    //     $brandId = $request->input('brandId');
    //     $categoryId = $this->resolveBrandCategoryId($product, $request);

    //     if ($brandId !== null && $brandId !== '') {
    //         $brand = Brand::query()->find((int) $brandId);

    //         if ($brand) {
    //             $this->ensureBrandMatchesCategory($brand, $this->ensureBrandCategoryContext($categoryId));
    //             $this->assignBrand($product, $brand);
    //             return;
    //         }
    //     }

    //     $brandValue = trim((string) $request->input('brand', ''));

    //     if ($brandValue === '') {
    //         $product->brandId = null;
    //         $product->brand = null;
    //         return;
    //     }

    //     $categoryId = $this->ensureBrandCategoryContext($categoryId);

    //     if (is_numeric($brandValue)) {
    //         $brand = Brand::query()->find((int) $brandValue);

    //         if ($brand) {
    //             $this->ensureBrandMatchesCategory($brand, $categoryId);
    //             $this->assignBrand($product, $brand);
    //             return;
    //         }
    //     }

    //     $brand = $this->findBrandByName($brandValue, $categoryId);

    //     if (!$brand) {
    //         $brand = Brand::create([
    //             'categoryId' => $categoryId,
    //             'name' => $this->normalizeBrandName($brandValue),
    //         ]);
    //     }

    //     $this->assignBrand($product, $brand);
    // }

private function syncBrandAssignment(
    Product $product,
    Request $request,
    bool $preserveExisting = false
): void {
    // If neither brand nor brandId was sent during update,
    // keep the existing brand.
    if (
        !$request->exists('brandId') &&
        !$request->exists('brand') &&
        $preserveExisting
    ) {
        return;
    }

    $brandId = $request->input('brandId');
    $brandValue = trim((string) $request->input('brand', ''));

    // If brandId is provided, use the existing Brand record.
    if ($brandId !== null && $brandId !== '') {
        $categoryId = $this->resolveBrandCategoryId($product, $request);

        $brand = Brand::query()->find((int) $brandId);

        if (!$brand) {
            throw ValidationException::withMessages([
                'brandId' => ['The selected brand does not exist.'],
            ]);
        }

        $this->ensureBrandMatchesCategory(
            $brand,
            $this->ensureBrandCategoryContext($categoryId)
        );

        $this->assignBrand($product, $brand);

        return;
    }

    // Brand is optional.
    // If brand is empty/null, remove the brand association.
    if ($brandValue === '') {
        $product->brandId = null;
        $product->brand = null;

        return;
    }

    // If a brand name was entered manually,
    // find or create it under the selected category.
    $categoryId = $this->ensureBrandCategoryContext(
        $this->resolveBrandCategoryId($product, $request)
    );

    $brand = $this->findBrandByName($brandValue, $categoryId);

    if (!$brand) {
        $brand = Brand::create([
            'categoryId' => $categoryId,
            'name' => $this->normalizeBrandName($brandValue),
        ]);
    }

    $this->assignBrand($product, $brand);
}



    public function index(Request $request)
     {

      $productId = $request->productId ?? null;
      $productName = $request->productName ?? null;
      $categoryId = $request->categoryId ?? null;
      $subCategoryId = $request->subCategoryId ?? null;
      $childCategoryId = $request->childCategoryId ?? null;
      $status = $request->status ?? null;
      $oldProductId = $request->oldProductId ?? null;


    $query = Product::query()->with($this->productRelations());

      // Filter by productId
         if ($productId) {
        $query->where('productId', 'LIKE', '%' . $productId . '%');
      }

      // Permission-aware product-name filter. Secret products can only be
      // found by their real productName when the user has product.view_secret_name.
      if ($productName) {
        $this->applyVisibleProductNameSearch($query, (string) $productName, 'ILIKE');
      }


      // Filter by categoryId
      if ($categoryId) {
        $query->where('categoryId', $categoryId);
      }


      // Filter by subCategoryId
      if ($subCategoryId) {
        $query->where('subCategoryId', $subCategoryId);
      }

      // Filter by childCategoryId
      if ($childCategoryId) {
        $query->where('childCategoryId', $childCategoryId);
      }

      // Filter by status
      if ($status) {
        $query->where('status', $status);
      }

      // Filter by oldProductId
      if ($oldProductId) {
        $query->where('oldProductId', 'LIKE', '%' . $oldProductId . '%');
      }

            $limit = max(1, min((int) $request->input('limit', 50), 100));


    $products = $query->latest()->orderBy('id', 'desc')->paginate($limit);
      $this->protectSecretProductsForResponse($products);

      return response()->json([
        'message' => 'Success!',
        'data' => ProductResource::collection($products),
        'meta' => [
          'current_page' => $products->currentPage(),
          'last_page'    => $products->lastPage(),
          'per_page'     => $products->perPage(),
          'total'        => $products->total(),
        ],
      ], 200);
    }

        public function selector(Request $request)
        {
            $limit = max(1, min((int) $request->input('limit', 10000), 10000));
            $status = $request->input('status', 'approved');

            $query = Product::query()
            ->with([
                'unit:id,name',
                'allowedUoms.unit:id,name',
                'category:id,name',
                'subCategory:id,subCategoryName,categoryId',
                'childCategory:id,childCategoryName,subCategoryId',
            ])
                ->select(
                    'id',
                    'productId',
                    'productName',
                    'isSecretCode',
                    'secretCode',
                    'shortName',
                    'unitId',
                    'uomGroupId',
                    'defaultPurchaseUomId',
                    'defaultIssueUomId',
                    'isScaleable',
                    'isPersonal',
                    'categoryId',
                    'subCategoryId',
                    'childCategoryId',
                    'brandId',
                    'brand',
                    'companyId',
                    'productType',
                    'status',
                    'basePrice',
                    'lastPurchasePrice',
                    'averagePurchasePrice',
                    'overHeadCost',
                )
                ->when($request->filled('productId'), fn ($builder) => $builder->where('productId', 'ILIKE', '%' . $request->input('productId') . '%'))
                ->when($request->filled('productName'), function ($builder) use ($request) {
                    $this->applyVisibleProductNameSearch(
                        $builder,
                        (string) $request->input('productName'),
                        'ILIKE'
                    );
                })
                ->when($request->filled('search'), function ($builder) use ($request) {
                    $this->applyVisibleProductSelectorSearch(
                        $builder,
                        (string) $request->input('search')
                    );
                })
                ->when($request->filled('categoryId'), fn ($builder) => $builder->where('categoryId', $request->input('categoryId')))
                ->when($request->filled('subCategoryId'), fn ($builder) => $builder->where('subCategoryId', $request->input('subCategoryId')))
                ->when($request->filled('childCategoryId'), fn ($builder) => $builder->where('childCategoryId', $request->input('childCategoryId')))
                // Restrict to products that actually have available stock in the given sector.
                // hasStock defaults to true whenever sectorId is present, so callers get
                // sector-scoped results without needing to pass an extra flag.
                ->when($request->filled('sectorId') && $request->boolean('hasStock', true), function ($builder) use ($request) {
                    $productIds = $this->productStockService->getProductIdsWithStock(
                        (int) $request->input('sectorId'),
                        $request->input('batchNo'),
                        $request->input('lotNo')
                    );

                    // whereIn([]) matches everything in some Laravel versions when the array
                    // is empty via query bindings edge cases, so force a no-match explicitly.
                    $builder->whereIn('id', $productIds ?: [0]);
                });

            if ($status && $status !== 'all') {
                $query->where('status', $status);
            }

           
            // $products = $query->latest()->orderBy('id', 'desc')->paginate($limit);

            if ($request->filled('search')) {
                $this->applyProductSearchRanking($query, (string) $request->input('search'));
                $query->orderBy('id', 'desc');
            } else {
                $query->latest()->orderBy('id', 'desc');
            }
            $products = $query->paginate($limit);
            $this->protectSecretProductsForResponse($products);

            return response()->json([
                'message' => 'Success!',
                'data' => ProductResource::collection($products),
                'categories' => Category::select('id', 'name')->get(),
                'subCategories' => SubCategory::select('id', 'subCategoryName', 'categoryId')->get(),
                'childCategories' => ChildCategory::select('id', 'childCategoryName', 'subCategoryId')->get(),
                'meta' => [
                    'current_page' => $products->currentPage(),
                    'last_page'    => $products->lastPage(),
                    'per_page'     => $products->perPage(),
                    'total'        => $products->total(),
                ],
            ], 200);
        }

    public function store(ProductRequest $request)
    {
        try {

          $product = new Product();

          $product->productId = $request->productId;
          $product->productName = $request->productName;
          $product->isSecretCode = $this->resolveBooleanInput($request, 'isSecretCode', false);
            $product->secretCode = $product->isSecretCode ? $request->secretCode : null;
          $product->productType = $request->productType;
          $product->sn = $request->boolean('sn') ? 1 : 0;
          $product->qrCode = $request->boolean('qrCode') ? 1 : 0;
          $product->batchNo = $request->batchNo;
          $this->syncBrandAssignment($product, $request);
          $product->variant = $request->variant;
          $product->barcode = $request->barcode;
          $product->defaultBatchNo = $request->defaultBatchNo;
          $product->hasBatchTracking = $this->resolveBooleanInput($request, 'hasBatchTracking', $product->hasBatchTracking);
          $product->hasExpiryTracking = $this->resolveBooleanInput($request, 'hasExpiryTracking', $product->hasExpiryTracking);
          $product->hasSerialTracking = $this->resolveBooleanInput($request, 'hasSerialTracking', $product->hasSerialTracking);
          $product->shelfLifeDays = $request->shelfLifeDays;
          $product->reorderLevel = $request->reorderLevel ?? 0;
          $product->minQuantity = $request->minQuantity ?? 0;
          $product->maxQuantity = $request->maxQuantity ?? 0;
          $product->safetyStock = $request->safetyStock ?? 0;
          $product->leadTimeDays = $request->leadTimeDays ?? 0;
          $product->qcRequired = $this->resolveBooleanInput($request, 'qcRequired', $product->qcRequired);
          $product->qcParameters = $request->has('qcParameters') ? $request->qcParameters : $product->qcParameters;
          $product->qcSamplingMethod = $request->qcSamplingMethod;
          $product->storageCondition = $request->storageCondition;
          $product->storageTemp = $request->storageTemp;
          $product->handlingInstructions = $request->handlingInstructions;
          $product->warrantyMonths = $request->warrantyMonths ?? 0;
          $product->warrantyPolicy = $request->has('warrantyPolicy') ? $request->warrantyPolicy : $product->warrantyPolicy;
          $product->hasWarranty = $this->resolveBooleanInput($request, 'hasWarranty', $product->hasWarranty);
          $product->weight = $request->weight;
          $product->weightUnit = $request->weightUnit ?? 'kg';
          $product->length = $request->length;
          $product->width = $request->width;
          $product->height = $request->height;
          $product->dimensionUnit = $request->dimensionUnit ?? 'cm';
          $product->costingMethod = $request->costingMethod ?? 'average';
          $product->lastPurchasePrice = $request->lastPurchasePrice ?? 0;
          $product->averagePurchasePrice = $request->averagePurchasePrice ?? 0;
        $product->overHeadCost = $request->overHeadCost ?? 0;
          $product->abcClass = $request->abcClass;
          $product->isConsumable = $this->resolveBooleanInput($request, 'isConsumable', $product->isConsumable);
          $product->isAsset = $this->resolveBooleanInput($request, 'isAsset', $product->isAsset);
          $product->monthlyDepreciationPercent = $request->monthlyDepreciationPercent;
          $product->isService = $this->resolveBooleanInput($request, 'isService', $product->isService);
          $product->preferredVendorId = $request->preferredVendorId;
          $product->companyId = $request->companyId;
          $product->categoryId = $request->categoryId;
          $product->subCategoryId = $request->subCategoryId;
          $product->childCategoryId = $request->childCategoryId;
          $product->unitId = $request->unitId;

        //   if ($request->hasFile('image')) {
        //     $filename = $this->uploadOne($request->image, 300, 300, config('imagepath.product'));
        //     $product->image = $filename;    //update new filename
        //   }

        $multiImages = [];

        if ($request->hasFile('image')) {

            // SINGLE (keep backward compatibility)
            $product->image = $this->uploadOne(
                $request->image,
                300,
                300,
                config('imagepath.product')
            );

            $multiImages[] = $product->image;
        }

        if ($request->hasFile('multiImage')) {

            foreach ($request->file('multiImage') as $file) {
                $multiImages[] = $this->uploadOne(
                    $file,
                    300,
                    300,
                    config('imagepath.product')
                );
            }
        }

        $product->multiImage = $multiImages;
          $product->basePrice = $request->basePrice;
          $product->sizeOrWeight = $request->sizeOrWeight;
          $product->shortName = $request->shortName;
          $product->oldProductId = $request->input('oldProductId');
          $product->productForm = $request->productForm;
          $product->warranty = $request->warranty;
          $product->minStock = $request->minStock;
          $product->description = $request->description;
          $product->crBy = auth()->id();
          $product->createdBy = auth()->id();
          $product->status = 'pending';
          $product->isRawMaterial = $this->resolveBooleanInput(
                $request,
                'isRawMaterial',
                $product->isRawMaterial
            );

            $product->isScaleable = $this->resolveBooleanInput(
                $request,
                'isScaleable',
                $product->isScaleable
            );
            $product->isForeign = $this->resolveBooleanInput(
                $request,
                'isForeign',
                $product->isForeign
            );
            $product->isPersonal = $this->resolveBooleanInput(
                $request,
                'isPersonal',
                $product->isPersonal
            );

          $product->uomGroupId = $request->input('uomGroupId', $product->uomGroupId);
          $product->defaultPurchaseUomId = $request->input('defaultPurchaseUomId', $product->defaultPurchaseUomId);
          $product->defaultIssueUomId = $request->input('defaultIssueUomId', $product->defaultIssueUomId);
          $product->defaultTransferUomId = $request->input('defaultTransferUomId', $product->defaultTransferUomId);
          $product->defaultSaleUomId = $request->input('defaultSaleUomId', $product->defaultSaleUomId);

          $product->save();
          $this->syncProductUomSettings($product, $request);
          $userActivity = UserActivity::create([
            'user_id' => auth()->user()->id,
            'module_name' => 'Product',
            'message' => 'New Product created successfully',
            'module_details' => json_encode([
              'productName' => $product->productName,
              'basePrice' => $product->basePrice,
            ]),
          ]);
          $this->clearFoundationPackCache();

          $product->load($this->productRelations());
          $this->protectSecretProductForResponse($product);

          return response()->json([
            'message' => 'Product created successfully',
                        'data' => new ProductResource($product),
          ], 200);
                } catch (ValidationException $e) {
                    return response()->json([
                        'message' => $e->getMessage(),
                        'errors' => $e->errors(),
                    ], 422);
                } catch (\Exception $e) {
          // Handle the exception here
          return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
      }


    public function show($id)
    {
                $product = Product::with($this->productRelations())->find($id);

        if (!$product) {
          return response()->json(['message' => 'Product not found'], 404);
        }

        $this->protectSecretProductForResponse($product);

        return new ProductResource($product);
    }


        public function update(ProductRequest $request, $id)
        {
            try {

                $product = Product::find($id);

                if (!$product) {
                    return $this->sendError('Product not found.');
                }

          $this->productUomEditGuardService->assertUomChangesAllowed($product, $request);

          if ($request->filled('unitId') && (int) $request->unitId !== (int) $product->unitId) {
              throw ValidationException::withMessages([
                  'unitId' => ['Base unit cannot be changed through this endpoint. Use the dedicated Change Unit action instead.'],
              ]);
          }

          if ($request->hasFile('image')) {
            $filename = $this->uploadOne($request->image, 300, 300, config('imagepath.product'));
            $this->deleteOne(config('imagepath.product'), $product->image);
            $product->update(['image' => $filename]);
          } else {
            $productimg = Product::find($id);
            $product->image = $productimg->image;
          }

          $multiImages = collect($product->multiImage ?? [])->values()->all();

          if ($request->filled('removeImages')) {
            $toRemove = collect($request->input('removeImages', []))
                ->map(fn ($img) => basename($img));

            $removedNow = collect($multiImages)->filter(
                fn ($img) => $toRemove->contains(basename($img))
            );

            foreach ($removedNow as $img) {
                $this->deleteOne(config('imagepath.product'), $img);
            }

            $multiImages = collect($multiImages)
                ->reject(fn ($img) => $toRemove->contains(basename($img)))
                ->values()
                ->all();
          }

          if ($request->hasFile('multiImage')) {
            foreach ($request->file('multiImage') as $file) {
                $multiImages[] = $this->uploadOne(
                    $file,
                    300,
                    300,
                    config('imagepath.product')
                );
            }
          }

          $product->multiImage = $multiImages;
          $product->productName = $request->productName;
          $product->isSecretCode = $this->resolveBooleanInput($request, 'isSecretCode', $product->isSecretCode);
            $product->secretCode = $product->isSecretCode ? $request->secretCode : null;
          $product->productType = $request->productType;
          $product->sn = $request->boolean('sn') ? 1 : 0;
          $product->qrCode = $request->boolean('qrCode') ? 1 : 0;
          $product->batchNo = $request->batchNo;
          $this->syncBrandAssignment($product, $request, true);
          $product->variant = $request->variant;
          $product->barcode = $request->barcode;
          $product->defaultBatchNo = $request->defaultBatchNo;
          $product->hasBatchTracking = $this->resolveBooleanInput($request, 'hasBatchTracking', $product->hasBatchTracking);
          $product->hasExpiryTracking = $this->resolveBooleanInput($request, 'hasExpiryTracking', $product->hasExpiryTracking);
          $product->hasSerialTracking = $this->resolveBooleanInput($request, 'hasSerialTracking', $product->hasSerialTracking);
          $product->shelfLifeDays = $request->shelfLifeDays;
          $product->reorderLevel = $request->reorderLevel ?? $product->reorderLevel;
          $product->minQuantity = $request->minQuantity ?? $product->minQuantity;
          $product->maxQuantity = $request->maxQuantity ?? $product->maxQuantity;
          $product->safetyStock = $request->safetyStock ?? $product->safetyStock;
          $product->leadTimeDays = $request->leadTimeDays ?? $product->leadTimeDays;
          $product->qcRequired = $this->resolveBooleanInput($request, 'qcRequired', $product->qcRequired);
          $product->qcParameters = $request->qcParameters;
          $product->qcSamplingMethod = $request->qcSamplingMethod;
          $product->storageCondition = $request->storageCondition;
          $product->storageTemp = $request->storageTemp;
          $product->handlingInstructions = $request->handlingInstructions;
          $product->warrantyMonths = $request->warrantyMonths ?? $product->warrantyMonths;
          $product->warrantyPolicy = $request->warrantyPolicy;
          $product->hasWarranty = $this->resolveBooleanInput($request, 'hasWarranty', $product->hasWarranty);
          $product->weight = $request->weight;
          $product->weightUnit = $request->weightUnit ?? $product->weightUnit ?? 'kg';
          $product->length = $request->length;
          $product->width = $request->width;
          $product->height = $request->height;
          $product->dimensionUnit = $request->dimensionUnit ?? $product->dimensionUnit ?? 'cm';
          $product->costingMethod = $request->costingMethod ?? $product->costingMethod ?? 'average';
          $product->lastPurchasePrice = $request->lastPurchasePrice ?? $product->lastPurchasePrice;
          $product->averagePurchasePrice = $request->averagePurchasePrice ?? $product->averagePurchasePrice;
          $product->overHeadCost = $request->overHeadCost ?? $product->overHeadCost;
          $product->abcClass = $request->abcClass;
          $product->isConsumable = $this->resolveBooleanInput($request, 'isConsumable', $product->isConsumable);
          $product->isAsset = $this->resolveBooleanInput($request, 'isAsset', $product->isAsset);
          $product->monthlyDepreciationPercent = $request->monthlyDepreciationPercent;
          $product->isService = $this->resolveBooleanInput($request, 'isService', $product->isService);
          $product->preferredVendorId = $request->preferredVendorId;
          $product->companyId = $request->companyId;
          $product->categoryId = $request->categoryId;
          $product->subCategoryId = $request->subCategoryId;
          $product->childCategoryId = $request->childCategoryId;
          $product->basePrice = $request->basePrice;
          $product->sizeOrWeight = $request->sizeOrWeight;
          $product->shortName = $request->shortName;
          $product->oldProductId = $request->input('oldProductId');
          $product->productForm = $request->productForm;
          $product->warranty = $request->warranty;
          $product->minStock = $request->minStock;
          $product->description = $request->description;
          $product->status = $request->status;
          $product->isRawMaterial = $this->resolveBooleanInput(
            $request,
            'isRawMaterial',
            $product->isRawMaterial
            );

            $product->isScaleable = $this->resolveBooleanInput(
                $request,
                'isScaleable',
                $product->isScaleable
            );

            $product->isPersonal = $this->resolveBooleanInput(
                $request,
                'isPersonal',
                $product->isPersonal
            );

          $product->uomGroupId = $request->input('uomGroupId', $product->uomGroupId);
          $product->updatedBy = auth()->id();

          $product->update();

          $this->syncProductUomSettings($product, $request);
          $this->clearFoundationPackCache();
          $userActivity = UserActivity::create([
            'user_id' => auth()->user()->id,
            'module_name' => 'Product',
            'message' => 'Product Updated Successfully!',
          ]);

                $product->load($this->productRelations());
                $this->protectSecretProductForResponse($product);

                return response()->json([
                    'message' => 'Product Updated successfully',
                    'data' => new ProductResource($product),
                ], 200);

            } catch (ValidationException $e) {

                return response()->json([
                    'message' => $e->getMessage(),
                    'errors' => $e->errors(),
                ], 422);

            } catch (\Exception $e) {

                return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
            }
        }

        /**
         * Dedicated action for changing a product's base unit. Kept separate
         * from update() on purpose:
         *  - avoids an implicit mass-relabel firing on unrelated product edits
         *  - can be gated/removed independently once past the testing period
         *  - own audit trail and response shape (per-table cascade counts)
         *
         * Route this behind whatever permission/role you want restricted
         * during testing (e.g. admin-only), independent of general product
         * edit permissions.
         */
        public function changeUnit(Request $request, $id)
        {
            try {

                $product = Product::find($id);

                if (!$product) {
                    return $this->sendError('Product not found.');
                }

                $validated = $request->validate([
                    'unitId' => ['required', 'integer', 'exists:units,id'],
                ]);

                $previousUnitId = $product->unitId ? (int) $product->unitId : null;
                $newUnitId = (int) $validated['unitId'];

                if ($previousUnitId === $newUnitId) {
                    $product->load($this->productRelations());
                    $this->protectSecretProductForResponse($product);

                    return response()->json([
                        'message' => 'Unit is unchanged.',
                        'data' => new ProductResource($product),
                    ], 200);
                }

                $product->unitId = $newUnitId;
                $product->updatedBy = auth()->id();
                $product->update();

                $cascadeResults = $this->productUnitCascadeService->cascade($product, $previousUnitId, $newUnitId);
                $touchedTables = array_keys(array_filter($cascadeResults, fn ($count) => $count > 0));

                $this->clearFoundationPackCache();

                UserActivity::create([
                    'user_id' => auth()->user()->id,
                    'module_name' => 'Product',
                    'message' => sprintf(
                        'Product Unit Changed: #%d to #%d, cascaded to: %s',
                        $previousUnitId,
                        $newUnitId,
                        $touchedTables !== [] ? implode(', ', $touchedTables) : 'no records affected'
                    ),
                ]);

                $product->load($this->productRelations());
                $this->protectSecretProductForResponse($product);

                return response()->json([
                    'message' => 'Product unit changed successfully',
                    'data' => new ProductResource($product),
                    'cascade' => $cascadeResults,
                ], 200);

            } catch (ValidationException $e) {

                return response()->json([
                    'message' => $e->getMessage(),
                    'errors' => $e->errors(),
                ], 422);

            } catch (\Exception $e) {

                return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
            }
        }

      public function statusUpdate(Request $request, $id)
      {
        $product = Product::find($id);
        $product->status = $request->status;
        $product->appBy = auth()->id();

        $product->update();
        $this->clearFoundationPackCache();

        return response()->json([
          'message' => 'Product Status change successfully',
        ], 200);
      }

    public function destroy($id)
    {
        $product = Product::find($id);
        if (!$product) {
          return response()->json(['message' => 'Product not found'], 404);
        }

        // if ($product->image) {
        //   $this->deleteOne(config('imagepath.product'), $product->image);
        // }

        if (!empty($product->multiImage)) {
    foreach ($product->multiImage as $img) {
        $this->deleteOne(config('imagepath.product'), $img);
    }
}
        $userActivity = UserActivity::create([
            'user_id' => auth()->user()->id,
            'module_name' => 'Product',
            'message' => 'Product Deleted Successfully!',
          ]);
        $product->delete();
        $this->clearFoundationPackCache();

        return response()->json([
          'message' => 'Product deleted successfully',
        ], 200);
      }

      public function updateSecretCode(Request $request, $id)
{
    $request->validate([
        'secretCode' => ['nullable', 'string', 'max:191'],
    ]);

    $product = Product::find($id);

    if (!$product) {
        return response()->json(['message' => 'Product not found'], 404);
    }

    if (!$product->isSecretCode) {
        return response()->json(['message' => 'This product is not flagged as Secret Code.'], 422);
    }

    $product->secretCode = $request->secretCode;
    $product->updatedBy = auth()->id();
    $product->save();

    $this->clearFoundationPackCache();

    $product->load($this->productRelations());
    $this->protectSecretProductForResponse($product);

    return response()->json([
        'message' => 'Secret code updated successfully',
        'data' => new ProductResource($product),
    ], 200);
}

   //product,unit,category join
public function getProList()
{
    $proList = Product::where('status', 'approved')
        ->with(['unit:id,name', 'category:id,name', 'brandRecord:id,name'])
        ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'unitId', 'categoryId', 'shortName', 'batchNo', 'brand', 'brandId')
        ->get();

    $proList->transform(function ($product) {
        $product->name = $product->unit->name ?? null;
        $product->brandName = $product->brandRecord->name ?? $product->brand;
        unset($product->unit);
        unset($product->brandRecord);
        return $product;
    });

    $this->protectSecretProductsForResponse($proList);

    return response()->json([
        'data' => $proList
    ], 200);
}

public function getProCateList()
{
    // Fetch products with related category, subcategory, and child category details
    $proCateList = Product::where('status', 'approved')
        ->with([
            'category' => function ($query) {
                $query->where('status', 'active');
            },
            'subCategory' => function ($query) {
                $query->where('status', 'active');
            },
            'childCategory' => function ($query) {
                $query->where('status', 'active');
            }
        ])
        ->select('id', 'productName', 'isSecretCode', 'secretCode', 'categoryId', 'subCategoryId', 'childCategoryId')
        ->get();

    $this->protectSecretProductsForResponse($proCateList);

    // Group products by categoryId
    $groupedProducts = $proCateList->groupBy('categoryId')->map(function ($products, $categoryId) {
        return [
            'categoryId' => $categoryId,
            'categoryName' => $products->first()->category->name ?? null,
            'products' => $products->map(function ($product) {
                return [
                    'id' => $product->id,
                    'productName' => $product->productName,
                    'isSecretCode' => (bool) ($product->isSecretCode ?? false),
                    'secretCode' => $product->secretCode,
                    'sub_category' => [
                        'id' => $product->subCategory->id ?? null,
                        'subCategoryName' => $product->subCategory->subCategoryName ?? null
                    ],
                    'child_category' => [
                        'id' => $product->childCategory->id ?? null,
                        'childCategoryName' => $product->childCategory->childCategoryName ?? null
                    ]
                ];
            }),
        ];
    });

    // Return a JSON response
    return response()->json([
        'data' => $groupedProducts
    ], 200);
}

public function getByChildCategory($id): JsonResponse
{
    $products = Product::where('childCategoryId', $id)
        ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'shortName', 'sizeOrWeight', 'status')
        ->orderBy('productName')
        ->get();

    $this->protectSecretProductsForResponse($products);

    return response()->json(['data' => $products], 200);
}

public function getLatestProductId()
{
    $nextId = 'P' . date('y') . str_pad(Product::max('id') + 1, 4, '0', STR_PAD_LEFT);

    return response()->json([
        'nextId' => $nextId,
    ]);
}


public function productsBySelection(Request $request): JsonResponse
{
    $request->validate([
        'categoryId'      => 'nullable|integer',
        'subCategoryId'   => 'nullable|integer',
        'childCategoryId' => 'nullable|integer',
        'sort'            => 'nullable|in:productName,-productName,latest',
    ]);

    if (!$request->filled('categoryId') && !$request->filled('subCategoryId') && !$request->filled('childCategoryId')) {
        return response()->json(['message' => 'Success!', 'data' => []], 200);
    }

    $query = Product::query()
        ->select(['id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'shortName', 'sizeOrWeight', 'status', 'categoryId', 'subCategoryId', 'childCategoryId', 'image', 'multiImage'])
        ->when($request->filled('categoryId'), fn ($q) => $q->where('categoryId', $request->input('categoryId')))
        ->when($request->filled('subCategoryId'), fn ($q) => $q->where('subCategoryId', $request->input('subCategoryId')))
        ->when($request->filled('childCategoryId'), fn ($q) => $q->where('childCategoryId', $request->input('childCategoryId')));

    match ($request->input('sort', 'productName')) {
        '-productName' => $query->orderByDesc('productName'),
        'latest'       => $query->latest(),
        default        => $query->orderBy('productName'),
    };

    $products = $query->limit(10000)->get();
    $this->protectSecretProductsForResponse($products);

    return response()->json([
        'message' => 'Success!',
        'data'    => $products,
    ], 10000);
}

public function checkDuplicate(Request $request): JsonResponse
{
    $request->validate([
        'field'      => 'required|in:productName,shortName,productId',
        'value'      => 'required|string|min:1|max:255',
        'exclude_id' => 'nullable|integer|exists:products,id',
    ]);

    $field = $request->input('field');
    $value = trim($request->input('value'));

    $productQuery = Product::query()->where($field, $value);

    if (in_array($field, ['productName', 'shortName'], true) && !$this->canViewSecretProductName()) {
        $productQuery->where(function ($visibility) {
            $visibility->where('isSecretCode', false)
                ->orWhereNull('isSecretCode');
        });
    }

    $product = $productQuery
        ->when($request->filled('exclude_id'), fn ($q) => $q->where('id', '!=', $request->input('exclude_id')))
        ->select(['id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'shortName', 'status', 'categoryId', 'subCategoryId', 'childCategoryId'])
        ->with([
            'category:id,name',
            'subCategory:id,subCategoryName',
            'childCategory:id,childCategoryName',
        ])
        ->first();

    if (!$product) {
        return response()->json(['exists' => false, 'product' => null], 200);
    }

    $this->protectSecretProductForResponse($product);

    return response()->json([
        'exists' => true,
        'product' => [
            'id'            => $product->id,
            'productId'     => $product->productId,
            'productName'   => $product->productName,
            'isSecretCode'  => (bool) ($product->isSecretCode ?? false),
            'secretCode'    => $product->secretCode,
            'shortName'     => $product->shortName,
            'status'        => $product->status,
            'category'      => $product->category->categoryName ?? null,
            'subCategory'   => $product->subCategory->subCategoryName ?? null,
            'childCategory' => $product->childCategory->childCategoryName ?? null,
        ],
    ], 200);
}

//apply farm production

// public function getProductsByChildCategory($id) {
//     $products = Product::where('childCategoryId', $id)
//                        ->where('status', 'approved')
//                        ->select('id','productId', 'productName')
//                        ->get();

//     return response()->json([
//         'data' => $products
//     ], 200);
// }

public function getProductsByChildCategory($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode','sizeOrWeight','shortName')
                       ->get();

    // Get stock data from getProductStocksByChildCategory
    $stockData = $this->getProductStocksByChildCategory($sectorId, $id);

    // Map stocks to products by productId
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        $stock = $stockData->firstWhere('productId', $product->id);

        // Add stock data if sectorId and childCategoryId match, else set to 0
        $product->closingBalance = $stock ? $stock->closingBalance : 0;
        $product->lockquantity = $stock ? $stock->lockquantity : 0;

        return $product;
    });

    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}
private function getProductStocksByChildCategory($sectorId, $childCategoryId) {
    return $this->productStockService->getLatestProductStocksByChildCategory($sectorId, $childCategoryId);
}
//
public function getProductStockByFilters($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category and approved status
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'minStock','sizeOrWeight','shortName')
                       ->get();

    // Get stock data based on sectorId and childCategoryId
    $stockData = $this->getProductStocksByChildCategory($sectorId, $id);

    // Map products with stock data, if stock data is not found, set to 0
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        // Find matching stock data for the current product
        $stock = $stockData->firstWhere('productId', $product->id);

        // Set stock details (closingBalance, lockquantity), defaulting to 0 if no stock data exists
        $product->closingBalance = $stock ? $stock->closingBalance : 0;
        $product->lockquantity = $stock ? $stock->lockquantity : 0;

        return $product;
    });

    // Return the data as JSON
    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}

//
// filtering childCategory to product
public function getChildCateProductApproveList()
{
    $childCateProList = Product::where('status', 'approved')
        ->with(['unit:id,name', 'childCategory:id,childCategoryName'])
        ->select('id', 'productName', 'isSecretCode', 'secretCode','sizeOrWeight','shortName', 'unitId', 'childCategoryId')
        ->get();

    $childCateProList->transform(function ($product) {
        $product->name = $product->unit->name ?? null;
        $product->childCategoryName = $product->childCategory->childCategoryName ?? null;
        $product->childCategoryId = $product->childCategory->id ?? null;
        unset($product->unit, $product->childCategory);

        return $product;
    });

    $this->protectSecretProductsForResponse($childCateProList);

    return response()->json([
        'data' => $childCateProList
    ], 200);
}

// Feed Sales stock production ledgers api
public function getFeedProductsByChildCategory($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode','sizeOrWeight','shortName','batchNo')
                       ->get();

    // Get stock data from getFeedProductStocksByChildCategory
    $stockData = $this->getFeedProductStocksByChildCategory($sectorId, $id);

    // Map stocks to products by productId
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        $stock = $stockData->firstWhere('productId', $product->id);

        // Add stock data if sectorId and childCategoryId match, else set to 0
        $product->closingBalance = $stock ? $stock->closingBalance : 0;
        $product->lockquantity = $stock ? $stock->lockquantity : 0;

        return $product;
    });

    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}


private function getFeedProductStocksByChildCategory($sectorId, $childCategoryId) {
    return $this->productStockService->getFeedLatestProductStocksByChildCategory($sectorId, $childCategoryId);
}


//category
public function getFeedProductsByCategory($id, Request $request)
{
    $sectorId = $this->resolveSalesEndpointId($request);

    $products = Product::where('categoryId', $id)
        ->where('status', 'approved')
        ->select('id','productId','productName','isSecretCode','secretCode','sizeOrWeight','shortName','batchNo')
        ->get();


    $stockData = $this->getFeedProductStocksByCategory($sectorId, $id)->keyBy('productId');


    $productsWithStock = $products->map(function ($p) use ($stockData) {
        $stock = $stockData->get($p->id);
        $p->closingBalance = $stock->closingBalance ?? 0;
        $p->lockquantity   = $stock->lockquantity   ?? 0;
        return $p;
    });

    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json(['data' => $productsWithStock], 200);
}
private function getFeedProductStocksByCategory($sectorId, $categoryId) {
    return $this->productStockService->getFeedLatestProductStocksByCategory($sectorId, $categoryId);
}



//
public function getFeedProductStockByFilters($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category and approved status
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'minStock','shortName','sizeOrWeight','batchNo')
                       ->get();

    // Get stock data based on sectorId and childCategoryId
    $stockData = $this->getFeedProductStocksByChildCategory($sectorId, $id);

    // Map products with stock data, if stock data is not found, set to 0
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        // Find matching stock data for the current product
        $stock = $stockData->firstWhere('productId', $product->id);

        // Set stock details (closingBalance, lockquantity), defaulting to 0 if no stock data exists
        $product->closingBalance = $stock ? $stock->closingBalance : 0;
        $product->lockquantity = $stock ? $stock->lockquantity : 0;

        return $product;
    });

    // Return the data as JSON
    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}

public function getFeedCateProductStockByFilters($id, Request $request)
{
    $sectorId = $this->resolveSalesEndpointId($request);
    $products = Product::where('categoryId', $id)
        ->where('status', 'approved')
        ->select('id','productId','productName','isSecretCode','secretCode','minStock','shortName','sizeOrWeight','batchNo')
        ->get();

    $stockData = $this->getFeedProductStocksByCategory($sectorId, $id)->keyBy('productId');

    $productsWithStock = $products->map(function ($p) use ($stockData) {
        $stock = $stockData->get($p->id);
        $p->closingBalance = $stock->closingBalance ?? 0;
        $p->lockquantity   = $stock->lockquantity   ?? 0;
        return $p;
    });

    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json(['data' => $productsWithStock], 200);
}


//only feedCategory product show
public function getApprovedFeedProducts()
{
    try {
        $feedCategoryId = 5;  // Feed category ID


        $products = Product::where('categoryId', $feedCategoryId)
            ->where('status', 'approved')
            ->orderBy('id', 'asc')
            ->get(['id', 'productName', 'isSecretCode', 'secretCode', 'shortName','batchNo']);

        $this->protectSecretProductsForResponse($products);

        return response()->json(['data' => $products], 200);
    } catch (\Exception $e) {

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}

//only chicksCategory product show
public function getApproveChicksProducts()
{
    try {
        $chicksCategoryId = 4;  // Chicks category ID


        $products = Product::where('categoryId', $chicksCategoryId)
            ->where('status', 'approved')
            ->orderBy('id', 'asc')
            ->get(['id', 'productName', 'isSecretCode', 'secretCode', 'shortName','batchNo']);

        $this->protectSecretProductsForResponse($products);

        return response()->json(['data' => $products], 200);
    } catch (\Exception $e) {

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}


//only fzCategory product show
public function getApprovedFzProducts()
{
    try {
        $fzCategoryId = 6;  // Fertilizer category ID


        $products = Product::where('categoryId', $fzCategoryId)
            ->where('status', 'approved')
            ->orderBy('id', 'asc')
            ->get(['id', 'productName', 'isSecretCode', 'secretCode', 'shortName','batchNo']);

        $this->protectSecretProductsForResponse($products);

        return response()->json(['data' => $products], 200);
    } catch (\Exception $e) {

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}


//only lbCategory product show
public function getApprovedLbProducts()
{
    try {
        $lbCategoryId = 2;  // liveBird category ID


        $products = Product::where('categoryId', $lbCategoryId)
            ->where('status', 'approved')
            ->orderBy('id', 'asc')
            ->get(['id', 'productName', 'isSecretCode', 'secretCode', 'shortName','batchNo']);

        $this->protectSecretProductsForResponse($products);

        return response()->json(['data' => $products], 200);
    } catch (\Exception $e) {

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}


//only wsCategory product show
public function getApprovedWsProducts()
{
    try {
        $wsCategoryId = 7;  // ws category ID


        $products = Product::where('categoryId', $wsCategoryId)
            ->where('status', 'approved')
            ->orderBy('id', 'asc')
            ->get(['id', 'productName', 'isSecretCode', 'secretCode', 'shortName','batchNo']);

        $this->protectSecretProductsForResponse($products);

        return response()->json(['data' => $products], 200);
    } catch (\Exception $e) {

        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}


// chicks Sales stock production ledgers api
public function getChicksProductsByChildCategory($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode','sizeOrWeight','shortName','batchNo')
                       ->get();

    // Get stock data from getChicksProductStocksByChildCategory
    $stockData = $this->getChicksProductStocksByChildCategory($sectorId, $id);

    // Map stocks to products by productId
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        $stock = $stockData->firstWhere('productId', $product->id);

        // Add stock data if sectorId and childCategoryId match, else set to 0
        $product->closingBalance = $stock ? $stock->closingBalance : 0;

        return $product;
    });

    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}


private function getChicksProductStocksByChildCategory($sectorId, $childCategoryId) {
    return $this->productStockService->getChicksLatestProductStocksByChildCategory($sectorId, $childCategoryId);
}


public function getChicksProductStockByFilters($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category and approved status
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'minStock','shortName','sizeOrWeight','batchNo')
                       ->get();

    // Get stock data based on sectorId and childCategoryId
    $stockData = $this->getChicksProductStocksByChildCategory($sectorId, $id);

    // Map products with stock data, if stock data is not found, set to 0
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        // Find matching stock data for the current product
        $stock = $stockData->firstWhere('productId', $product->id);

        // Set stock details (closingBalance, lockquantity), defaulting to 0 if no stock data exists
        $product->closingBalance = $stock ? $stock->closingBalance : 0;

        return $product;
    });

    // Return the data as JSON
    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}

//
// public function getProductsWithCategory()
// {
//     $products = Product::with(['category', 'subCategory', 'childCategory'])
//         ->where('status', 'approved')
//         ->where('categoryId', 4)
//         ->get()
//         ->map(function ($product) {
//             return [
//                 'productName' => $product->productName,
//                 'shortName' => $product->shortName,
//                 'basePrice' => $product->basePrice,
//                 'categoryId' => $product->categoryId,
//                 'categoryName' => optional($product->category)->name,
//                 'subCategoryId' => $product->subCategoryId,
//                 'subCategoryName' => optional($product->subCategory)->subCategoryName,
//                 'childCategoryId' => $product->childCategoryId,
//                 'childCategoryName' => optional($product->childCategory)->childCategoryName,
//             ];
//         });

//     return response()->json([
//         'message' => 'Approved Chicks products fetched successfully',
//         'data' => $products
//     ]);
// }


public function getProductsWithCategory()
{
    $products = Cache::remember('approved_chicks_products:v2_secret_fields', now()->addMinutes(30), function () {
        return Product::with(['category', 'subCategory', 'childCategory'])
            ->where('status', 'approved')
            ->where('categoryId', 4)
            ->get()
            ->map(function ($product) {
                return [
                    'id' => $product->id,
                    'productName' => $product->productName,
                    'isSecretCode' => (bool) ($product->isSecretCode ?? false),
                    'secretCode' => $product->secretCode,
                    'shortName' => $product->shortName,
                    'basePrice' => $product->basePrice,
                    'categoryId' => $product->categoryId,
                    'categoryName' => optional($product->category)->name,
                    'subCategoryId' => $product->subCategoryId,
                    'subCategoryName' => optional($product->subCategory)->subCategoryName,
                    'childCategoryId' => $product->childCategoryId,
                    'childCategoryName' => optional($product->childCategory)->childCategoryName,
                ];
            });
    });

    $canViewSecretName = $this->canViewSecretProductName();
    $products = collect($products)->map(
        fn ($product) => $this->protectSecretProductArrayForResponse((array) $product, $canViewSecretName)
    )->values();

    return response()->json([
        'message' => 'Approved Chicks products fetched successfully (cached)',
        'data' => $products
    ]);
}


//lb bird
public function getlbProductStockByFilters($id, Request $request) {
    $sectorId = $this->resolveSalesEndpointId($request);

    // Get products by child category and approved status
    $products = Product::where('childCategoryId', $id)
                       ->where('status', 'approved')
                       ->select('id', 'productId', 'productName', 'isSecretCode', 'secretCode', 'minStock','shortName','sizeOrWeight','batchNo')
                       ->get();

    // Get stock data based on sectorId and childCategoryId
    $stockData = $this->getLbProductStocksByChildCategory($sectorId, $id);

    // Map products with stock data, if stock data is not found, set to 0
    $productsWithStock = $products->map(function ($product) use ($stockData) {
        // Find matching stock data for the current product
        $stock = $stockData->firstWhere('productId', $product->id);

        // Set stock details (closingBalance, lockquantity), defaulting to 0 if no stock data exists
        $product->closingBalance = $stock ? $stock->closingBalance : 0;
        $product->lockquantity = $stock ? $stock->lockquantity : 0;

        return $product;
    });

    // Return the data as JSON
    $this->protectSecretProductsForResponse($productsWithStock);

    return response()->json([
        'data' => $productsWithStock
    ], 200);
}

private function getLbProductStocksByChildCategory($sectorId, $childCategoryId) {
    return $this->productStockService->getFeedLatestProductStocksByChildCategory($sectorId, $childCategoryId);
}

public function getLowStock()
{
    $products = app(ProductStockService::class)->getLowStockProducts();

    if ($products->isEmpty()) {
        return response()->json(['message' => 'No low stock products found', 'data' => []], 200);
    }

    $this->protectSecretProductsForResponse($products);

    return response()->json([
        'message' => 'Success!',
        'data' => ProductResource::collection($products),
    ], 200);
}

public function getQcRequired()
{
    $products = Product::query()
        ->where('qcRequired', true)
        ->orWhereNotNull('qcParameters')
        ->latest()
        ->get();

    if ($products->isEmpty()) {
        return response()->json(['message' => 'No QC required products found', 'data' => []], 200);
    }

    $this->protectSecretProductsForResponse($products);

    return response()->json([
        'message' => 'Success!',
        'data' => ProductResource::collection($products),
    ], 200);
}

public function getVendorPrices($productId)
{
    $prices = VendorProductPrice::query()
        ->where('productId', $productId)
        ->with('vendor:id,tradeName,supplierCode')
        ->latest()
        ->get();

    if ($prices->isEmpty()) {
        return response()->json(['message' => 'No vendor prices found', 'data' => []], 200);
    }

    return response()->json([
        'message' => 'Success!',
        'data' => VendorProductPriceResource::collection($prices),
    ], 200);
}

}