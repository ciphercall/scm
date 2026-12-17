<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\InventoryRequest;
use App\Models\Inventory;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    // public function index()
    // {
    //     try {
    //         $inventories = Inventory::all();
    //         return response()->json(['data' => $inventories], 200);
    //     } catch (\Exception $e) {
    //         return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve inventories');
    //     }
    // }

    public function index()
    {
        $inventories = Inventory::with(['unit', 'product', 'company',  'createdBy'])
            ->paginate(50);
            
        return response()->json($inventories);
    }

    // public function show($id)
    // {
    //     try {
    //         $inventory = Inventory::find($id);
    //         if (!$inventory) {
    //             return \App\Support\ApiError::notFound('Inventory not found');
    //         }
    //         return response()->json(['data' => $inventory], 200);
    //     } catch (\Exception $e) {
    //         return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve inventory');
    //     }
    // }

    public function show($id)
{
    try {
        $inventory = Inventory::with(['unit', 'product', 'company', 'createdBy'])
            ->find($id);

        if (!$inventory) {
            return \App\Support\ApiError::notFound('Inventory not found');
        }

        return response()->json(['data' => $inventory], 200);
    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve inventory');
    }
}

    public function store(InventoryRequest $request)
    {
        try {
            $data = $request->validated();
            $data['crBy'] = auth()->id();
            $inventory = Inventory::create($request->validated());
            return response()->json(['data' => $inventory], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to create inventory');
        }
    }

    public function update(InventoryRequest $request, $id)
    {
        try {
            $inventory = Inventory::find($id);
            if (!$inventory) {
                return \App\Support\ApiError::notFound('Inventory not found');
            }
            $inventory->update($request->validated());
            return response()->json(['data' => $inventory], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to update inventory');
        }
    }

    public function destroy($id)
    {
        try {
            $inventory = Inventory::find($id);
            if (!$inventory) {
                return \App\Support\ApiError::notFound('Inventory not found');
            }
            $inventory->delete();
            return response()->json(['message' => 'Inventory deleted successfully'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to delete inventory');
        }
    }

    public function getCurrentStock()
    {
        try {
            // Phase B6 perf: cache aggregate for 60 s. Pagination doesn't help an
            // aggregate query, so cache the small result set instead.
            $currentStock = \Illuminate\Support\Facades\Cache::remember(
                'scm.inventory.current_stock.v1',
                60,
                fn () => Inventory::selectRaw('productId, SUM(quantity) as total_quantity')
                    ->groupBy('productId')
                    ->get()
            );
            return response()->json(['data' => $currentStock], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve current stock');
        }
    }

    public function getCategoryWiseStock()
    {
        try {
            // Phase B6 perf: cache aggregate for 60 s.
            $categoryWiseStock = \Illuminate\Support\Facades\Cache::remember(
                'scm.inventory.category_wise_stock.v1',
                60,
                fn () => Inventory::selectRaw('categories.name as category_name, SUM(inventories.quantity) as total_quantity')
                    ->join('products', 'inventories.productId', '=', 'products.id')
                    ->join('categories', 'products.categoryId', '=', 'categories.id')
                    ->groupBy('categories.name')
                    ->get()
            );
            return response()->json(['data' => $categoryWiseStock], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve category-wise stock');
        }
    }

    public function trackSupplyByUnit($unit_id)
    {
        try {
            $supplyTrack = Inventory::where('unitId', $unit_id)->get();
            return response()->json(['data' => $supplyTrack], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to track supply');
        }
    }
}
