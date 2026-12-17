<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProductType;
use Illuminate\Http\Request;

class ProductTypeController extends Controller
{
    /**
     * Display a listing of the resource.
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function index()
    {
        try {
            $productTypes = ProductType::all();
            return response()->json(['data' => $productTypes], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve product types');
        }
    }

    /**
     * Store a newly created resource in storage.
     *
     * @param  \Illuminate\Http\Request  $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function store(Request $request)
    {
        $validatedData = $request->validate([
            'name' => 'required|string|unique:product_types,name',
            'description' => 'nullable|string',
            'attributes' => 'nullable|json',
        ]);

        try {
            $productType = ProductType::create($validatedData);
            return response()->json(['data' => $productType], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to create product type');
        }
    }

    /**
     * Display the specified resource.
     *
     * @param  int  $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function show($id)
    {
        try {
            $productType = ProductType::find($id);
            if (!$productType) {
                return \App\Support\ApiError::notFound('Product type not found');
            }
            return response()->json(['data' => $productType], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve product type');
        }
    }

    /**
     * Update the specified resource in storage.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  int  $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request, $id)
    {
        $validatedData = $request->validate([
            'name' => 'required|string|unique:product_types,name,' . $id,
            'description' => 'nullable|string',
            'attributes' => 'nullable|json',
        ]);

        try {
            $productType = ProductType::find($id);
            if (!$productType) {
                return \App\Support\ApiError::notFound('Product type not found');
            }
            $productType->update($validatedData);
            return response()->json(['data' => $productType], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to update product type');
        }
    }

    /**
     * Remove the specified resource from storage.
     *
     * @param  int  $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function destroy($id)
    {
        try {
            $productType = ProductType::find($id);
            if (!$productType) {
                return \App\Support\ApiError::notFound('Product type not found');
            }
            $productType->delete();
            return response()->json(['message' => 'Product type deleted successfully'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to delete product type');
        }
    }
}
