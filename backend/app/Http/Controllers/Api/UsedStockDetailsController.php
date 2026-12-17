<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\UsedStockDetailsResource;
use App\Services\UsedStockDetailsService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UsedStockDetailsController extends Controller
{
    use SectorFilter;

    public function __construct(
        private UsedStockDetailsService $service
    ) {
    }

    /**
     * GET /api/v2/used-stock/details
     */
    public function index(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $perPage = $this->resolvePaginationLimit($request, 25, 500);

        $filters = $this->buildFilters($request, $companyId, $effectiveSectorIds, $perPage);

        $result = $this->service->getSummary($filters);

        return response()->json([
            'success' => true,
            'data' => UsedStockDetailsResource::collection($result['data']),
            'summary' => $result['summary'],
            'meta' => $result['meta'],
        ]);
    }

    /**
     * GET /api/v2/used-stock/details/{summaryKey}/lines
     */
    public function detailLines(Request $request, string $summaryKey): JsonResponse
    {
        $parts = $this->decodeSummaryKey($summaryKey);

        $companyId = $this->resolveCompanyId($request);
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);

        $lines = $this->service->getDetailLines($parts, [
            'companyId' => $companyId,
            'effectiveSectorIds' => $effectiveSectorIds,
        ]);

        return response()->json([
            'success' => true,
            'data' => $lines,
            'meta' => [
                'total' => count($lines),
            ],
        ]);
    }

    /**
     * Decode a summary key into its component parts.
     */
    private function decodeSummaryKey(string $summaryKey): array
    {
        $decoded = rawurldecode($summaryKey);
        $parts = explode(':', $decoded, 6);

        return [
            'productId' => (int) ($parts[0] ?? 0),
            'sectorId' => (int) ($parts[1] ?? 0),
            'issueType' => $parts[2] ?? '',
            'holderId' => ($parts[3] ?? '') !== '' ? (int) $parts[3] : null,
            'batchNo' => $this->nullableString($parts[4] ?? null),
            'lotNo' => $this->nullableString($parts[5] ?? null),
        ];
    }

    private function buildFilters(Request $request, ?int $companyId, ?array $effectiveSectorIds, int $perPage): array
    {
        return [
            'companyId' => $companyId,
            'effectiveSectorIds' => $effectiveSectorIds,
            'page' => max(1, (int) $request->input('page', 1)),
            'perPage' => $perPage,
            'issueTypes' => $this->parseIssueTypes($request),
            'productId' => $request->filled('productId') ? (int) $request->input('productId') : null,
            'categoryId' => $request->filled('categoryId') ? (int) $request->input('categoryId') : null,
            'subcategoryId' => $request->filled('subcategoryId') ? (int) $request->input('subcategoryId') : null,
            'employeeId' => $request->filled('employeeId') ? (int) $request->input('employeeId') : null,
            'vehicleId' => $request->filled('vehicleId') ? (int) $request->input('vehicleId') : null,
            'departmentId' => $request->filled('departmentId') ? (int) $request->input('departmentId') : null,
            'projectId' => $request->filled('projectId') ? (int) $request->input('projectId') : null,
            'flockId' => $request->filled('flockId') ? (int) $request->input('flockId') : null,
            'batchNo' => $this->nullableString($request->input('batchNo')),
            'lotNo' => $this->nullableString($request->input('lotNo')),
            'startDate' => $this->nullableString($request->input('startDate')),
            'endDate' => $this->nullableString($request->input('endDate')),
            'search' => $this->nullableString($request->input('search')),
        ];
    }

    /**
     * Parse and normalise the comma-separated issueType filter.
     */
    private function parseIssueTypes(Request $request): ?array
    {
        if (! $request->filled('issueType')) {
            return null;
        }

        $raw = $request->input('issueType');
        $types = is_string($raw) ? array_filter(array_map('trim', explode(',', $raw))) : (array) $raw;

        $types = array_map(fn ($type) => $type === 'user' ? 'employee' : $type, $types);

        return array_values(array_unique(array_filter($types, fn ($type) => $type !== '')));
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

    private function nullableString(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (string) $value;
    }
}
