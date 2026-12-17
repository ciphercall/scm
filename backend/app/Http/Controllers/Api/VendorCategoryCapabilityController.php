<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVendorCategoryCapabilityRequest;
use App\Http\Requests\UpdateVendorCategoryCapabilityRequest;
use App\Http\Resources\VendorCategoryCapabilityResource;
use App\Models\VendorCategoryCapabilities;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class VendorCategoryCapabilityController extends Controller
{
    public function index(Request $request)
    {
        $vendorId = $request->vendor_id ?? null;
        $categoryId = $request->category_id ?? null;
        $vendorGroup = $request->vendor_group ?? null;
        $capabilityLevel = $request->capability_level ?? null;

        $query = VendorCategoryCapabilities::query();

        // Filter by vendor_id
        if ($vendorId) {
            $query->where('vendor_id', $vendorId);
        }

        // Filter by category_id
        if ($categoryId) {
            $query->where('category_id', $categoryId);
        }

        // Filter by vendor_group
        if ($vendorGroup) {
            $query->where('vendor_group', $vendorGroup);
        }

        // Filter by capability_level
        if ($capabilityLevel) {
            $query->where('capability_level', $capabilityLevel);
        }

        $query->with(['vendor', 'category', 'product']);

        $capabilities = $query->latest()->get();

        if ($capabilities->isEmpty()) {
            return response()->json(['message' => 'No vendor capabilities found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorCategoryCapabilityResource::collection($capabilities)
        ], 200);
    }

    // public function store(StoreVendorCategoryCapabilityRequest $request)
    // {
    //     try {
    //         $capability = new VendorCategoryCapabilities();
    //         $capability->fill($request->validated());
    //         $capability->save();

    //         return response()->json([
    //             'message' => 'Vendor capability created successfully',
    //             'data' => new VendorCategoryCapabilityResource($capability),
    //         ], 201);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'message' => 'An error occurred: ' . $e->getMessage()
    //         ], 500);
    //     }
    // }

    public function store(StoreVendorCategoryCapabilityRequest $request, Vendor $vendor)
{
    try {
       
        $capability = $vendor->categoryCapabilities()->create($request->validated());

        return response()->json([
            'message' => 'Vendor capability created successfully',
            'data' => new VendorCategoryCapabilityResource($capability),
        ], 201);

    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}

    public function show($id)
    {
        $capability = VendorCategoryCapabilities::with(['vendor', 'category', 'product'])->find($id);

        if (!$capability) {
            return response()->json(['message' => 'Vendor capability not found'], 404);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => new VendorCategoryCapabilityResource($capability)
        ], 200);
    }

    public function update(UpdateVendorCategoryCapabilityRequest $request, $id)
    {
        try {
            $capability = VendorCategoryCapabilities::find($id);

            if (!$capability) {
                return response()->json(['message' => 'Vendor capability not found'], 404);
            }

            $capability->fill($request->validated());
            $capability->update();

            return response()->json([
                'message' => 'Vendor capability updated successfully',
                'data' => new VendorCategoryCapabilityResource($capability),
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function destroy($id)
    {
        $capability = VendorCategoryCapabilities::find($id);

        if (!$capability) {
            return response()->json(['message' => 'Vendor capability not found'], 404);
        }

        $capability->delete();

        return response()->json([
            'message' => 'Vendor capability deleted successfully',
        ], 200);
    }

    public function getByVendor($vendorId)
    {
        $capabilities = VendorCategoryCapabilities::where('vendor_id', $vendorId)
            ->with(['category', 'product'])
            ->latest()
            ->get();

        if ($capabilities->isEmpty()) {
            return response()->json(['message' => 'No capabilities found for this vendor', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorCategoryCapabilityResource::collection($capabilities)
        ], 200);
    }

    public function getByCategory($categoryId)
    {
        $capabilities = VendorCategoryCapabilities::where('category_id', $categoryId)
            ->with(['vendor', 'product'])
            ->latest()
            ->get();

        if ($capabilities->isEmpty()) {
            return response()->json(['message' => 'No vendors found for this category', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorCategoryCapabilityResource::collection($capabilities)
        ], 200);
    }

        public function getByProduct($productId)
        {
            $capabilities = VendorCategoryCapabilities::where('product_id', $productId)
                ->with(['vendor', 'product'])
                ->latest()
                ->get();
    
            if ($capabilities->isEmpty()) {
                return response()->json(['message' => 'No vendors found for this product', 'data' => []], 200);
            }
    
            return response()->json([
                'message' => 'Success!',
                'data' => VendorCategoryCapabilityResource::collection($capabilities)
            ], 200);
        }
}