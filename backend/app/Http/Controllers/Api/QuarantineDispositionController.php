<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\Sector;
use App\Models\SubCategory;
use App\Models\Company;
use App\Services\QuarantineDispositionReportService;
use App\Traits\SectorFilter;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuarantineDispositionController extends Controller
{
    use SectorFilter;

    public function __construct(private QuarantineDispositionReportService $service) {}

    /**
     * GET /api/v2/quarantine-disposition
     *
     * tab          repair | scrap | wastage | return_to_stock   (default repair)
     * stage        not_created | draft | ... | awaiting_return | returned | all   (downstream status)
     * search       product name / SKU / batch / quarantine entry no
     * companyId, sectorId, quarantineSectorId, source, entryStatus, condition
     * decidedFrom, decidedTo               (date the line was decided)
     * + the same entry-date and product-hierarchy params QuarantineController::index() accepts
     * page, limit   (limit up to 1000 — the print view pulls pages of 1000)
     * withOptions=1   also return filterOptions (sectors/companies) — send on first load only
     */
    public function index(Request $request): JsonResponse
    {
        $tab = (string) $request->input('tab', 'repair');

        if (! in_array($tab, QuarantineDispositionReportService::TABS, true)) {
            return response()->json(['message' => 'Invalid tab. Use repair, scrap, wastage or return_to_stock.'], 422);
        }

        // $itemFilter = function ($query) use ($request) {
        //     $this->applyProductHierarchyFilter($request, $query, 'product');

        //     if ($condition = $request->input('condition')) {
        //         $query->where('condition', $condition);
        //     }

        //     if ($from = $request->input('decidedFrom')) {
        //         $query->whereDate('decidedAt', '>=', $from);
        //     }

        //     if ($to = $request->input('decidedTo')) {
        //         $query->whereDate('decidedAt', '<=', $to);
        //     }

        //     if ($search = trim((string) $request->input('search'))) {
        //         $query->where(function ($q) use ($search) {
        //             $q->where('batchNo', 'ilike', "%{$search}%")
        //                 ->orWhereHas('product', function ($p) use ($search) {
        //                     $p->where('productName', 'ilike', "%{$search}%")
        //                         ->orWhere('productId', 'ilike', "%{$search}%");
        //                 })
        //                 ->orWhereIn(
        //                     'quarantineEntryId',
        //                     QuarantineEntry::query()->where('entryNo', 'ilike', "%{$search}%")->select('id')
        //                 );
        //         });
        //     }
        // };

        $itemFilter = $this->itemFilter($request);

        $result = $this->service->report(
            $this->entryScope($request),
            $itemFilter,
            $tab,
            $request->input('stage'),
            max(1, (int) $request->input('page', 1)),
            $this->resolvePaginationLimit($request, 25, 1000)
        );

        return response()->json([
            'success' => true,
            'data' => $result['rows'],
            'summary' => $result['summary'],
            'pagination' => $result['pagination'],
            'filterOptions' => $request->boolean('withOptions') ? $this->filterOptions($request) : null,
        ]);
    }

    private function itemFilter(Request $request): \Closure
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

            if ($from = $request->input('decidedFrom')) {
                $query->whereDate('decidedAt', '>=', $from);
            }

            if ($to = $request->input('decidedTo')) {
                $query->whereDate('decidedAt', '<=', $to);
            }

            if ($search = trim((string) $request->input('search'))) {
                $query->where(function ($q) use ($search) {
                    $q->where('batchNo', 'ilike', "%{$search}%")
                        ->orWhereHas('product', function ($p) use ($search) {
                            $p->where('productName', 'ilike', "%{$search}%")
                                ->orWhere('productId', 'ilike', "%{$search}%");
                        })
                        ->orWhereIn(
                            'quarantineEntryId',
                            QuarantineEntry::query()->where('entryNo', 'ilike', "%{$search}%")->select('id')
                        );
                });
            }
        };
    }

    /** GET /api/v2/quarantine-disposition/overview — same filters as index, no tab/stage/page. */
    public function overview(Request $request): JsonResponse
    {
        $result = $this->service->overview(
            $this->entryScope($request),
            $this->itemFilter($request),
            fn (string $status) => $this->entryScope($request, $status)
        );

        return response()->json([
            'success' => true,
            'data' => $result['sections'],
            'summary' => $result['summary'],
            'filterOptions' => $request->boolean('withOptions') ? $this->filterOptions($request) : null,
        ]);
    }

    /**
     * Same scoping QuarantineController::index() uses, minus drafts/cancelled:
     * a cancelled entry already put its stock back, and drafts have no decisions.
     */
    private function entryScope(Request $request, ?string $onlyStatus = null): Builder
    {
        $query = QuarantineEntry::query();

        if ($onlyStatus !== null) {
            $query->where('status', $onlyStatus);
        } else {
            $query->whereNotIn('status', ['draft', 'cancelled']);
        }
        if ($companyId = $request->input('companyId')) {
            $query->where('companyId', $companyId);
        }

        if ($source = $request->input('source')) {
            $query->where('source', $source);
        }

        if ($status = $request->input('entryStatus')) {
            $query->where('status', $status);
        }

        $this->applyBidirectionalSectorFilters(
            $query,
            $request,
            'sectorId',
            'quarantineSectorId',
            'sectorId',
            'quarantineSectorId',
            true,
            false
        );

        $this->applyDateRangeFilter($request, $query, 'entryDate');

        return $query;
    }

    /**
     * Dropdown options come from entries the user can actually see, with the
     * sector params stripped so the sector list doesn't collapse to the
     * current selection.
     */
    private function filterOptions(Request $request): array
    {
        $scoped = $this->entryScope($request->duplicate($request->except(['sectorId', 'quarantineSectorId'])));

        $entries = $scoped->with('company:id,nameEn')->get(['id', 'companyId', 'sectorId', 'quarantineSectorId']);

        $sectorIds = $entries->pluck('sectorId')
            ->merge($entries->pluck('quarantineSectorId'))
            ->filter()
            ->unique()
            ->values();

        // Use products present in visible quarantine entries. Do not apply the
        // selected category here: the user must be able to change categories.
        $productIds = QuarantineItem::query()
            ->whereIn('quarantineEntryId', (clone $scoped)->select('id'))
            ->whereNotNull('productId')
            ->distinct()
            ->pluck('productId');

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
            'sectors' => Sector::query()
                ->whereIn('id', $sectorIds)
                ->orderBy('name')
                ->get(['id', 'name'])
                ->map(fn ($s) => ['id' => $s->id, 'name' => $s->name])
                ->values(),
            'companies' => Company::query()
                ->where('status', 'approved')
                ->orderBy('nameEn')
                ->get(['id', 'nameEn'])
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'name' => $c->nameEn,
                ])
                ->values(),

            // in the returned array:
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
