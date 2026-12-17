<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\VendorContractItemService;
use App\Models\VendorContractItems;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class VendorContractItemController extends Controller
{
    protected $itemService;

    public function __construct(VendorContractItemService $itemService)
    {
        $this->itemService = $itemService;
    }

    public function index(Request $request)
    {
        $items = $this->itemService->getAllItems($request->all());
        return response()->json($items);
    }

    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'contract_id' => 'required|exists:vendor_contracts,id',
            'product_id' => 'required|exists:products,id',
            'contract_price' => 'required|numeric|min:0',
            'rebate' => 'nullable|array'
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $item = $this->itemService->createItem($request->all());
        return response()->json(['message' => 'Item added to contract', 'data' => $item], 201);
    }

    public function show($id)
    {
        $item = VendorContractItems::with(['product', 'contract'])->findOrFail($id);
        return response()->json(['data' => $item]);
    }

    public function update(Request $request, $id)
    {
        $item = $this->itemService->updateItem($id, $request->all());
        return response()->json(['message' => 'Contract item updated', 'data' => $item]);
    }

    public function destroy($id)
    {
        $this->itemService->deleteItem($id);
        return response()->json(['message' => 'Item removed from contract']);
    }

    public function getByContract($contractId)
    {
        $items = VendorContractItems::where('contract_id', $contractId)->with('product')->get();
        return response()->json(['data' => $items]);
    }

  
    public function getByProduct($productId)
    {
        $items = VendorContractItems::where('product_id', $productId)->with('contract.vendor')->get();
        return response()->json(['data' => $items]);
    }

    
}