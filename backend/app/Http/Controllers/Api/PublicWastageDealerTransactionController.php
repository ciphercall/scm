<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PublicWastageDealerTransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicWastageDealerTransactionController extends Controller
{
    public function __construct(private readonly PublicWastageDealerTransactionService $service)
    {
    }

    /** GET /api/public/wastage-dealer-transactions */
    public function index(Request $request): JsonResponse|Response
    {
        if ($preflight = $this->preflight($request)) {
            return $preflight;
        }

        $request->validate([
            'wastageDealerId' => ['required_without_all:wastageDealerCode,dealerCode', 'nullable', 'integer'],
            'wastageDealerCode' => ['nullable', 'string'],
            'dealerCode' => ['nullable', 'string'],
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
            'startDate' => ['nullable', 'date'],
            'fromDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date'],
            'toDate' => ['nullable', 'date'],
            'updatedSince' => ['nullable', 'date'],
            'salePage' => ['nullable', 'integer', 'min:1'],
            'perPage' => ['nullable', 'integer', 'min:1', 'max:200'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        return $this->cors(response()->json([
            'success' => true,
            'message' => 'Success!',
            ...$this->service->getTransactions($request),
        ]));
    }

    /** GET /api/public/wastage-dealers  (dealers with confirmed sales) */
    public function dealers(Request $request): JsonResponse|Response
    {
        if ($preflight = $this->preflight($request)) {
            return $preflight;
        }

        $request->validate([
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
            'updatedSince' => ['nullable', 'date'],
        ]);

        return $this->cors(response()->json([
            'message' => 'Success!',
            'data' => $this->service->getDealers($request),
        ]));
    }

    private function preflight(Request $request): ?Response
    {
        return $request->getMethod() === 'OPTIONS' ? $this->cors(response(null, 204)) : null;
    }

    private function cors(JsonResponse|Response $response): JsonResponse|Response
    {
        return $response
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}
