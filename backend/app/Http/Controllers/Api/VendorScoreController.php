<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\RecalculateVendorScorecardsJob;
use App\Models\VendorScorecard;
use App\Services\VendorScoreService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VendorScoreController extends Controller
{
    private const SCORECARD_COLUMNS = [
        'id',
        'scorecardNo',
        'companyId',
        'vendorId',
        'productId',
        'categoryId',
        'reviewCycleId',
        'totalScore',
        'maxScore',
        'scoreDate',
        'status',
        'created_at',
        'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'vendor:id,display_name,legal_name,vendor_code',
        'product:id,productId,productName,brand,companyId',
    ];

    private const FACTOR_RELATIONS = [
        'factorScores:id,scorecardId,factorId,rawValue,scoreValue,calculationNote',
        'factorScores.factor:id,factorCode,factorName,weightPercent',
    ];

    public function __construct(private VendorScoreService $vendorScoreService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $limit = $this->resolvePaginationLimit($request, 250, 500);
        $includeFactors = $request->boolean('withFactors');

        $scorecards = $this->applyScorecardFilters(VendorScorecard::query(), $request)
            ->select(self::SCORECARD_COLUMNS)
            ->with($this->scorecardRelations($includeFactors))
            ->orderByDesc('scoreDate')
            ->paginate($limit);

        return response()->json([
            'success' => true,
            'data' => $scorecards->getCollection()
                ->map(fn (VendorScorecard $scorecard) => $this->toScorecardRow($scorecard, $includeFactors))
                ->values(),
            'meta' => $this->paginationMeta($scorecards),
        ]);
    }

    public function summary(Request $request): JsonResponse
    {
        $limit = $this->resolvePaginationLimit($request, 250, 500);

        $scorecards = $this->applyScorecardFilters(VendorScorecard::query(), $request)
            ->with([
                'vendor:id,display_name,legal_name,vendor_code',
                'product:id,productId,productName,brand,companyId',
            ])
            ->select('id', 'companyId', 'vendorId', 'productId', 'reviewCycleId', 'totalScore', 'maxScore', 'scoreDate', 'status', 'created_at', 'updated_at')
            ->orderByDesc('scoreDate')
            ->paginate($limit);

        return response()->json([
            'success' => true,
            'data' => $scorecards->getCollection()->map(fn (VendorScorecard $scorecard) => $this->toSummaryRow($scorecard))->values(),
            'meta' => $this->paginationMeta($scorecards),
        ]);
    }

    public function scope(Request $request): JsonResponse
    {
        $limit = max(1, min((int) $request->input('limit', 1000), 1000));

        $pairs = $this->applyScorecardFilters(VendorScorecard::query(), $request)
            ->with([
                'vendor:id,display_name,legal_name,vendor_code',
                'product:id,productId,productName,brand,companyId',
            ])
            ->select('companyId', 'vendorId', 'productId')
            ->distinct()
            ->limit($limit)
            ->get()
            ->map(fn (VendorScorecard $scorecard) => $this->toScopeRow($scorecard))
            ->sortBy([
                ['vendorName', 'asc'],
                ['productName', 'asc'],
            ])
            ->values();

        return response()->json([
            'success' => true,
            'data' => $pairs,
            'meta' => [
                'count' => $pairs->count(),
                'limit' => $limit,
            ],
        ]);
    }

    public function recalculate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'companyId' => 'required|exists:companies,id',
            'vendorId' => 'nullable|exists:vendors,id',
            'productId' => 'required|exists:products,id',
        ]);

        $vendorId = !empty($data['vendorId']) ? (int) $data['vendorId'] : null;

        RecalculateVendorScorecardsJob::dispatch(
            (int) $data['companyId'],
            (int) $data['productId'],
            $vendorId,
            auth()->id(),
        );

        $scorecards = VendorScorecard::query()
            ->select(self::SCORECARD_COLUMNS)
            ->with(self::COMPACT_RELATIONS)
            ->where('companyId', (int) $data['companyId'])
            ->where('productId', (int) $data['productId'])
            ->when($vendorId !== null, fn ($query) => $query->where('vendorId', $vendorId))
            ->orderByDesc('scoreDate')
            ->get();

        return response()->json([
            'success' => true,
            'queued' => true,
            'message' => $vendorId !== null
                ? 'Vendor-product scorecard recalculation queued successfully. Existing scorecards returned until the worker completes.'
                : 'Product-wide vendor scorecard recalculation queued successfully. Existing scorecards returned until the worker completes.',
            'data' => $scorecards->map(fn (VendorScorecard $scorecard) => $this->toScorecardRow($scorecard))->values(),
        ], 202);
    }

    public function byProduct(Request $request, int $productId): JsonResponse
    {
        $companyId = $this->resolvePositiveInteger($request->input('companyId'));
        $vendorId = $this->resolvePositiveInteger($request->input('vendorId'));
        $limit = $this->resolvePaginationLimit($request, 250, 500);
        $includeFactors = !$request->has('withFactors') || $request->boolean('withFactors');

        $scorecards = VendorScorecard::query()
            ->select(self::SCORECARD_COLUMNS)
            ->with($this->scorecardRelations($includeFactors))
            ->where('productId', $productId)
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
            ->when($vendorId !== null, fn ($query) => $query->where('vendorId', $vendorId))
            ->orderByDesc('scoreDate')
            ->limit($limit)
            ->get();

        if ($scorecards->isEmpty() && $companyId !== null) {
            RecalculateVendorScorecardsJob::dispatch($companyId, $productId, $vendorId, auth()->id());

            return response()->json([
                'success' => true,
                'queued' => true,
                'message' => $vendorId !== null
                    ? 'Vendor-product scorecard rebuild queued successfully. Refresh after the worker completes to see the updated scorecard.'
                    : 'Vendor scorecard rebuild queued for this product. Refresh after the worker completes to see the updated scorecards.',
                'data' => [],
            ], 202);
        }

        return response()->json([
            'success' => true,
            'data' => $scorecards->map(fn (VendorScorecard $scorecard) => $this->toScorecardRow($scorecard, $includeFactors))->values(),
        ]);
    }

    public function productScore(Request $request, int $productId): JsonResponse
    {
        return $this->byProduct($request, $productId);
    }

    public function byVendor(Request $request, int $vendorId): JsonResponse
    {
        $limit = $this->resolvePaginationLimit($request, 250, 500);
        $includeFactors = !$request->has('withFactors') || $request->boolean('withFactors');

        $scorecards = VendorScorecard::query()
            ->select(self::SCORECARD_COLUMNS)
            ->with($this->scorecardRelations($includeFactors))
            ->where('vendorId', $vendorId)
            ->when($request->filled('productId'), fn ($query) => $query->where('productId', $request->productId))
            ->orderByDesc('scoreDate')
            ->limit($limit)
            ->get();

        return response()->json([
            'success' => true,
            'data' => $scorecards->map(fn (VendorScorecard $scorecard) => $this->toScorecardRow($scorecard, $includeFactors))->values(),
        ]);
    }

    private function scorecardRelations(bool $includeFactors = false): array
    {
        return $includeFactors
            ? array_merge(self::COMPACT_RELATIONS, self::FACTOR_RELATIONS)
            : self::COMPACT_RELATIONS;
    }

    private function resolvePositiveInteger(mixed $value): ?int
    {
        $resolved = filter_var($value, FILTER_VALIDATE_INT);

        return $resolved && $resolved > 0 ? $resolved : null;
    }

    private function applyScorecardFilters($query, Request $request)
    {
        return $query
            ->when($request->filled('companyId'), fn ($builder) => $builder->where('companyId', $request->input('companyId')))
            ->when($request->filled('vendorId'), fn ($builder) => $builder->where('vendorId', $request->input('vendorId')))
            ->when($request->filled('productId'), fn ($builder) => $builder->where('productId', $request->input('productId')))
            ->when($request->filled('status'), fn ($builder) => $builder->where('status', $request->input('status')))
            ->when($request->filled('startDate'), fn ($builder) => $builder->whereDate('scoreDate', '>=', $request->input('startDate')))
            ->when($request->filled('endDate'), fn ($builder) => $builder->whereDate('scoreDate', '<=', $request->input('endDate')));
    }

    private function toSummaryRow(VendorScorecard $scorecard): array
    {
        return [
            'id' => $scorecard->id,
            'companyId' => $scorecard->companyId,
            'vendorId' => $scorecard->vendorId,
            'vendorName' => $this->vendorLabel($scorecard),
            'productId' => $scorecard->productId,
            'productName' => $scorecard->product?->productName ?: $scorecard->product?->productId,
            'brandName' => $scorecard->product?->brand,
            'reviewCycleId' => $scorecard->reviewCycleId,
            'totalScore' => $scorecard->totalScore,
            'maxScore' => $scorecard->maxScore,
            'scoreDate' => optional($scorecard->scoreDate)->format('Y-m-d'),
            'status' => $scorecard->status,
            'createdAt' => optional($scorecard->created_at)->toISOString(),
            'updatedAt' => optional($scorecard->updated_at)->toISOString(),
        ];
    }

    private function toScorecardRow(VendorScorecard $scorecard, bool $includeFactors = false): array
    {
        $row = $this->toSummaryRow($scorecard) + [
            'scorecardNo' => $scorecard->scorecardNo,
            'categoryId' => $scorecard->categoryId,
        ];

        if ($includeFactors) {
            $row['factorScores'] = $scorecard->factorScores
                ->map(fn ($score): array => [
                    'id' => $score->id,
                    'factorId' => $score->factorId,
                    'rawValue' => $score->rawValue,
                    'scoreValue' => $score->scoreValue,
                    'calculationNote' => $score->calculationNote,
                    'factor' => $score->factor ? [
                        'id' => $score->factor->id,
                        'factorCode' => $score->factor->factorCode,
                        'factorName' => $score->factor->factorName,
                        'weightPercent' => $score->factor->weightPercent,
                    ] : null,
                ])
                ->values();
        }

        return $row;
    }

    private function toScopeRow(VendorScorecard $scorecard): array
    {
        return [
            'companyId' => $scorecard->companyId,
            'vendorId' => $scorecard->vendorId,
            'vendorName' => $this->vendorLabel($scorecard),
            'productId' => $scorecard->productId,
            'productName' => $scorecard->product?->productName ?: $scorecard->product?->productId,
            'brandName' => $scorecard->product?->brand,
        ];
    }

    private function vendorLabel(VendorScorecard $scorecard): ?string
    {
        return $scorecard->vendor?->display_name
            ?: $scorecard->vendor?->legal_name
            ?: $scorecard->vendor?->vendor_code;
    }
}