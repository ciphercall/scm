<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFreightRuleRequest;
use App\Http\Resources\FreightRuleResource;
use App\Models\FreightRule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Request;


class FreightRuleController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(): AnonymousResourceCollection|JsonResponse
    {
        $rules = FreightRule::query()
            ->with([
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->latest()
            ->get();

        if ($rules->isEmpty()) {
            return response()->json(['message' => 'No freight rule found'], 200);
        }

        return FreightRuleResource::collection($rules);
    }

    /**
     * Store a newly created resource in storage.
     */
    // FreightRuleController.php

    public function store(StoreFreightRuleRequest $request): JsonResponse
    {
        try {
            $ruleCode = $request->ruleCode ?: 
                strtoupper($request->ruleName) . '-' . 
                $request->chargeValue . 
                str_pad(FreightRule::max('id') + 1, 4, '0', STR_PAD_LEFT);

            $rule = FreightRule::query()->create([
                'ruleCode' => $ruleCode, 
                'ruleName' => $request->ruleName,
                'chargeType' => $request->chargeType,
                'chargeValue' => $request->chargeValue,
                'minOrderValue' => $request->minOrderValue,
                'maxWeight' => $request->maxWeight,
                'vendorId' => $request->vendorId,
                'zoneId' => $request->zoneId,
                'companyId' => $request->companyId,
                'description' => $request->description,
                'status' => $request->status ?? 'active',
                'createdBy' => auth()->id() ?? $request->input('createdBy'),
            ]);

            return response()->json([
                'message' => 'Freight rule created successfully',
                'data' => new FreightRuleResource($rule),
            ], 200);
        } catch (\Exception $exception) {
            // This is what returns your 500 error
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }
    /**
     * Display the specified resource.
     */
    public function show(FreightRule $freightRule): FreightRuleResource|JsonResponse
    {
        if (!$freightRule) {
            return response()->json(['message' => 'Freight rule not found'], 404);
        }

        return new FreightRuleResource($freightRule);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(StoreFreightRuleRequest $request, FreightRule $freightRule): JsonResponse
    {
        try {
            $freightRule->update([
                'ruleCode' => $request->ruleCode,
                'ruleName' => $request->ruleName,
                'chargeType' => $request->chargeType,
                'chargeValue' => $request->chargeValue,
                'minOrderValue' => $request->minOrderValue,
                'maxWeight' => $request->maxWeight,
                'vendorId' => $request->vendorId,
                'zoneId' => $request->zoneId,
                'companyId' => $request->companyId,
                'description' => $request->description,
                // 'status' => $request->status ?? $freightRule->status,
                'updatedBy' => auth()->id(),
            ]);

            return response()->json([
                'message' => 'Freight rule updated successfully',
                'data' => new FreightRuleResource($freightRule),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(FreightRule $freightRule): JsonResponse
    {
        if (!$freightRule) {
            return response()->json(['message' => 'Freight rule not found'], 404);
        }

        $freightRule->delete();

        return response()->json(['message' => 'Freight rule deleted successfully'], 200);
    }

//     public function calculateFreight(FreightRule $rule, $orderTotal, $weight)
// {
//     return match($rule->chargeType) {
//         'percentage'   => ($orderTotal * $rule->chargeValue) / 100,
//         'flat'         => $rule->chargeValue,
//         'weight_based' => $weight * $rule->chargeValue,
//         default        => 0,
//     };
// }

public function statusUpdate(Request $request, $id)
{
    $freightRule = FreightRule::find($id);

    if (!$freightRule) {
        return response()->json(['message' => 'Freight Rule not found'], 404);
    }

    $freightRule->status = $request->status;
    $freightRule->save(); 

    return response()->json([
        'success' => true,
        'message' => 'Freight Rule status changed successfully',
        'data' => $freightRule,
    ], 200);
}



}
