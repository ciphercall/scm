<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Sector;
use App\Models\StockValuation;
use App\Services\StockValuationService;
use App\Http\Resources\StockValuationResource;
use App\Http\Requests\CalculateValuationRequest;
use App\Http\Requests\ClosePeriodRequest;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class StockValuationController extends Controller
{
    use SectorFilter;
    private const VALUATION_COLUMNS = [
        'id', 'productId', 'sectorId', 'companyId', 'valuationDate', 'method', 'quantity',
        'unitCost', 'totalValue', 'standardCost', 'variance', 'periodStart', 'periodEnd',
        'isPeriodClosed', 'createdBy', 'created_at', 'updated_at',
    ];

    protected $valuationService;

    public function __construct(StockValuationService $valuationService)
    {
        $this->valuationService = $valuationService;
    }

    /**
     * Get valuations with filters
     */
    public function index(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $columns = $request->boolean('withLayers')
            ? [...self::VALUATION_COLUMNS, 'costLayers']
            : self::VALUATION_COLUMNS;
        $query = StockValuation::query()
            ->select($columns)
            ->with([
                'product:id,productId,productName',
                'sector:id,name',
                'creator:id,name',
            ]);
        $query->when($companyId !== null, fn ($valuationQuery) => $valuationQuery->where('companyId', $companyId));

        if ($request->has('productId')) {
            $query->where('productId', $request->productId);
        }

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        if ($request->has('method')) {
            $query->where('method', $request->method);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('method', 'ilike', "%{$search}%")
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"));

                if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $search) === 1) {
                    $searchQuery->orWhereDate('valuationDate', $search);
                }
            });
        }

        $this->applyDateRangeFilter($request, $query, 'valuationDate');

        if ($request->has('periodClosed')) {
            $query->where('isPeriodClosed', $request->periodClosed);
        }

        $perPage = $this->resolvePaginationLimit($request, 100, 100);
        $valuations = $query->orderBy('valuationDate', 'desc')->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => StockValuationResource::collection($valuations),
            'meta' => $this->paginationMeta($valuations),
        ]);
    }

    /**
     * Calculate valuation
     */
    public function calculate(CalculateValuationRequest $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->assertCompanyContext(
            $companyId,
            $request->filled('productId') ? (int) $request->productId : null,
            $request->filled('sectorId') ? (int) $request->sectorId : null
        );
        $this->assertManagedSector($request->sectorId);

        try {
            $valuation = $this->valuationService->calculateValuation(
                $request->productId,
                $request->sectorId,
                $request->method ?? 'fifo',
               $request->date ?? now()->toDateString()
            );

            return response()->json([
                'success' => true,
                'message' => 'Valuation calculated successfully',
                'data' => new StockValuationResource($valuation),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
    }

    /**
     * Get valuation report
     */
    public function valuationReport(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->assertCompanyContext(
            $companyId,
            $request->filled('productId') ? (int) $request->input('productId') : null,
            $request->filled('sectorId') ? (int) $request->input('sectorId') : null
        );

        $filters = $this->mergeEffectiveSectorIdsIntoFilters([
            'companyId' => $companyId,
            'productId' => $request->input('productId'),
            'sectorId' => $request->input('sectorId'),
            'method' => $request->input('method'),
            'startDate' => $request->input('startDate'),
            'endDate' => $request->input('endDate'),
        ], $request);

        if ($request->has('periodClosed')) {
            $filters['periodClosed'] = $request->boolean('periodClosed');
        }

        if ($request->filled('search')) {
            $filters['search'] = trim((string) $request->input('search'));
        }

        if ($request->boolean('withLayers')) {
            $filters['withLayers'] = true;
        }

        $perPage = $this->resolvePaginationLimit($request, 100, 250);
        $report = $this->valuationService->getValuationReport(array_filter($filters, fn ($value) => $value !== null && $value !== ''), $perPage);

        return response()->json([
            'success' => true,
            'data' => StockValuationResource::collection($report),
            'meta' => $this->paginationMeta($report),
        ]);
    }

    /**
     * Close accounting period
     */
    public function closePeriod(ClosePeriodRequest $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->assertCompanyContext(
            $companyId,
            $request->filled('productId') ? (int) $request->productId : null,
            $request->filled('sectorId') ? (int) $request->sectorId : null
        );
        $this->assertManagedSector($request->sectorId);

        try {
            $this->valuationService->closePeriod(
                $request->productId,
                $request->sectorId,
                $request->periodEnd
            );

            return response()->json([
                'success' => true,
                'message' => 'Period closed successfully',
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 400);
        }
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

    private function assertCompanyContext(?int $companyId, ?int $productId, ?int $sectorId): void
    {
        if ($companyId === null) {
            return;
        }

        if ($productId !== null) {
            abort_if(!Product::query()->whereKey($productId)->where('companyId', $companyId)->exists(), 404);
        }

        if ($sectorId !== null) {
            abort_if(!Sector::query()->whereKey($sectorId)->where('companyId', $companyId)->exists(), 404);
        }
    }
}