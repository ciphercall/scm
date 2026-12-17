<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProductSerialResource;
use App\Models\Product;
use App\Models\ProductSerial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Read API for the per-serial registry (product_serials).
 *
 * Serial rows are maintained by ProductSerialService across every
 * serial-touching flow; this controller only exposes filters over them.
 */
class ProductSerialController extends Controller
{
    /**
     * GET /api/v2/product-serials
     * Filters: productId, sectorId, status, stockId, search, companyId, page.
     */
    public function index(Request $request): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);

        $query = ProductSerial::with(['product', 'sector']);
        $query->when($companyId !== null, fn ($q) => $q->where('companyId', $companyId));

        if ($request->filled('productId')) {
            $query->where('productId', (int) $request->input('productId'));
        }

        if ($request->filled('sectorId')) {
            $query->where('sectorId', (int) $request->input('sectorId'));
        }

        if ($request->filled('stockId')) {
            $query->where('stockId', (int) $request->input('stockId'));
        }

        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('search')) {
            $query->search((string) $request->input('search'));
        }

        $perPage = $this->resolvePaginationLimit($request, 15, 250);
        $serials = $query->orderBy('serialNo')->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => ProductSerialResource::collection($serials),
            'meta' => $this->paginationMeta($serials),
        ]);
    }

    /**
     * GET /api/v2/products/{product}/serials — product-scoped list.
     */
    public function forProduct(Request $request, Product $product): JsonResponse
    {
        $companyId = $this->resolveCompanyId($request);
        $this->ensureCompanyMatch($product->companyId, $companyId);

        $query = ProductSerial::with(['sector'])
            ->where('productId', $product->id)
            ->when($companyId !== null, fn ($q) => $q->where('companyId', $companyId));

        if ($request->filled('sectorId')) {
            $query->where('sectorId', (int) $request->input('sectorId'));
        }

        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('search')) {
            $query->search((string) $request->input('search'));
        }

        $perPage = $this->resolvePaginationLimit($request, 50, 500);
        $serials = $query->orderBy('serialNo')->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => ProductSerialResource::collection($serials),
            'meta' => $this->paginationMeta($serials),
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

        abort_if(! is_numeric($resourceCompanyId) || (int) $resourceCompanyId !== $companyId, 404);
    }
}
