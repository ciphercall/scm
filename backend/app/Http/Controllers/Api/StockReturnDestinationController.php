<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\StockReturnDestinationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockReturnDestinationController extends Controller
{
    public function __construct(
        protected StockReturnDestinationService $destinationService
    ) {
    }

    public function meta(Request $request): JsonResponse
    {
        $request->validate([
            'sourceSectorId' => 'required|exists:sectors,id',
        ]);

        return response()->json([
            'data' => $this->destinationService->buildMeta(
                (int) $request->sourceSectorId
            ),
        ]);
    }
}