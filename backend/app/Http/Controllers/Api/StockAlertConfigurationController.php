<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SectorStockPolicy;
use App\Services\StockAlertConfigurationService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockAlertConfigurationController extends Controller
{
    use SectorFilter;

    public function __construct(private StockAlertConfigurationService $service) {}

    public function index(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $perPage = $this->resolvePaginationLimit($request, 25, 100);

        $paginator = $this->service->paginate($this->mergeEffectiveSectorIdsIntoFilters([
            'companyId' => $companyId,
            'sectorId' => $request->input('sectorId'),
            'productId' => $request->input('productId'),
            'isActive' => $request->input('isActive'),
            'search' => $request->input('search'),
        ], $request), $perPage);

        return response()->json([
            'success' => true,
            'data' => $paginator->items(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function summary(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);

        return response()->json([
            'success' => true,
            'data' => $this->service->summary($companyId, $effective),
        ]);
    }

    public function show(Request $request, SectorStockPolicy $configuration): JsonResponse
    {
        $this->ensureCompanyMatch($configuration->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($configuration->sectorId);

        return response()->json([
            'success' => true,
            'data' => $this->service->find($configuration->id),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'productId' => 'required|exists:products,id',
            'minQty' => 'nullable|numeric|min:0',
            'maxQty' => 'nullable|numeric|min:0',
            'reorderLevel' => 'nullable|numeric|min:0',
            'safetyStock' => 'nullable|numeric|min:0',
            'isActive' => 'nullable|boolean',
            'remarks' => 'nullable|string',
        ]);

        $companyId = $this->resolveCompanyId($request);
        if ($companyId !== null && (int) $data['companyId'] !== $companyId) {
            abort(403, 'Company scope mismatch.');
        }

        $this->assertManagedSector($data['sectorId']);

        $policy = $this->service->create($data, (int) $request->user()->id);

        return response()->json(['success' => true, 'data' => $policy], 201);
    }

    public function update(Request $request, SectorStockPolicy $configuration): JsonResponse
    {
        $this->ensureCompanyMatch($configuration->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($configuration->sectorId);

        $data = $request->validate([
            'minQty' => 'nullable|numeric|min:0',
            'maxQty' => 'nullable|numeric|min:0',
            'reorderLevel' => 'nullable|numeric|min:0',
            'safetyStock' => 'nullable|numeric|min:0',
            'isActive' => 'nullable|boolean',
            'remarks' => 'nullable|string',
        ]);

        $policy = $this->service->update($configuration, $data, (int) $request->user()->id);

        return response()->json(['success' => true, 'data' => $policy]);
    }

    public function destroy(Request $request, SectorStockPolicy $configuration): JsonResponse
    {
        $this->ensureCompanyMatch($configuration->companyId, $this->resolveCompanyId($request));
        $this->assertManagedSector($configuration->sectorId);

        // Prefer deactivate so Sector Stock policy tab and history stay intact.
        $policy = $this->service->deactivate($configuration, (int) $request->user()->id);

        return response()->json([
            'success' => true,
            'message' => 'Stock alert configuration deactivated.',
            'data' => $policy,
        ]);
    }

    public function check(Request $request): JsonResponse
    {
        $data = $request->validate([
            'sectorId' => 'required|exists:sectors,id',
            'productIds' => 'required|array|min:1',
            'productIds.*' => 'integer|exists:products,id',
        ]);

        $this->assertManagedSector($data['sectorId']);

        $result = $this->service->check((int) $data['sectorId'], $data['productIds']);

        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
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

    private function ensureCompanyMatch(mixed $resourceCompanyId, ?int $companyId): void
    {
        if ($companyId === null) {
            return;
        }

        abort_if(!is_numeric($resourceCompanyId) || (int) $resourceCompanyId !== $companyId, 404);
    }
}
