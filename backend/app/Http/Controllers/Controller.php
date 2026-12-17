<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

abstract class Controller
{
    protected function firstFilledInput(Request $request, array $keys): mixed
    {
        foreach ($keys as $key) {
            $candidate = $request->input($key);

            if ($candidate !== null && $candidate !== '') {
                return $candidate;
            }
        }

        return null;
    }

    protected function applyDateRangeFilter(
        Request $request,
        mixed $query,
        string $column,
        array $startKeys = ['startDate', 'fromDate'],
        array $endKeys = ['endDate', 'toDate']
    ): mixed {
        $startDate = $this->firstFilledInput($request, $startKeys);
        $endDate = $this->firstFilledInput($request, $endKeys);

        if ($startDate !== null && $endDate !== null) {
            $query->whereBetween($column, [$startDate, $endDate]);

            return $query;
        }

        if ($startDate !== null) {
            $query->whereDate($column, '>=', $startDate);
        }

        if ($endDate !== null) {
            $query->whereDate($column, '<=', $endDate);
        }

        return $query;
    }

    /**
     * Filter a list query by product / category cascade.
     *
     * - productId: match that product on the header (`product` / `productId`)
     *   or on any line item (`items.product` / `items`).
     * - otherwise categoryId / subCategoryId / childCategoryId on the related products row.
     */
    protected function applyProductHierarchyFilter(
        Request $request,
        mixed $query,
        string $productRelation = 'items.product'
    ): mixed {
        $productId = $this->firstFilledInput($request, ['productId', 'product_id']);
        $categoryId = $this->firstFilledInput($request, ['categoryId', 'category_id']);
        $subCategoryId = $this->firstFilledInput($request, ['subCategoryId', 'sub_category_id']);
        $childCategoryId = $this->firstFilledInput($request, ['childCategoryId', 'child_category_id']);

        if ($productId === null && $categoryId === null && $subCategoryId === null && $childCategoryId === null) {
            return $query;
        }

        $isHeaderProduct = $productRelation === 'product' || $productRelation === 'productId';

        if ($productId !== null) {
            if ($isHeaderProduct) {
                $query->where('productId', $productId);
            } elseif ($productRelation === 'items' || str_starts_with($productRelation, 'items.')) {
                $query->whereHas('items', function (Builder $itemQuery) use ($productId) {
                    $itemQuery->where('productId', $productId);
                });
            } else {
                $query->whereHas($productRelation, function (Builder $productQuery) use ($productId) {
                    $productQuery->where('id', $productId);
                });
            }

            return $query;
        }

        $applyCategoryConstraints = function (Builder $productQuery) use ($categoryId, $subCategoryId, $childCategoryId): void {
            if ($categoryId !== null) {
                $productQuery->where('categoryId', $categoryId);
            }
            if ($subCategoryId !== null) {
                $productQuery->where('subCategoryId', $subCategoryId);
            }
            if ($childCategoryId !== null) {
                $productQuery->where('childCategoryId', $childCategoryId);
            }
        };

        if ($isHeaderProduct) {
            $query->whereHas('product', $applyCategoryConstraints);
        } else {
            $query->whereHas($productRelation, $applyCategoryConstraints);
        }

        return $query;
    }

    protected function resolvePaginationLimit(
        Request $request,
        int $default = 15,
        int $max = 100,
        array $keys = ['per_page', 'limit', 'perPage']
    ): int {
        $rawValue = null;

        foreach ($keys as $key) {
            $candidate = $request->input($key);

            if ($candidate !== null && $candidate !== '') {
                $rawValue = $candidate;
                break;
            }
        }

        $limit = (int) ($rawValue ?? $default);

        if ($limit <= 0) {
            return $default;
        }

        return min($limit, $max);
    }

    protected function paginationMeta(LengthAwarePaginator $paginator): array
    {
        $currentPage = $paginator->currentPage();
        $lastPage = $paginator->lastPage();
        $perPage = $paginator->perPage();

        return [
            'current_page' => $currentPage,
            'last_page' => $lastPage,
            'per_page' => $perPage,
            'total' => $paginator->total(),
            'currentPage' => $currentPage,
            'lastPage' => $lastPage,
            'perPage' => $perPage,
        ];
    }
}
