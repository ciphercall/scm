<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\Sector;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use App\Models\SubCategory;
use App\Services\QuarantineJustificationReportService;
use App\Traits\SectorFilter;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class QuarantineJustificationReportController extends Controller
{
    use SectorFilter;

    public function __construct(private QuarantineJustificationReportService $service) {}

    /**
     * GET /api/v2/quarantine-reports/transfer-justification
     *
     * Why was each product transferred, how much was in the request / quarantine
     * line, and how much has been transferred against it.
     *
     * search, companyId, sectorId (matches from OR to sector), status (transfer status),
     * sourceType (request | quarantine | manual), productId, categoryId, subCategoryId,
     * startDate/endDate (transfer date), page, limit, withOptions=1
     */
    public function transferJustification(Request $request): JsonResponse
    {
        $result = $this->service->transferJustification(
            $this->transferScope($request),
            $this->transferItemFilter($request),
            max(1, (int) $request->input('page', 1)),
            $this->resolvePaginationLimit($request, 25, 200)
        );

        return response()->json([
            'success' => true,
            'data' => $result['rows'],
            'summary' => $result['summary'],
            'pagination' => $result['pagination'],
            'filterOptions' => $request->boolean('withOptions') ? $this->transferFilterOptions($request) : null,
        ]);
    }

    /**
     * GET /api/v2/quarantine-reports/decisions
     *
     * One row per quarantine entry with the decision taken for every product in it,
     * and the lines still pending a decision.
     *
     * search, companyId, sectorId, source, entryStatus, decisionState (all | pending | decided),
     * decision (pending | repair | scrap | wastage | return_to_stock), productId, categoryId,
     * subCategoryId, condition, startDate/endDate (entry date), page, limit, withOptions=1
     */
    public function decisions(Request $request): JsonResponse
    {
        $state = (string) $request->input('decisionState', 'all');
        if (! in_array($state, ['all', 'pending', 'decided'], true)) {
            $state = 'all';
        }

        $result = $this->service->decisions(
            $this->entryScope($request),
            $this->quarantineItemFilter($request),
            $state,
            max(1, (int) $request->input('page', 1)),
            $this->resolvePaginationLimit($request, 25, 200)
        );

        return response()->json([
            'success' => true,
            'data' => $result['rows'],
            'summary' => $result['summary'],
            'pagination' => $result['pagination'],
            'filterOptions' => $request->boolean('withOptions') ? $this->entryFilterOptions($request) : null,
        ]);
    }

    /* ------------------------------------------------------------------ */
    /* scopes                                                              */
    /* ------------------------------------------------------------------ */

    private function transferScope(Request $request): Builder
    {
        $query = StockTransfer::query();

        if ($companyId = $request->input('companyId')) {
            $query->where('companyId', $companyId);
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        // Same user-sector scoping as StockTransferController::index().
        $this->applyBidirectionalSectorFilters(
            $query, $request, 'fromSectorId', 'toSectorId', 'fromSectorId', 'toSectorId', true, false
        );

        $this->applyDateRangeFilter($request, $query, 'transferDate');

        return $query;
    }

    private function transferItemFilter(Request $request): Closure
    {
        return function ($query) use ($request) {
            $this->applyProductHierarchyFilter($request, $query, 'product');

            if ($productId = $request->input('productId')) {
                $query->where('productId', $productId);
            }
            if ($categoryId = $request->input('categoryId')) {
                $query->whereHas('product', fn ($p) => $p->where('categoryId', $categoryId));
            }
            if ($subCategoryId = $request->input('subCategoryId')) {
                $query->whereHas('product', fn ($p) => $p->where('subCategoryId', $subCategoryId));
            }

            $withRequest = fn () => StockTransfer::query()->whereNotNull('requestId')->select('id');
            $withQuarantine = fn () => StockTransfer::query()->whereNotNull('quarantineId')->select('id');

            // Mirrors QuarantineJustificationReportService::sourceType(): request > quarantine > manual.
            switch ($request->input('sourceType')) {
                case 'request':
                    $query->where(fn ($w) => $w->whereNotNull('requestItemId')->orWhereIn('transferId', $withRequest()));
                    break;
                case 'quarantine':
                    $query->whereNull('requestItemId')
                        ->whereNotIn('transferId', $withRequest())
                        ->where(fn ($w) => $w->whereNotNull('quarantineItemId')->orWhereIn('transferId', $withQuarantine()));
                    break;
                case 'manual':
                    $query->whereNull('requestItemId')
                        ->whereNull('quarantineItemId')
                        ->whereNotIn('transferId', $withRequest())
                        ->whereNotIn('transferId', $withQuarantine());
                    break;
            }

            if ($search = trim((string) $request->input('search'))) {
                $query->where(function ($q) use ($search) {
                    $q->where('batchNo', 'ilike', "%{$search}%")
                        ->orWhereHas('product', fn ($p) => $p->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%"))
                        ->orWhereIn('transferId', StockTransfer::query()->where('transferNo', 'ilike', "%{$search}%")->select('id'))
                        ->orWhereIn('transferId', StockTransfer::query()->whereHas('productRequest', fn ($r) => $r->where('requestNo', 'ilike', "%{$search}%"))->select('id'))
                        ->orWhereIn('transferId', StockTransfer::query()->whereHas('quarantine', fn ($e) => $e->where('entryNo', 'ilike', "%{$search}%"))->select('id'));
                });
            }
        };
    }

    /** Same scoping as QuarantineDispositionController, except drafts/cancelled only hidden when no status is chosen. */
    private function entryScope(Request $request): Builder
    {
        $query = QuarantineEntry::query();

        if ($status = $request->input('entryStatus')) {
            $query->where('status', $status);
        } else {
            $query->whereNotIn('status', ['draft', 'cancelled']);
        }

        if ($companyId = $request->input('companyId')) {
            $query->where('companyId', $companyId);
        }
        if ($source = $request->input('source')) {
            $query->where('source', $source);
        }

        $this->applyBidirectionalSectorFilters(
            $query, $request, 'sectorId', 'quarantineSectorId', 'sectorId', 'quarantineSectorId', true, false
        );

        $this->applyDateRangeFilter($request, $query, 'entryDate');

        return $query;
    }

    private function quarantineItemFilter(Request $request): Closure
    {
        return function ($query) use ($request) {
            $this->applyProductHierarchyFilter($request, $query, 'product');

            if ($productId = $request->input('productId')) {
                $query->where('productId', $productId);
            }
            if ($categoryId = $request->input('categoryId')) {
                $query->whereHas('product', fn ($p) => $p->where('categoryId', $categoryId));
            }
            if ($subCategoryId = $request->input('subCategoryId')) {
                $query->whereHas('product', fn ($p) => $p->where('subCategoryId', $subCategoryId));
            }
            if ($condition = $request->input('condition')) {
                $query->where('condition', $condition);
            }
            if ($decision = $request->input('decision')) {
                $query->where('decision', $decision);
            }

            if ($search = trim((string) $request->input('search'))) {
                $query->where(function ($q) use ($search) {
                    $q->where('batchNo', 'ilike', "%{$search}%")
                        ->orWhereHas('product', fn ($p) => $p->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%"))
                        ->orWhereIn(
                            'quarantineEntryId',
                            QuarantineEntry::query()->where('entryNo', 'ilike', "%{$search}%")->select('id')
                        );
                });
            }
        };
    }

    /* ------------------------------------------------------------------ */
    /* filter dropdown options                                             */
    /* ------------------------------------------------------------------ */

    private function transferFilterOptions(Request $request): array
    {
        $scoped = $this->transferScope($request->duplicate($request->except(['sectorId', 'status'])));

        $transfers = (clone $scoped)->get(['id', 'fromSectorId', 'toSectorId']);
        $sectorIds = $transfers->pluck('fromSectorId')->merge($transfers->pluck('toSectorId'))->filter()->unique()->values();

        $productIds = StockTransferItem::query()
            ->whereIn('transferId', (clone $scoped)->select('id'))
            ->whereNotNull('productId')
            ->distinct()
            ->pluck('productId');

        return $this->buildOptions($sectorIds, $productIds) + [
            'statuses' => StockTransfer::query()->whereNotNull('status')->distinct()->orderBy('status')->pluck('status')->values(),
        ];
    }

    private function entryFilterOptions(Request $request): array
    {
        $scoped = $this->entryScope($request->duplicate($request->except(['sectorId', 'quarantineSectorId', 'entryStatus'])));

        $entries = (clone $scoped)->get(['id', 'sectorId', 'quarantineSectorId']);
        $sectorIds = $entries->pluck('sectorId')->merge($entries->pluck('quarantineSectorId'))->filter()->unique()->values();

        $productIds = QuarantineItem::query()
            ->whereIn('quarantineEntryId', (clone $scoped)->select('id'))
            ->whereNotNull('productId')
            ->distinct()
            ->pluck('productId');

        return $this->buildOptions($sectorIds, $productIds) + [
            'statuses' => QuarantineEntry::query()->whereNotNull('status')->distinct()->orderBy('status')->pluck('status')->values(),
        ];
    }

    /** Company / sector / category / sub category / product dropdowns (selected category is NOT applied, so it can be changed). */
    private function buildOptions(Collection $sectorIds, Collection $productIds): array
    {
        $products = Product::query()
            ->whereIn('id', $productIds)
            ->orderBy('productName')
            ->get(['id', 'productName', 'productId', 'categoryId', 'subCategoryId']);

        $nameOf = fn ($m) => $m->name ?? $m->categoryName ?? $m->subCategoryName ?? $m->nameEn ?? ('#'.$m->id);

        $categories = Category::query()
            ->whereIn('id', $products->pluck('categoryId')->filter()->unique())
            ->get()
            ->map(fn ($c) => ['id' => $c->id, 'name' => $nameOf($c)])
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();

        $subCategories = SubCategory::query()
            ->whereIn('id', $products->pluck('subCategoryId')->filter()->unique())
            ->get()
            ->map(fn ($s) => [
                'id' => $s->id,
                'name' => $nameOf($s),
                'categoryId' => $products->firstWhere('subCategoryId', $s->id)?->categoryId,
            ])
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();

        return [
            'sectors' => Sector::query()->whereIn('id', $sectorIds)->orderBy('name')->get(['id', 'name'])
                ->map(fn ($s) => ['id' => $s->id, 'name' => $s->name])->values(),
            'companies' => Company::query()->where('status', 'approved')->orderBy('nameEn')->get(['id', 'nameEn'])
                ->map(fn ($c) => ['id' => $c->id, 'name' => $c->nameEn])->values(),
            'categories' => $categories,
            'subCategories' => $subCategories,
            'products' => $products->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->productName,
                'sku' => $p->productId,
                'categoryId' => $p->categoryId,
                'subCategoryId' => $p->subCategoryId,
            ])->values(),
        ];
    }
}
