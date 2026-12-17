<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\InventorySerialTransactionResource;
use App\Services\InventorySerialTransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventorySerialTransactionController extends Controller
{
    public function index(
        Request $request,
        InventorySerialTransactionService $service
    ): JsonResponse {
        $filters = $request->all();
        $scope = $request->user() && method_exists($request->user(), 'resolveAccessibleSectorIds')
            ? $request->user()->resolveAccessibleSectorIds()
            : null;

        $result = $service->list($filters, $scope);

        return response()->json([
            'success' => true,
            'data' => InventorySerialTransactionResource::collection(
                $result->getCollection()
            )->resolve(),
            'meta' => [
                'current_page' => $result->currentPage(),
                'last_page' => $result->lastPage(),
                'per_page' => $result->perPage(),
                'total' => $result->total(),
            ],
           'summary' => $service->summary($filters, $scope),
        ]);
    }
}
