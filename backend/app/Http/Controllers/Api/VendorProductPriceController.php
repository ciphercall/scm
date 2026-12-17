<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVendorProductPriceRequest;
use App\Http\Resources\VendorProductPriceResource;
use App\Models\VendorProductPrice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class VendorProductPriceController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(): AnonymousResourceCollection|JsonResponse
    {
        $prices = VendorProductPrice::with(['vendor', 'product', 'creator'])
            ->latest()
            ->get();

        if ($prices->isEmpty()) {
            return response()->json(['message' => 'No vendor product prices found', 'data' => []], 200);
        }

        return VendorProductPriceResource::collection($prices);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreVendorProductPriceRequest $request): JsonResponse
    {
        try {
            $price = VendorProductPrice::query()->create([
                'vendorId' => $request->vendorId,
                'productId' => $request->productId,
                'unitPrice' => $request->unitPrice,
                'minOrderQty' => $request->minOrderQty ?? 1,
                'currency' => $request->currency ?? 'BDT',
                'effectiveFrom' => $request->effectiveFrom,
                'effectiveTo' => $request->effectiveTo,
                'priceBreaks' => $request->priceBreaks,
                'isContractPrice' => $request->boolean('isContractPrice'),
                'contractNo' => $request->contractNo,
                'isActive' => $request->boolean('isActive', true),
                'createdBy' => $request->createdBy ?? auth()->id(),
            ]);

            return response()->json([
                'message' => 'Vendor product price created successfully',
                'data' => new VendorProductPriceResource($price->load(['vendor', 'product', 'creator'])),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(VendorProductPrice $vendorProductPrice): VendorProductPriceResource|JsonResponse
    {
        if (!$vendorProductPrice) {
            return response()->json(['message' => 'Vendor product price not found'], 404);
        }

        return new VendorProductPriceResource($vendorProductPrice->load(['vendor', 'product', 'creator']));
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(StoreVendorProductPriceRequest $request, VendorProductPrice $vendorProductPrice): JsonResponse
    {
        try {
            $vendorProductPrice->update([
                'vendorId' => $request->vendorId,
                'productId' => $request->productId,
                'unitPrice' => $request->unitPrice,
                'minOrderQty' => $request->minOrderQty ?? $vendorProductPrice->minOrderQty,
                'currency' => $request->currency ?? $vendorProductPrice->currency,
                'effectiveFrom' => $request->effectiveFrom,
                'effectiveTo' => $request->effectiveTo,
                'priceBreaks' => $request->priceBreaks,
                'isContractPrice' => $request->boolean('isContractPrice'),
                'contractNo' => $request->contractNo,
                'isActive' => $request->boolean('isActive', $vendorProductPrice->isActive),
                'createdBy' => $request->createdBy ?? $vendorProductPrice->createdBy,
            ]);

            return response()->json([
                'message' => 'Vendor product price updated successfully',
                'data' => new VendorProductPriceResource($vendorProductPrice->load(['vendor', 'product', 'creator'])),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(VendorProductPrice $vendorProductPrice): JsonResponse
    {
        if (!$vendorProductPrice) {
            return response()->json(['message' => 'Vendor product price not found'], 404);
        }

        $vendorProductPrice->delete();

        return response()->json([
            'message' => 'Vendor product price deleted successfully',
        ], 200);
    }

    public function getByVendor(int $vendorId): AnonymousResourceCollection|JsonResponse
    {
        $prices = VendorProductPrice::query()
            ->with(['vendor', 'product', 'creator'])
            ->where('vendorId', $vendorId)
            ->latest()
            ->get();

        if ($prices->isEmpty()) {
            return response()->json(['message' => 'No vendor product prices found', 'data' => []], 200);
        }

        return VendorProductPriceResource::collection($prices);
    }

    public function getByProduct(int $productId): AnonymousResourceCollection|JsonResponse
    {
        $prices = VendorProductPrice::query()
            ->with(['vendor', 'product', 'creator'])
            ->where('productId', $productId)
            ->latest()
            ->get();

        if ($prices->isEmpty()) {
            return response()->json(['message' => 'No vendor product prices found', 'data' => []], 200);
        }

        return VendorProductPriceResource::collection($prices);
    }

    public function getEffective(): AnonymousResourceCollection|JsonResponse
    {
        $today = now()->toDateString();

        $prices = VendorProductPrice::query()
            ->with(['vendor', 'product', 'creator'])
            ->where('isActive', true)
            ->whereDate('effectiveFrom', '<=', $today)
            ->where(function ($query) use ($today) {
                $query->whereNull('effectiveTo')->orWhereDate('effectiveTo', '>=', $today);
            })
            ->latest()
            ->get();

        if ($prices->isEmpty()) {
            return response()->json(['message' => 'No effective vendor product prices found', 'data' => []], 200);
        }

        return VendorProductPriceResource::collection($prices);
    }
}
