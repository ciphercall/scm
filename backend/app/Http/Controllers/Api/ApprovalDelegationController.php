<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreApprovalDelegationRequest;
use App\Http\Resources\ApprovalDelegationResource;
use App\Models\ApprovalDelegation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ApprovalDelegationController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(): AnonymousResourceCollection|JsonResponse
    {
        $delegations = ApprovalDelegation::query()
            ->with(['fromUser', 'toUser', 'creator'])
            ->latest()
            ->get();

        if ($delegations->isEmpty()) {
            return response()->json(['message' => 'No approval delegations found'], 200);
        }

        return ApprovalDelegationResource::collection($delegations);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreApprovalDelegationRequest $request): JsonResponse
    {
        try {
            $delegation = ApprovalDelegation::query()->create([
                'fromUserId' => $request->fromUserId,
                'toUserId' => $request->toUserId,
                'startDate' => $request->startDate,
                'endDate' => $request->endDate,
                'reason' => $request->reason,
                'documentTypes' => $request->documentTypes,
                'isActive' => $request->isActive ?? true,
                'createdBy' => auth()->id() ?? $request->input('createdBy'),
            ]);

            $delegation->load(['fromUser', 'toUser', 'creator']);

            return response()->json([
                'message' => 'Approval delegation created successfully',
                'data' => new ApprovalDelegationResource($delegation),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(ApprovalDelegation $approvalDelegation): ApprovalDelegationResource|JsonResponse
    {
        if (!$approvalDelegation) {
            return response()->json(['message' => 'Approval delegation not found'], 404);
        }

        $approvalDelegation->load(['fromUser', 'toUser', 'creator']);

        return new ApprovalDelegationResource($approvalDelegation);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(StoreApprovalDelegationRequest $request, ApprovalDelegation $approvalDelegation): JsonResponse
    {
        try {
            $approvalDelegation->update([
                'fromUserId' => $request->fromUserId,
                'toUserId' => $request->toUserId,
                'startDate' => $request->startDate,
                'endDate' => $request->endDate,
                'reason' => $request->reason,
                'documentTypes' => $request->documentTypes,
                'isActive' => $request->isActive ?? $approvalDelegation->isActive,
            ]);

            $approvalDelegation->load(['fromUser', 'toUser', 'creator']);

            return response()->json([
                'message' => 'Approval delegation updated successfully',
                'data' => new ApprovalDelegationResource($approvalDelegation),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(ApprovalDelegation $approvalDelegation): JsonResponse
    {
        if (!$approvalDelegation) {
            return response()->json(['message' => 'Approval delegation not found'], 404);
        }

        $approvalDelegation->delete();

        return response()->json(['message' => 'Approval delegation deleted successfully'], 200);
    }

    public function getActive(): AnonymousResourceCollection|JsonResponse
    {
        $delegations = ApprovalDelegation::query()
            ->active()
            ->with(['fromUser', 'toUser', 'creator'])
            ->get();

        if ($delegations->isEmpty()) {
            return response()->json(['message' => 'No active delegations found'], 200);
        }

        return ApprovalDelegationResource::collection($delegations);
    }
}
