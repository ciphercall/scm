<?php

namespace App\Http\Controllers\Api\Integration;

use App\Http\Controllers\Controller;
use App\Http\Requests\Integration\StoreVehicleStockIssueRequest;
use App\Services\Integration\VehicleStockIssueService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Public stock endpoints for Transport Management (and similar consumers):
 * read a sector's product stock, and create a fully-issued Vehicle-Wise
 * stock issue. Intentionally unauthenticated — see
 * docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md.
 */
class TransportStockController extends Controller
{
    public function __construct(
        private readonly VehicleStockIssueService $service
    ) {
    }

    public function sectorStock(Request $request): JsonResponse
    {
        $sectorName = trim((string) $request->query('sector', ''));
        $sectorCodeParam = $request->query('sectorCode');
        $hasSectorCode = $sectorCodeParam !== null && $sectorCodeParam !== '';

        if ($sectorName === '' && ! $hasSectorCode) {
            return response()->json([
                'success' => false,
                'message' => 'The sector query parameter is required.',
                'errors' => ['sector' => ['The sector query parameter is required.']],
            ], 422);
        }

        $sectorCode = null;
        if ($hasSectorCode) {
            if (! is_scalar($sectorCodeParam) || is_bool($sectorCodeParam) || ! is_numeric($sectorCodeParam)) {
                return response()->json([
                    'success' => false,
                    'message' => 'The sectorCode query parameter must be an integer.',
                    'errors' => ['sectorCode' => ['The sectorCode query parameter must be an integer.']],
                ], 422);
            }

            $sectorCode = (int) $sectorCodeParam;
        }

        $productName = trim((string) $request->query('product', ''));
        if ($productName === '') {
            $productName = (string) config('services.integration.diesel_product', 'Diesel');
        }

        return response()->json([
            'success' => true,
            'meta' => [
                'source' => 'scm',
                'version' => 1,
                'generatedAt' => now()->toIso8601String(),
            ],
            'data' => $this->service->sectorProductStock($sectorName, $productName, $sectorCode),
        ]);
    }

    public function storeVehicleIssue(StoreVehicleStockIssueRequest $request): JsonResponse
    {
        $result = $this->service->issueToVehicle($request->validated());

        return response()->json([
            'success' => true,
            'meta' => [
                'source' => 'scm',
                'version' => 1,
                'generatedAt' => now()->toIso8601String(),
            ],
            'data' => $this->service->presentIssue($result['issue'], $result['resolved']),
        ], 201);
    }
}
