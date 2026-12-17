<?php

namespace App\Http\Requests\Concerns;

use App\Models\Product;
use Illuminate\Validation\Validator;

trait ValidatesProductRequestCategories
{
    protected function normalizeProductRequestItems(array $items, mixed $fallbackDepartmentId = null): array
    {
        return collect($items)
            ->map(function ($item) use ($fallbackDepartmentId) {
                if (! is_array($item)) {
                    return $item;
                }

                if (array_key_exists('unitPrice', $item) && ! array_key_exists('estimatedUnitPrice', $item)) {
                    $item['estimatedUnitPrice'] = $item['unitPrice'];
                }

                if (
                    (! array_key_exists('departmentId', $item) || $item['departmentId'] === null || $item['departmentId'] === '')
                    && $fallbackDepartmentId !== null
                    && $fallbackDepartmentId !== ''
                ) {
                    $item['departmentId'] = $fallbackDepartmentId;
                }

                return $item;
            })
            ->values()
            ->all();
    }

    protected function validateSingleProductCategory(Validator $validator, array $items, array $existingProductIds = []): void
    {
        $productIds = collect($items)
            ->pluck('productId')
            ->merge($existingProductIds)
            ->filter(fn ($id) => $id !== null && $id !== '')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        if ($productIds->count() <= 1) {
            return;
        }

        $products = Product::query()
            ->with('category:id,name')
            ->whereIn('id', $productIds->all())
            ->get(['id', 'productName', 'categoryId'])
            ->keyBy('id');

        $distinctCategories = $productIds
            ->map(function (int $productId) use ($products) {
                $product = $products->get($productId);

                if (! $product) {
                    return 'missing';
                }

                return $product->categoryId === null
                    ? 'uncategorized'
                    : (string) $product->categoryId;
            })
            ->unique()
            ->values();

        if ($distinctCategories->count() <= 1) {
            return;
        }

        // Mixed-category requests are valid by business requirement.
    }
}