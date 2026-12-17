<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class BrandController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => 'nullable|string|max:255',
            'categoryId' => 'nullable|integer|exists:categories,id',
        ]);

        $search = trim((string) ($filters['search'] ?? ''));
        $categoryId = $filters['categoryId'] ?? null;

        $brands = Brand::query()
            ->with('category:id,name')
            ->when($categoryId !== null, function ($query) use ($categoryId) {
                $query->where('categoryId', $categoryId);
            })
            ->when($search !== '', function ($query) use ($search) {
                $query->where('name', 'ILIKE', '%' . $search . '%');
            })
            ->orderBy('categoryId')
            ->orderBy('name')
            ->get();

        return response()->json([
            'message' => 'Success!',
            'data' => $brands,
        ], 200);
    }

    /**
     * JWT-only compact brand list for form dropdowns (no brand.read required).
     */
    public function selector(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => 'nullable|string|max:255',
            'categoryId' => 'nullable|integer|exists:categories,id',
        ]);

        $search = trim((string) ($filters['search'] ?? ''));
        $categoryId = $filters['categoryId'] ?? null;

        $brands = Brand::query()
            ->select('id', 'name', 'categoryId')
            ->when($categoryId !== null, function ($query) use ($categoryId) {
                $query->where('categoryId', $categoryId);
            })
            ->when($search !== '', function ($query) use ($search) {
                $query->where('name', 'ILIKE', '%' . $search . '%');
            })
            ->orderBy('categoryId')
            ->orderBy('name')
            ->get();

        return response()->json([
            'message' => 'Success',
            'data' => $brands,
        ], 200);
    }

    /**
     * Real-time duplicate check used by the frontend while the user types.
     * Returns whether the name is taken and, if so, a suggested alternative.
     *
     * GET/POST /api/brands/check-duplicate
     * Body: { categoryId, name, ignoreId? }
     */
    public function checkDuplicate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'categoryId' => 'required|integer|exists:categories,id',
            'name'       => 'required|string|max:255',
            'ignoreId'   => 'nullable|integer',
        ]);

        $name      = $this->normalizeName($data['name']);
        $ignoreId  = isset($data['ignoreId']) ? (int) $data['ignoreId'] : null;
        $duplicate = $this->nameExists((int) $data['categoryId'], $name, $ignoreId);

        if (!$duplicate) {
            return response()->json(['duplicate' => false], 200);
        }

        return response()->json([
            'duplicate'     => true,
            'suggestedName' => $this->generateSuggestedName((int) $data['categoryId'], $name, $ignoreId),
        ], 200);
    }

    public function store(Request $request): JsonResponse
    {
        $payload = $this->validatedPayload($request);
        $this->ensureUniqueName((int) $payload['categoryId'], $payload['name']);

        $brand = Brand::create($payload);

        return response()->json([
            'message' => 'Brand created successfully.',
            'data' => $brand->load('category:id,name'),
        ], 201);
    }

    public function show(Brand $brand): JsonResponse
    {
        $brand->loadMissing('category:id,name');

        return response()->json([
            'message' => 'Success!',
            'data' => $brand,
        ], 200);
    }

    public function update(Request $request, Brand $brand): JsonResponse
    {
        $payload = $this->validatedPayload($request);

        if (
            (int) ($brand->categoryId ?? 0) !== (int) $payload['categoryId']
            && Product::query()->where('brandId', $brand->id)->exists()
        ) {
            throw ValidationException::withMessages([
                'categoryId' => ['This brand is already linked to one or more products and cannot be moved to another category.'],
            ]);
        }

        $this->ensureUniqueName((int) $payload['categoryId'], $payload['name'], $brand->id);

        $brand->update($payload);

        return response()->json([
            'message' => 'Brand updated successfully.',
            'data' => $brand->fresh()->load('category:id,name'),
        ], 200);
    }

    public function destroy(Brand $brand): JsonResponse
    {
        if (Product::query()->where('brandId', $brand->id)->exists()) {
            return response()->json([
                'message' => 'This brand is already linked to one or more products.',
                'errors' => [
                    'brand' => ['This brand is already linked to one or more products.'],
                ],
            ], 422);
        }

        $brand->delete();

        return response()->json([
            'message' => 'Brand deleted successfully.',
        ], 200);
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------

    private function validatedPayload(Request $request): array
    {
        $payload = $request->validate([
            'categoryId'    => 'required|integer|exists:categories,id',
            'name'          => 'required|string|max:255',
            'contactNumber' => 'nullable|string|max:50',
            'description'   => 'nullable|string|max:1000',
        ]);

        $payload['name'] = $this->normalizeName($payload['name']);

        return $payload;
    }

    private function ensureUniqueName(int $categoryId, string $name, ?int $ignoreId = null): void
    {
        if (!$this->nameExists($categoryId, $name, $ignoreId)) {
            return;
        }

        $suggested = $this->generateSuggestedName($categoryId, $name, $ignoreId);

        throw ValidationException::withMessages([
            'name' => [
                "The name \"{$name}\" has already been taken. Try \"{$suggested}\" instead.",
            ],
            'suggestedName' => [$suggested],
        ]);
    }

    /**
     * Checks whether a brand name already exists within the given category.
     */
    private function nameExists(int $categoryId, string $name, ?int $ignoreId = null): bool
    {
        return Brand::query()
            ->where('categoryId', $categoryId)
            ->whereRaw('LOWER(name) = ?', [strtolower($name)])
            ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->exists();
    }

    /**
     * Generates the next available name by appending an incrementing suffix.
     * E.g. "Nike" → "Nike (2)" → "Nike (3)" …
     */
    private function generateSuggestedName(int $categoryId, string $baseName, ?int $ignoreId = null): string
    {
        // Strip any existing " (N)" suffix so we always start from the clean base name
        $cleanBase = preg_replace('/\s*\(\d+\)$/', '', $baseName);

        $counter = 2;
        while (true) {
            $candidate = "{$cleanBase} ({$counter})";
            if (!$this->nameExists($categoryId, $candidate, $ignoreId)) {
                return $candidate;
            }
            $counter++;

            // Safety valve – should never be reached in practice
            if ($counter > 999) {
                return "{$cleanBase} ({$counter})";
            }
        }
    }

    private function normalizeName(string $value): string
    {
        return preg_replace('/\s+/', ' ', trim($value)) ?: trim($value);
    }
}
