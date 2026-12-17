<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\StockInsightsService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class StockInsightsController extends Controller
{
    use SectorFilter;

    public function __construct(private readonly StockInsightsService $service)
    {
    }

    /**
     * Bird's-eye stock state + in-window movement rollups.
     */
    public function overview(Request $request): JsonResponse
    {
        $request->validate([
            'startDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date', 'after_or_equal:startDate'],
            'stockCondition' => ['nullable', 'in:good,used'],
            'stockPool' => ['nullable', 'in:available,in_custody,quarantine,in_repair,warranty_hold,qc_failed,wip'],
            'transactionTypes' => ['nullable'],
            'batchNo' => ['nullable', 'string'],
            'search' => ['nullable', 'string'],
            'productId' => ['nullable', 'integer'],
            'categoryId' => ['nullable', 'integer'],
            'subCategoryId' => ['nullable', 'integer'],
            'childCategoryId' => ['nullable', 'integer'],
        ]);

        $data = $this->service->overview($this->buildFilters($request, withPool: true));

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * Paginated movement trace rows with resolved counterparties.
     */
    public function movements(Request $request): JsonResponse
    {
        $request->validate([
            'startDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date', 'after_or_equal:startDate'],
            'stockCondition' => ['nullable', 'in:good,used'],
            'transactionTypes' => ['nullable'],
            'batchNo' => ['nullable', 'string'],
            'search' => ['nullable', 'string'],
            'productIds' => ['nullable'],
            'productId' => ['nullable', 'integer'],
            'categoryId' => ['nullable', 'integer'],
            'subCategoryId' => ['nullable', 'integer'],
            'childCategoryId' => ['nullable', 'integer'],
        ]);

        $perPage = $this->resolvePaginationLimit($request, 25, 100);
        $result = $this->service->movements($this->buildFilters($request, withProducts: true), $perPage);

        return response()->json([
            'success' => true,
            'data' => $result['rows'],
            'meta' => $this->paginationMeta($result['paginator']),
        ]);
    }

    /**
     * Aggregated flow graph (nodes + links) with per-product timeline.
     */
    public function flow(Request $request): JsonResponse
    {
        $request->validate([
            'startDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date', 'after_or_equal:startDate'],
            'stockCondition' => ['nullable', 'in:good,used'],
            'transactionTypes' => ['nullable'],
            'batchNo' => ['nullable', 'string'],
            'search' => ['nullable', 'string'],
            'productIds' => ['nullable'],
            'productId' => ['nullable', 'integer'],
            'categoryId' => ['nullable', 'integer'],
            'subCategoryId' => ['nullable', 'integer'],
            'childCategoryId' => ['nullable', 'integer'],
        ]);

        $data = $this->service->flow($this->buildFilters($request, withProducts: true));

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * Per-category movement rollups backing the dynamic category tabs.
     */
    public function categorySummary(Request $request): JsonResponse
    {
        $request->validate([
            'categories' => ['required', 'string'],
            'startDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date', 'after_or_equal:startDate'],
            'stockCondition' => ['nullable', 'in:good,used'],
            'batchNo' => ['nullable', 'string'],
            'search' => ['nullable', 'string'],
            'productIds' => ['nullable'],
            'productId' => ['nullable', 'integer'],
            'categoryId' => ['nullable', 'integer'],
            'subCategoryId' => ['nullable', 'integer'],
            'childCategoryId' => ['nullable', 'integer'],
        ]);

        $categories = $this->parseCategories((string) $request->input('categories'));
        $data = $this->service->categorySummary($this->buildFilters($request, withProducts: true), $categories);

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * Product-by-product stock state board for the All Stock tab.
     */
    public function allStock(Request $request): JsonResponse
    {
        $request->validate([
            'startDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date', 'after_or_equal:startDate'],
            'stockCondition' => ['nullable', 'in:good,used'],
            'search' => ['nullable', 'string'],
            'productIds' => ['nullable'],
            'productId' => ['nullable', 'integer'],
            'categoryId' => ['nullable', 'integer'],
            'subCategoryId' => ['nullable', 'integer'],
            'childCategoryId' => ['nullable', 'integer'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1'],
        ]);

        $filters = $this->buildFilters($request, withProducts: true);

        // The board is state based: movement-type and batch filters do not apply.
        unset($filters['transactionTypes'], $filters['batchNo']);

        $result = $this->service->allStock(
            $filters,
            $this->resolvePaginationLimit($request, 25, 100),
            max(1, (int) $request->input('page', 1)),
        );

        return response()->json([
            'success' => true,
            'data' => [
                'window' => $result['window'],
                'rows' => $result['rows'],
                'totals' => $result['totals'],
            ],
            'meta' => $this->paginationMeta($result['paginator']),
        ]);
    }

    private function buildFilters(Request $request, bool $withPool = false, bool $withProducts = false): array
    {
        $filters = [
            'companyId' => $this->resolveCompanyId($request),
            'productId' => $request->filled('productId') ? (int) $request->input('productId') : null,
            'categoryId' => $request->filled('categoryId') ? (int) $request->input('categoryId') : null,
            'subCategoryId' => $request->filled('subCategoryId') ? (int) $request->input('subCategoryId') : null,
            'childCategoryId' => $request->filled('childCategoryId') ? (int) $request->input('childCategoryId') : null,
            'transactionTypes' => $this->parseList($request->input('transactionTypes', $request->input('transactionType'))),
            'stockCondition' => $request->filled('stockCondition') ? (string) $request->input('stockCondition') : null,
            'batchNo' => $request->filled('batchNo') ? (string) $request->input('batchNo') : null,
            'search' => $request->filled('search') ? trim((string) $request->input('search')) : null,
            'startDate' => $request->filled('startDate') ? (string) $request->input('startDate') : null,
            'endDate' => $request->filled('endDate') ? (string) $request->input('endDate') : null,
        ];

        if ($withPool) {
            $filters['stockPool'] = $request->filled('stockPool') ? (string) $request->input('stockPool') : null;
        }

        if ($withProducts) {
            $filters['productIds'] = array_map('intval', $this->parseList($request->input('productIds')) ?? []);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        if ($effectiveSectorIds !== null) {
            $filters['sectorIds'] = $effectiveSectorIds;
        }

        return $filters;
    }

    /**
     * @return array<int, string>
     */
    private function parseCategories(string $raw): array
    {
        $categories = array_values(array_unique(array_filter(array_map('trim', explode(',', $raw)))));
        $unknown = array_values(array_diff($categories, StockInsightsService::categoryKeys()));

        if ($unknown !== []) {
            throw ValidationException::withMessages([
                'categories' => ['Unknown movement category: ' . implode(', ', $unknown)],
            ]);
        }

        return $categories;
    }

    /**
     * @return array<int, string>|null
     */
    private function parseList(mixed $value): ?array
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (is_string($value)) {
            $value = explode(',', $value);
        }

        if (!is_array($value)) {
            return null;
        }

        $items = array_values(array_filter(array_map(fn ($item) => trim((string) $item), $value), fn ($item) => $item !== ''));

        return count($items) > 0 ? $items : null;
    }

    private function resolveCompanyId(Request $request): ?int
    {
        $requestedCompanyId = $request->filled('companyId') ? (int) $request->input('companyId') : null;
        $userCompanyId = $request->user()?->companyId;

        if (is_numeric($userCompanyId)) {
            return (int) $userCompanyId;
        }

        return $requestedCompanyId;
    }
}
