<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ScmFoundationPackService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class ScmFoundationController extends Controller
{
    public function __construct(
        private ScmFoundationPackService $foundationPackService,
    ) {
    }

    public function foundationPack(Request $request): JsonResponse
    {
        $userId = $request->user()?->id ?? 'guest';
        $cacheKey = "scm.foundation-pack.v1:{$userId}";

        $data = Cache::remember($cacheKey, 120, fn () => $this->foundationPackService->buildPack());

        return response()->json([
            'message' => 'Success',
            'data' => $data,
        ]);
    }
}
