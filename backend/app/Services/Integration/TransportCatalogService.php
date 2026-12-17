<?php

namespace App\Services\Integration;

use App\Http\Resources\Integration\TransportBrandResource;
use App\Http\Resources\Integration\TransportCategoryResource;
use App\Http\Resources\Integration\TransportProductResource;
use App\Http\Resources\Integration\TransportUnitResource;
use App\Http\Resources\Integration\TransportUomGroupResource;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\Unit;
use App\Models\UomGroup;

class TransportCatalogService
{
    /**
     * Full catalog snapshot for cross-project Transport Management sync.
     *
     * @return array{categories: mixed, brands: mixed, products: mixed, units: mixed, uomGroups: mixed}
     */
    public function getCatalog(): array
    {
        // Category tree + products + units/UOM: product-import / staging masters often use "active";
        // SCM UI approvals use "approved". Include both; exclude pending/rejected/inactive/etc.
        $usableStatuses = ['approved', 'active'];

        $categories = Category::query()
            ->whereIn('status', $usableStatuses)
            ->with([
                'subCategories' => fn ($q) => $q->whereIn('status', $usableStatuses)->orderBy('id'),
                'subCategories.childCategories' => fn ($q) => $q->whereIn('status', $usableStatuses)->orderBy('id'),
            ])
            ->orderBy('id')
            ->get();

        $brands = Brand::query()
            ->orderBy('categoryId')
            ->orderBy('name')
            ->get(['id', 'name', 'categoryId']);

        $products = Product::query()
            ->whereIn('status', $usableStatuses)
            ->orderBy('id')
            ->get([
                'id',
                'productId',
                'productName',
                'companyId',
                'categoryId',
                'subCategoryId',
                'childCategoryId',
                'brandId',
                'unitId',
                'uomGroupId',
                'status',
            ]);

        $units = Unit::query()
            ->whereIn('status', $usableStatuses)
            ->orderBy('id')
            ->get(['id', 'name', 'qty', 'companyId', 'status']);

        $uomGroups = UomGroup::query()
            ->whereIn('status', $usableStatuses)
            ->with([
                'groupUnits' => fn ($q) => $q->where('isActive', true)->orderBy('id'),
                'groupUnits.unit:id,name',
            ])
            ->orderBy('id')
            ->get();

        return [
            'categories' => TransportCategoryResource::collection($categories)->resolve(),
            'brands' => TransportBrandResource::collection($brands)->resolve(),
            'products' => TransportProductResource::collection($products)->resolve(),
            'units' => TransportUnitResource::collection($units)->resolve(),
            'uomGroups' => TransportUomGroupResource::collection($uomGroups)->resolve(),
        ];
    }
}
