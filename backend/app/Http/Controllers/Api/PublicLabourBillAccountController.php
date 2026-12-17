<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PublicLabourBillAccountService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Throwable;

class PublicLabourBillAccountController extends Controller
{
    public function __construct(
        private readonly PublicLabourBillAccountService $labourBillAccountService
    ) {
    }

    public function store(Request $request): JsonResponse
    {
        // Accept both flat (labourId/depotId/unitId) and nested
        // (labInfo.id / depot.id / unit.id) request shapes.
        $request->merge([
            'labourId' => $request->input('labourId', $request->input('labInfo.id')),
            'labourName' => $request->input('labourName', $request->input('labInfo.name')),
            'depotId' => $request->input('depotId', $request->input('depot.id')),
            'depotName' => $request->input('depotName', $request->input('depot.name')),
            'unitId' => $request->input('unitId', $request->input('unit.id')),
            'unitName' => $request->input('unitName', $request->input('unit.name')),
        ]);

        $validated = $request->validate([
            'transactionType' => ['required', 'string', 'max:50'],
            'transactionId' => ['required', 'string', 'max:100'],

            'labourId' => ['required', 'integer', 'min:1'],
            'labourName' => ['nullable', 'string', 'max:255'],

            'depotId' => ['required', 'integer', 'min:1'],
            'depotName' => ['nullable', 'string', 'max:255'],

            'unitId' => ['nullable', 'integer', 'min:1'],
            'unitName' => ['nullable', 'string', 'max:100'],

            'workType' => ['required', 'string', 'max:100'],
            'tDate' => ['nullable', 'date'],
            'qty' => ['required', 'numeric', 'gt:0'],

            // Optional: if omitted, the service calculates qty x labourCost.
            'bAmount' => ['nullable', 'numeric', 'min:0'],

            'crBy' => ['nullable', 'integer'],
            'appBy' => ['nullable', 'integer'],

            'note' => ['nullable', 'string', 'max:3000'],

            // Retry/backfill callers pass SCM-side IDs and let the
            // service translate them via the labour_accounts maps.
            'mapFromScmIds' => ['nullable', 'boolean'],
        ]);

        try {
            $result = $this->labourBillAccountService->post($validated);

            return response()->json([
                'success' => true,
                'message' => $result['message'],
                'data' => $result,
            ], ($result['posted'] ?? false) ? 201 : 200);

        } catch (ValidationException|ModelNotFoundException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            report($exception);

            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
                'data' => null,
            ], 500);
        }
    }
}