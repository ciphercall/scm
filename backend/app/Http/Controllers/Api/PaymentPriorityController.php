<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SupplierInvoice;
use App\Services\PaymentPriorityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class PaymentPriorityController extends Controller
{
    public function __construct(private PaymentPriorityService $paymentPriorityService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'companyId' => 'nullable|exists:companies,id',
            'vendorId' => 'nullable|exists:vendors,id',
        ]);

        $companyId = (int) ($data['companyId'] ?? auth()->user()?->companyId);

        return response()->json([
            'success' => true,
            'data' => $this->paymentPriorityService->buildQueue($companyId, $data['vendorId'] ?? null),
        ]);
    }

    public function setPriority(Request $request, SupplierInvoice $supplierInvoice): JsonResponse
    {
        $data = $request->validate([
            'manualPriority' => 'required|integer|min:1',
            'isPinned' => 'nullable|boolean',
            'reason' => 'nullable|string',
            'effectiveFrom' => 'nullable|date',
            'effectiveTo' => 'nullable|date|after_or_equal:effectiveFrom',
        ]);

        try {
            $priority = $this->paymentPriorityService->setManualPriority($supplierInvoice->load('payableSchedule'), $data, auth()->id());
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Payment priority saved successfully.',
            'data' => $priority->load(['invoice', 'vendor', 'setter']),
        ]);
    }

    public function clearPriority(SupplierInvoice $supplierInvoice): JsonResponse
    {
        $priority = $this->paymentPriorityService->clearManualPriority($supplierInvoice, auth()->id());

        return response()->json([
            'success' => true,
            'message' => 'Manual payment priority cleared successfully.',
            'data' => $priority,
        ]);
    }

    public function vendorQueue(Request $request, int $vendorId): JsonResponse
    {
        $companyId = (int) ($request->input('companyId') ?? auth()->user()?->companyId);

        return response()->json([
            'success' => true,
            'data' => $this->paymentPriorityService->buildQueue($companyId, $vendorId),
        ]);
    }
}