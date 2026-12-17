<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AssignStockLineSerialsRequest;
use App\Services\InventorySerialAssignmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventorySerialAssignmentController extends Controller
{
    public function __construct(private InventorySerialAssignmentService $service)
    {
    }

    /** Serial-tracked products with entity-held stock in a sector (drives the product dropdown). */
    public function products(Request $request): JsonResponse
    {
        $v = $request->validate([
            'sectorId' => ['required', 'integer', 'exists:sectors,id'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->service->assignableProducts(
                (int) $v['sectorId'],
                $this->sectorScope($request),
                $v['search'] ?? null
            ),
        ]);
    }

    /** Assigned stock lines of one product in one sector, with serial progress counters. */
    public function lines(Request $request): JsonResponse
    {
        $v = $request->validate([
            'productId' => ['required', 'integer', 'exists:products,id'],
            'sectorId' => ['required', 'integer', 'exists:sectors,id'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->service->lines(
                (int) $v['productId'],
                (int) $v['sectorId'],
                $this->sectorScope($request),
                $v['search'] ?? null
            ),
        ]);
    }

    /** One stock line with its per-item serial slots (locked rows + empty rows). */
    public function items(Request $request, int $line): JsonResponse
    {
        $v = $request->validate([
            'lineType' => ['required', Rule::in(InventorySerialAssignmentService::LINE_TYPES)],
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->service->lineItems($line, $v['lineType'], $this->sectorScope($request)),
        ]);
    }

    /** Attach serial numbers (optional barcodes, index-aligned) to the line's remaining items. */
    public function assign(AssignStockLineSerialsRequest $request, int $line): JsonResponse
    {
        $v = $request->validated();

        $result = $this->service->assign(
            $line,
            $v['lineType'],
            $v['serial_numbers'],
            $v['barcodes'] ?? [],
            $this->sectorScope($request),
            $request->user()?->id
        );

        $message = count($result['assigned']) . ' serial number(s) assigned.';
        if (!empty($result['skipped'])) {
            $message .= ' ' . count($result['skipped']) . ' serial number(s) already assigned to this holder were skipped.';
        }

        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $result,
        ], 201);
    }

    /** Same sector scoping used by InventorySerialController. */
    private function sectorScope(Request $request): ?array
    {
        $user = $request->user();

        return $user && method_exists($user, 'resolveAccessibleSectorIds')
            ? $user->resolveAccessibleSectorIds()
            : null;
    }
}
