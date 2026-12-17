<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVendorContractRequest;
use App\Http\Requests\UpdateVendorContractRequest;
use App\Http\Resources\VendorContractResource;
use App\Models\VendorContracts;
use App\Services\VendorContractService;
use Illuminate\Http\Request;

class VendorContractController extends Controller
{
    protected $vendorContractService;

    public function __construct(VendorContractService $vendorContractService)
    {
        $this->vendorContractService = $vendorContractService;
    }

    public function index(Request $request)
    {
        $companyId = $request->company_id ?? null;
        $vendorId = $request->vendor_id ?? null;
        $status = $request->status ?? null;
        $contractNo = $request->contract_no ?? null;

        $query = VendorContracts::query();

        // Filter by company_id
        if ($companyId) {
            $query->where('company_id', $companyId);
        }

        // Filter by vendor_id
        if ($vendorId) {
            $query->where('vendor_id', $vendorId);
        }

        // Filter by status
        if ($status) {
            $query->where('status', $status);
        }

        // Filter by contract_no
        if ($contractNo) {
            $query->where('contract_no', 'LIKE', '%' . $contractNo . '%');
        }

        $query->with(['vendor', 'company', 'contractItems']);

        $contracts = $query->latest()->get();

        if ($contracts->isEmpty()) {
            return response()->json(['message' => 'No contracts found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorContractResource::collection($contracts)
        ], 200);
    }

    // public function store(StoreVendorContractRequest $request)
    // {
    //     try {
    //         $contract = $this->vendorContractService->createContract($request->validated());

    //         return response()->json([
    //             'message' => 'Vendor contract created successfully',
    //             'data' => new VendorContractResource($contract),
    //         ], 201);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'message' => 'An error occurred: ' . $e->getMessage()
    //         ], 500);
    //     }
    // }

    public function store(StoreVendorContractRequest $request, Vendor $vendor)
{
    try {

        $data = $request->validated();
        $data['vendor_id'] = $vendor->id;
        $data['company_id'] = $vendor->company_id; 

        $contract = $this->vendorContractService->createContract($data);

        return response()->json([
            'message' => 'Vendor contract created successfully',
            'data' => new VendorContractResource($contract),
        ], 201);
    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}

    public function show($id)
    {
        $contract = VendorContracts::with(['vendor', 'company', 'contractItems.product'])->find($id);

        if (!$contract) {
            return response()->json(['message' => 'Contract not found'], 404);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => new VendorContractResource($contract)
        ], 200);
    }

    public function update(UpdateVendorContractRequest $request, $id)
    {
        try {
            $contract = VendorContracts::find($id);

            if (!$contract) {
                return response()->json(['message' => 'Contract not found'], 404);
            }

            // ✅ Update contract header
            $contract->update($request->validated());

            // ✅ Handle items
            if ($request->has('items')) {
                $items = $request->items;

                $existingIds = [];

              // Inside your Controller Update Method
                foreach ($items as $item) {
                    // 1. If ID exists, update that specific row
                    // 2. If ID is missing, try to find by contract/product to prevent duplicate rows
                    $updatedItem = \App\Models\VendorContractItems::updateOrCreate(
                        [
                            'id' => $item['id'] ?? null, 
                        ],
                        [
                            'contract_id'    => $contract->id,
                            'product_id'     => $item['product_id'],
                            'contract_price' => $item['contract_price'],
                            'rebate'         => is_string($item['rebate']) ? json_decode($item['rebate'], true) : $item['rebate'],
                        ]
                    );

                    $existingIds[] = $updatedItem->id;
                }

                // ✅ Delete removed items
                \App\Models\VendorContractItem::where('contract_id', $contract->id)
                    ->whereNotIn('id', $existingIds)
                    ->delete();
            }

            return response()->json([
                'message' => 'Vendor contract updated successfully',
                'data' => new VendorContractResource($contract->load('items.product')),
            ], 200);

        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function destroy($id)
    {
        $contract = VendorContracts::find($id);

        if (!$contract) {
            return response()->json(['message' => 'Contract not found'], 404);
        }

        $contract->delete();

        return response()->json([
            'message' => 'Vendor contract deleted successfully',
        ], 200);
    }

    public function getByVendor($vendorId)
    {
        $contracts = VendorContracts::where('vendor_id', $vendorId)
            ->with(['company', 'contractItems'])
            ->latest()
            ->get();

        if ($contracts->isEmpty()) {
            return response()->json(['message' => 'No contracts found for this vendor', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorContractResource::collection($contracts)
        ], 200);
    }

    public function getActive()
    {
        $contracts = $this->vendorContractService->getActiveContracts();

        if ($contracts->isEmpty()) {
            return response()->json(['message' => 'No active contracts found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorContractResource::collection($contracts)
        ], 200);
    }

    public function getExpiring($days)
    {
        $contracts = $this->vendorContractService->getExpiringContracts($days);

        if ($contracts->isEmpty()) {
            return response()->json(['message' => 'No expiring contracts found', 'data' => []], 200);
        }

        return response()->json([
            'message' => "Success! Found contracts expiring within {$days} days",
            'data' => VendorContractResource::collection($contracts)
        ], 200);
    }

    public function renew(Request $request, $id)
    {
        try {
            $request->validate([
                'start_date' => 'required|date',
                'end_date' => 'required|date|after:start_date',
            ]);

            $newContract = $this->vendorContractService->renewContract($id, $request->all());

            if (!$newContract) {
                return response()->json(['message' => 'Contract not found or renewal failed'], 404);
            }

            return response()->json([
                'message' => 'Contract renewed successfully',
                'data' => new VendorContractResource($newContract),
            ], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function autoGenerateContractNo()
    {
        try {
            $latestId = VendorContracts::max('id');
            $nextId = $latestId ? $latestId + 1 : 1;
            $newContractNo = 'VC-' . date('y') . date('m') . str_pad($nextId, 4, '0', STR_PAD_LEFT);

            return response()->json(['contract_no' => $newContractNo], 200);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'Failed to generate contract number: ' . $e->getMessage()
            ], 500);
        }
    }
}