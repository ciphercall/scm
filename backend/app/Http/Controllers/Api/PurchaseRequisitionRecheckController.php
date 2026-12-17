<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProcessRecheckPlanRequest;
use App\Http\Resources\PurchaseRequisitionResource;
use App\Models\PurchaseRequisition;
use App\Services\PurchaseRequisitionRecheckService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PurchaseRequisitionRecheckController extends Controller
{
    public function __construct(private PurchaseRequisitionRecheckService $service)
    {
    }

    public function snapshot(Request $request)
    {
        $validated = $request->validate(['includeInactive' => 'nullable|boolean']);

        return response()->json([
            'data' => $this->service->getSnapshot(
                filter_var($validated['includeInactive'] ?? false, FILTER_VALIDATE_BOOLEAN)
            ),
        ]);
    }

    public function process(ProcessRecheckPlanRequest $request)
    {
        try {
            $result = $this->service->process($request->validated(), auth()->id());

            $requisitions = collect($result['requisitions'])->map(fn (PurchaseRequisition $pr) => $pr->load([
                'company', 'sector', 'creator', 'items.product', 'approvals.assignedTo', 'approvals.actedBy',
            ]));
            PurchaseRequisition::enrichProductRequestReferencesFor($requisitions);

            return response()->json([
                'message' => 'Recheck requisition(s) created successfully',
                'data'    => [
                    'requisitions' => PurchaseRequisitionResource::collection($requisitions)->resolve($request),
                    'summary'      => $result['summary'],
                ],
            ], 201);
        } catch (ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be processed.', 400);
        }
    }
}
