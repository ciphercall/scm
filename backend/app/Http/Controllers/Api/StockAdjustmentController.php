<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StockAdjustment;
use Illuminate\Http\Request;

class StockAdjustmentController extends Controller
{
    public function index()
    {
        try {
            $stockAdjustments = StockAdjustment::with(['unit', 'product', 'salesEndpoint'])->get();
            return response()->json(['data' => $stockAdjustments], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve stock adjustments');
        }
    }

    public function show($id)
    {
        try {
            $stockAdjustment = StockAdjustment::with(['unit', 'product', 'salesEndpoint'])->find($id);
            if (!$stockAdjustment) {
                return \App\Support\ApiError::notFound('Stock Adjustment not found');
            }
            return response()->json(['data' => $stockAdjustment], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve stock adjustment');
        }
    }

    public function store(Request $request)
    {
        $validatedData = $request->validate([
            'unit_id' => 'required|exists:units,id',
            'product_id' => 'required|exists:products,id',
            'adjustment_quantity' => 'required|integer',
            'reason' => 'nullable|string',
        ]);

        try {
            $stockAdjustment = StockAdjustment::create($validatedData);
            return response()->json(['data' => $stockAdjustment], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to create stock adjustment');
        }
    }

    public function update(Request $request, $id)
    {
        $validatedData = $request->validate([
            'unit_id' => 'required|exists:units,id',
            'product_id' => 'required|exists:products,id',
            'adjustment_quantity' => 'required|integer',
            'reason' => 'nullable|string',
        ]);

        try {
            $stockAdjustment = StockAdjustment::find($id);
            if (!$stockAdjustment) {
                return \App\Support\ApiError::notFound('Stock Adjustment not found');
            }
            $stockAdjustment->update($validatedData);
            return response()->json(['data' => $stockAdjustment], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to update stock adjustment');
        }
    }

    public function destroy($id)
    {
        try {
            $stockAdjustment = StockAdjustment::find($id);
            if (!$stockAdjustment) {
                return \App\Support\ApiError::notFound('Stock Adjustment not found');
            }
            $stockAdjustment->delete();
            return response()->json(['message' => 'Stock Adjustment deleted successfully'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to delete stock adjustment');
        }
    }

    public function getStockAdjustmentsByInventory($inventory_id)
    {
        try {
            $stockAdjustments = StockAdjustment::with(['unit', 'product', 'salesEndpoint'])
                ->where('inventory_id', $inventory_id)
                ->get();
            return response()->json(['data' => $stockAdjustments], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve stock adjustments by inventory');
        }
    }
}
