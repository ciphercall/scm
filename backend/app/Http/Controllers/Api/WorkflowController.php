<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreWorkflowRequest;
use App\Http\Requests\UpdateWorkflowRequest;
use App\Http\Resources\WorkflowResource;
use App\Models\Workflow;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class WorkflowController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(): AnonymousResourceCollection|JsonResponse
    {
        $workflows = Workflow::query()
            ->with(['steps', 'company', 'creator'])
            ->when(request('documentType'), function ($query) {
                $query->where('documentType', request('documentType'));
            })
            ->when(request('companyId'), function ($query) {
                $query->where('companyId', request('companyId'));
            })
            ->when(request()->has('isActive'), function ($query) {
                $query->where('isActive', request('isActive'));
            })
            ->latest()
            ->get();

        if ($workflows->isEmpty()) {
            return response()->json(['message' => 'No workflow found'], 200);
        }

        return WorkflowResource::collection($workflows);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreWorkflowRequest $request): JsonResponse
    {
        try {
            $workflow = Workflow::query()->create([
                'workflowCode' => $request->workflowCode,
                'workflowName' => $request->workflowName,
                'documentType' => $request->documentType,
                'companyId' => $request->companyId,
                'description' => $request->description,
                'isActive' => $request->isActive ?? true,
                'createdBy' => auth()->id() ?? $request->input('createdBy'),
            ]);

            if ($request->filled('steps')) {
                $workflow->steps()->createMany($request->input('steps', []));
            }

            $workflow->load(['steps', 'company', 'creator']);

            return response()->json([
                'message' => 'Workflow created successfully',
                'data' => new WorkflowResource($workflow),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(Workflow $workflow): WorkflowResource|JsonResponse
    {
        if (!$workflow) {
            return response()->json(['message' => 'Workflow not found'], 404);
        }

        $workflow->load(['steps', 'company', 'creator']);

        return new WorkflowResource($workflow);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateWorkflowRequest $request, Workflow $workflow): JsonResponse
    {
        try {
            $workflow->update([
                'workflowCode' => $request->workflowCode,
                'workflowName' => $request->workflowName,
                'documentType' => $request->documentType,
                'companyId' => $request->companyId,
                'description' => $request->description,
                'isActive' => $request->isActive ?? $workflow->isActive,
            ]);

            if ($request->filled('steps')) {
                $workflow->steps()->delete();
                $workflow->steps()->createMany($request->input('steps', []));
            }

            $workflow->load(['steps', 'company', 'creator']);

            return response()->json([
                'message' => 'Workflow updated successfully',
                'data' => new WorkflowResource($workflow),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Workflow $workflow): JsonResponse
    {
        if (!$workflow) {
            return response()->json(['message' => 'Workflow not found'], 404);
        }

        $workflow->delete();

        return response()->json(['message' => 'Workflow deleted successfully'], 200);
    }

    public function getByDocumentType(string $type): WorkflowResource|JsonResponse
    {
        $companyId = request('companyId');
        $workflow = Workflow::getApplicableWorkflow($type, $companyId ? (int) $companyId : null);

        if (!$workflow) {
            return response()->json(['message' => 'Workflow not found'], 404);
        }

        $workflow->load(['steps', 'company', 'creator']);

        return new WorkflowResource($workflow);
    }
}
