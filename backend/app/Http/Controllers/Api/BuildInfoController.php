<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\BuildInfoService;
use Illuminate\Http\JsonResponse;

class BuildInfoController extends Controller
{
    public function __construct(
        private readonly BuildInfoService $buildInfoService
    ) {
    }

    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->buildInfoService->current(),
        ]);
    }
}
