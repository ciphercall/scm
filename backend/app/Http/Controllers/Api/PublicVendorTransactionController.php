<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PublicVendorTransactionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicVendorTransactionController extends Controller
{
    public function __construct(private readonly PublicVendorTransactionService $transactionService)
    {
    }

    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return response(null, 204)
                ->header('Access-Control-Allow-Origin', '*')
                ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
                ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
        }

        $validated = $request->validate([
            'vendor_code' => ['required_without:vendorId', 'nullable', 'string'],
            'vendorId' => ['required_without:vendor_code', 'nullable', 'integer', 'exists:vendors,id'],
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
            'vendorType' => ['nullable', 'string'],
            'vendorCategory' => ['nullable', 'string'],
            'startDate' => ['nullable', 'date'],
            'fromDate' => ['nullable', 'date'],
            'endDate' => ['nullable', 'date'],
            'toDate' => ['nullable', 'date'],
            'poPage' => ['nullable', 'integer', 'min:1'],
            'grnPage' => ['nullable', 'integer', 'min:1'],
            'invoicePage' => ['nullable', 'integer', 'min:1'],
            'perPage' => ['nullable', 'integer', 'min:1', 'max:200'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        $payload = $this->transactionService->getTransactions($request);

        return response()->json([
            'success' => true,
            'message' => 'Success!',
            ...$payload,
        ])
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}
