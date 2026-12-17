<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProcessApprovalRequest;
use App\Http\Resources\ApprovalHistoryResource;
use App\Http\Resources\WorkflowApprovalResource;
use App\Models\ApprovalHistory;
use App\Models\WorkflowApproval;
use App\Services\WorkflowService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ApprovalController extends Controller
{
    public function pending(): AnonymousResourceCollection|JsonResponse
    {
        $userId = auth()->id();

        if (!$userId) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $approvals = app(WorkflowService::class)->getPendingApprovals($userId)->load([
            'assignedTo',
            'actedBy',
            'delegatedFrom',
        ]);

        if ($approvals->isEmpty()) {
            return response()->json([
                'success' => true,
                'data' => [],
                'meta' => ['total' => 0],
            ], 200);
        }

        return WorkflowApprovalResource::collection($approvals);
    }

    public function approve(ProcessApprovalRequest $request, WorkflowApproval $approval): JsonResponse
    {
        $userId = auth()->id();

        if (!$userId) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $approval->load('workflowStep');

        if ($approval->workflowStep?->requiresComment && !filled($request->comments)) {
            return response()->json(['message' => 'Comments are required for this approval step.'], 422);
        }

        $workflowService = app(WorkflowService::class);

        if (!$workflowService->validateMakerChecker($approval->documentType, $approval->documentId, $userId)) {
            return response()->json(['message' => 'Maker-checker validation failed'], 403);
        }

        $result = $workflowService->processApproval(
            $approval->id,
            'approved',
            $request->comments,
            $userId
        );

        if (!$result) {
            return response()->json(['message' => 'Approval action not permitted'], 403);
        }

        $approval->load(['assignedTo', 'actedBy', 'delegatedFrom']);

        return response()->json([
            'message' => 'Approval processed successfully',
            'data' => new WorkflowApprovalResource($approval),
        ], 200);
    }

    public function reject(ProcessApprovalRequest $request, WorkflowApproval $approval): JsonResponse
    {
        $userId = auth()->id();

        if (!$userId) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $approval->load('workflowStep');

        if ($approval->workflowStep?->requiresComment && !filled($request->comments)) {
            return response()->json(['message' => 'Comments are required for this approval step.'], 422);
        }

        $workflowService = app(WorkflowService::class);

        if (!$workflowService->validateMakerChecker($approval->documentType, $approval->documentId, $userId)) {
            return response()->json(['message' => 'Maker-checker validation failed'], 403);
        }

        $result = $workflowService->processApproval(
            $approval->id,
            'rejected',
            $request->comments,
            $userId
        );

        if (!$result) {
            return response()->json(['message' => 'Approval action not permitted'], 403);
        }

        $approval->load(['assignedTo', 'actedBy', 'delegatedFrom']);

        return response()->json([
            'message' => 'Rejection processed successfully',
            'data' => new WorkflowApprovalResource($approval),
        ], 200);
    }

    public function history(string $documentType, int $documentId): AnonymousResourceCollection|JsonResponse
    {
        $history = ApprovalHistory::query()
            ->where('documentType', $documentType)
            ->where('documentId', $documentId)
            ->with('actionBy')
            ->latest()
            ->get();

        if ($history->isEmpty()) {
            return response()->json(['message' => 'No approval history found'], 200);
        }

        return ApprovalHistoryResource::collection($history);
    }
}
