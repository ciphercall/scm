<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreWorkflowStepRequest;
use App\Http\Resources\WorkflowStepResource;
use App\Models\Workflow;
use App\Models\WorkflowStep;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class WorkflowStepController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Workflow $workflow): AnonymousResourceCollection|JsonResponse
    {
        $steps = $workflow->steps()->orderBy('stepOrder')->get();

        if ($steps->isEmpty()) {
            return response()->json(['message' => 'No workflow steps found'], 200);
        }

        return WorkflowStepResource::collection($steps);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreWorkflowStepRequest $request, Workflow $workflow): JsonResponse
    {
        try {
            $step = $workflow->steps()->create([
                'stepOrder' => $request->stepOrder,
                'stepName' => $request->stepName,
                'approverType' => $request->approverType,
                'roleId' => $request->roleId,
                'userId' => $request->userId,
                'departmentId' => $request->departmentId,
                'sectorId' => $request->sectorId,
                'sectorId' => $request->sectorId,
                'categoryId' => $request->categoryId,
                'amountThreshold' => $request->amountThreshold,
                'amountCeiling' => $request->amountCeiling,
                'canSkip' => $request->canSkip ?? false,
                'requiresComment' => $request->requiresComment ?? false,
                'timeoutHours' => $request->timeoutHours,
                'escalateToUserId' => $request->escalateToUserId,
                'isActive' => $request->isActive ?? true,
            ]);

            return response()->json([
                'message' => 'Workflow step created successfully',
                'data' => new WorkflowStepResource($step),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function update(StoreWorkflowStepRequest $request, Workflow $workflow, WorkflowStep $step): JsonResponse
    {
        if ((int) $step->workflowId !== (int) $workflow->id) {
            return response()->json(['message' => 'Workflow step not found'], 404);
        }

        try {
            $step->update([
                'stepOrder' => $request->stepOrder,
                'stepName' => $request->stepName,
                'approverType' => $request->approverType,
                'roleId' => $request->roleId,
                'userId' => $request->userId,
                'departmentId' => $request->departmentId,
                'sectorId' => $request->sectorId,
                'sectorId' => $request->sectorId,
                'categoryId' => $request->categoryId,
                'amountThreshold' => $request->amountThreshold,
                'amountCeiling' => $request->amountCeiling,
                'canSkip' => $request->canSkip ?? $step->canSkip,
                'requiresComment' => $request->requiresComment ?? $step->requiresComment,
                'timeoutHours' => $request->timeoutHours,
                'escalateToUserId' => $request->escalateToUserId,
                'isActive' => $request->isActive ?? $step->isActive,
            ]);

            return response()->json([
                'message' => 'Workflow step updated successfully',
                'data' => new WorkflowStepResource($step),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Workflow $workflow, WorkflowStep $step): JsonResponse
    {
        if ((int) $step->workflowId !== (int) $workflow->id) {
            return response()->json(['message' => 'Workflow step not found'], 404);
        }

        $step->delete();

        return response()->json(['message' => 'Workflow step deleted successfully'], 200);
    }

    public function reorder(Workflow $workflow): JsonResponse
    {
        $steps = request('steps', []);

        if (!is_array($steps) || $steps === []) {
            return response()->json(['message' => 'Steps are required for reordering.'], 422);
        }

        foreach ($steps as $stepData) {
            if (!isset($stepData['id'], $stepData['stepOrder'])) {
                continue;
            }

            WorkflowStep::query()
                ->where('workflowId', $workflow->id)
                ->where('id', $stepData['id'])
                ->update(['stepOrder' => $stepData['stepOrder']]);
        }

        return response()->json(['message' => 'Workflow steps reordered successfully'], 200);
    }
}
