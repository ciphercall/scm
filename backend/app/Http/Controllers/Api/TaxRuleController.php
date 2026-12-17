<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTaxRuleRequest;
use App\Http\Resources\TaxRuleResource;
use App\Models\TaxRule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;
use Illuminate\Http\Request;
// use Illuminate\Support\Facades\DB;
use App\Services\PdfService;

class TaxRuleController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(): AnonymousResourceCollection|JsonResponse
    {
        $rules = TaxRule::query()
            ->with([
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->latest()
            ->get();

        if ($rules->isEmpty()) {
            return response()->json(['message' => 'No tax rule found'], 200);
        }

        return TaxRuleResource::collection($rules);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreTaxRuleRequest $request): JsonResponse
    {
        try {


            // $taxCode = DB::transaction(function () use ($request) {
            //     $nextId = (TaxRule::max('id') ?? 0) + 1;

            //     return $request->taxCode ?: 
            //         strtoupper($request->taxName) . '-' . 
            //         $request->rate . '%-' . 
            //         str_pad($nextId, 4, '0', STR_PAD_LEFT);
            // });
        $taxCode = $request->taxCode ?: 
            strtoupper($request->taxName) . '-' . 
            $request->rate .  
            str_pad(TaxRule::max('id') + 1, 4, '0', STR_PAD_LEFT);

            $rule = TaxRule::query()->create([
                'taxCode' => $taxCode,
                'taxName' => $request->taxName,
                'taxNameBn' => $request->taxNameBn,
                'taxType' => $request->taxType,
                'rate' => $request->rate,
                'isInclusive' => $request->isInclusive ?? false,
                'categoryId' => $request->categoryId,
                'companyId' => $request->companyId,
                'effectiveFrom' => $request->effectiveFrom,
                'effectiveTo' => $request->effectiveTo,
                'description' => $request->description,
                'status' => $request->status ?? 'active',
                'createdBy' => auth()->id() ?? $request->input('createdBy'),
            ]);

            return response()->json([
                'message' => 'Tax rule created successfully',
                'data' => new TaxRuleResource($rule),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(TaxRule $taxRule): TaxRuleResource|JsonResponse
    {
        if (!$taxRule) {
            return response()->json(['message' => 'Tax rule not found'], 404);
        }

        return new TaxRuleResource($taxRule);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(StoreTaxRuleRequest $request, TaxRule $taxRule): JsonResponse
    {
        try {
            $taxRule->update([
                'taxCode' => $request->taxCode,
                'taxName' => $request->taxName,
                'taxNameBn' => $request->taxNameBn,
                'taxType' => $request->taxType,
                'rate' => $request->rate,
                'isInclusive' => $request->isInclusive ?? $taxRule->isInclusive,
                'categoryId' => $request->categoryId,
                'companyId' => $request->companyId,
                'effectiveFrom' => $request->effectiveFrom,
                'effectiveTo' => $request->effectiveTo,
                'description' => $request->description,
                // 'status' => $request->status ?? $taxRule->status,
                'updatedBy' => auth()->id(),
            ]);

            return response()->json([
                'message' => 'Tax rule updated successfully',
                'data' => new TaxRuleResource($taxRule),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(TaxRule $taxRule): JsonResponse
    {
        if (!$taxRule) {
            return response()->json(['message' => 'Tax rule not found'], 404);
        }

        $taxRule->delete();

        return response()->json(['message' => 'Tax rule deleted successfully'], 200);
    }

    public function getByCategory(int $category): AnonymousResourceCollection|JsonResponse
    {
        $rules = TaxRule::query()->where('categoryId', $category)->latest()->get();

        if ($rules->isEmpty()) {
            return response()->json(['message' => 'No tax rule found for this category'], 200);
        }

        return TaxRuleResource::collection($rules);
    }


public function statusUpdate(Request $request, $id)
{
    $tax = TaxRule::find($id);

    if (!$tax) {
        return response()->json(['message' => 'Tax not found'], 404);
    }

    $tax->status = $request->status;
    $tax->save(); 

    return response()->json([
        'success' => true,
        'message' => 'Tax status changed successfully',
        'data' => $tax,
    ], 200);
}



}
