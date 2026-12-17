<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreApprovedVendorListRequest;
use App\Http\Resources\ApprovedVendorListResource;
use App\Models\ApprovedVendorList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ApprovedVendorListController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request): AnonymousResourceCollection|JsonResponse
    {
        // Phase B6 perf: paginate the list (was unbounded ->get()).
        $perPage = max(10, min((int) $request->input('per_page', 50), 500));

        $lists = ApprovedVendorList::with(['vendor', 'category', 'product', 'company', 'approver', 'creator'])
            ->latest()
            ->paginate($perPage);

        if ($lists->total() === 0) {
            return response()->json(['message' => 'No approved vendor list found', 'data' => []], 200);
        }

        return response()->json([
            'data' => ApprovedVendorListResource::collection($lists)->resolve(),
            'meta' => [
                'current_page' => $lists->currentPage(),
                'last_page'    => $lists->lastPage(),
                'per_page'     => $lists->perPage(),
                'total'        => $lists->total(),
            ],
        ]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreApprovedVendorListRequest $request): JsonResponse
    {
        try {
            $list = ApprovedVendorList::query()->create([
                'vendorId' => $request->vendorId,
                'categoryId' => $request->categoryId,
                'productId' => $request->productId,
                'companyId' => $request->companyId,
                'approvalDate' => $request->approvalDate,
                'expiryDate' => $request->expiryDate,
                'status' => $request->status ?? 'active',
                'reason' => $request->reason,
                'approvedBy' => $request->approvedBy ?? auth()->id(),
                'createdBy' => $request->createdBy ?? auth()->id(),
            ]);

            return response()->json([
                'message' => 'Approved vendor list created successfully',
                'data' => new ApprovedVendorListResource($list->load(['vendor', 'category', 'product', 'company', 'approver', 'creator'])),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(ApprovedVendorList $approvedVendorList): ApprovedVendorListResource|JsonResponse
    {
        if (!$approvedVendorList) {
            return response()->json(['message' => 'Approved vendor list not found'], 404);
        }

        return new ApprovedVendorListResource($approvedVendorList->load(['vendor', 'category', 'product', 'company', 'approver', 'creator']));
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(StoreApprovedVendorListRequest $request, ApprovedVendorList $approvedVendorList): JsonResponse
    {
        try {
            $approvedVendorList->update([
                'vendorId' => $request->vendorId,
                'categoryId' => $request->categoryId,
                'productId' => $request->productId,
                'companyId' => $request->companyId,
                'approvalDate' => $request->approvalDate,
                'expiryDate' => $request->expiryDate,
                'status' => $request->status ?? $approvedVendorList->status,
                'reason' => $request->reason,
                'approvedBy' => $request->approvedBy ?? $approvedVendorList->approvedBy,
                'createdBy' => $request->createdBy ?? $approvedVendorList->createdBy,
            ]);

            return response()->json([
                'message' => 'Approved vendor list updated successfully',
                'data' => new ApprovedVendorListResource($approvedVendorList->load(['vendor', 'category', 'product', 'company', 'approver', 'creator'])),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(ApprovedVendorList $approvedVendorList): JsonResponse
    {
        if (!$approvedVendorList) {
            return response()->json(['message' => 'Approved vendor list not found'], 404);
        }

        $approvedVendorList->delete();

        return response()->json([
            'message' => 'Approved vendor list deleted successfully',
        ], 200);
    }

    public function approve(ApprovedVendorList $approvedVendorList): JsonResponse
    {
        $approvedVendorList->update([
            'status' => 'active',
            'approvalDate' => now()->toDateString(),
            'approvedBy' => auth()->id() ?? $approvedVendorList->approvedBy,
        ]);

        return response()->json([
            'message' => 'Vendor approved successfully',
            'data' => new ApprovedVendorListResource($approvedVendorList->load(['vendor', 'category', 'product', 'company', 'approver', 'creator'])),
        ], 200);
    }

    public function suspend(ApprovedVendorList $approvedVendorList): JsonResponse
    {
        $approvedVendorList->update([
            'status' => 'suspended',
        ]);

        return response()->json([
            'message' => 'Vendor suspended successfully',
            'data' => new ApprovedVendorListResource($approvedVendorList->load(['vendor', 'category', 'product', 'company', 'approver', 'creator'])),
        ], 200);
    }

    public function getByVendor(int $vendorId): AnonymousResourceCollection|JsonResponse
    {
        $lists = ApprovedVendorList::query()
            ->with(['vendor', 'category', 'product', 'company', 'approver', 'creator'])
            ->byVendor($vendorId)
            ->latest()
            ->get();

        if ($lists->isEmpty()) {
            return response()->json(['message' => 'No approved vendor list found', 'data' => []], 200);
        }

        return ApprovedVendorListResource::collection($lists);
    }

    public function getByCategory(int $categoryId): AnonymousResourceCollection|JsonResponse
    {
        $lists = ApprovedVendorList::query()
            ->with(['vendor', 'category', 'product', 'company', 'approver', 'creator'])
            ->byCategory($categoryId)
            ->latest()
            ->get();

        if ($lists->isEmpty()) {
            return response()->json(['message' => 'No approved vendor list found', 'data' => []], 200);
        }

        return ApprovedVendorListResource::collection($lists);
    }
}
