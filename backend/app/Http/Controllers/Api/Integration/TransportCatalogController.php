<?php

namespace App\Http\Controllers\Api\Integration;

use App\Http\Controllers\Controller;
use App\Services\Integration\TransportCatalogService;
use Illuminate\Http\JsonResponse;

/**
 * Cross-project catalog API for Transport Management (and similar consumers).
 * Intentionally unauthenticated — see docs/INTEGRATION_TRANSPORT_CATALOG.md.
 */
class TransportCatalogController extends Controller
{
    public function __construct(
        private readonly TransportCatalogService $catalogService
    ) {
    }

    public function catalog(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'meta' => [
                'source' => 'scm',
                'version' => 1,
                'generatedAt' => now()->toIso8601String(),
            ],
            'data' => $this->catalogService->getCatalog(),
        ]);
    }
}
