<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVendorInfoRequest;
use App\Http\Requests\UpdateVendorInfoRequest;
use App\Http\Resources\VendorInfoResource;
use App\Models\VendorInfo;
use Illuminate\Http\Request;

class VendorInfoController extends Controller
{
    public function index(Request $request)
    {
        $vendorId = $request->vendor_id ?? null;
        $role = $request->role ?? null;
        $status = $request->status ?? null;

        $query = VendorInfo::query();

        // Filter by vendor_id
        if ($vendorId) {
            $query->where('vendor_id', $vendorId);
        }

        // Filter by role
        if ($role) {
            $query->where('role', $role);
        }

        // Filter by status
        if ($status) {
            $query->where('status', $status);
        }

        $query->with(['vendor']);

        $vendor_infos = $query->latest()->get();

        if ($vendor_infos->isEmpty()) {
            return response()->json(['message' => 'No vendor info found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorInfoResource::collection($vendor_infos)
        ], 200);
    }

    // public function store(StoreVendorInfoRequest $request)
    // {
    //     try {
    //         $vendor_info = new VendorInfo();
    //         $vendor_info->fill($request->validated());
    //         $vendor_info->created_by = auth()->id();
    //         $vendor_info->status = 'active';

    //         if ($request->is_default) {
    //             VendorInfo::where('vendor_id', $request->vendor_id)
    //                 ->where('role', $request->role)
    //                 ->update(['is_default' => false]);
    //         }

    //         $vendor_info->save();

    //         return response()->json([
    //             'message' => 'Vendor info created successfully',
    //             'data' => new VendorInfoResource($vendor_info),
    //         ], 201);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'message' => 'An error occurred: ' . $e->getMessage()
    //         ], 500);
    //     }
    // }

    public function store(StoreVendorInfoRequest $request, Vendor $vendor)
{
    try {
        $vendor_info = $vendor->vendorInfo()->create([
            'contact_name' => $request->contact_name,
            'role'         => $request->role,
            'bank_name'    => $request->bank_name,
            'branch_name' => $request->branch_name,
            'account_name' => $request->account_name,
            'account_no' => $request->account_no,
            'routing_no' => $request->routing_no,
            'swift_code' => $request->swift_code,
            'address_line1' => $request->address_line1,
            'city' => $request->city,
            'district' => $request->district,
            'postal_code' => $request->postal_code,
            'country_code' => $request->country_code,
            'created_by'   => auth()->id(),
            'status'       => 'active',
        ]);

        // Logic for default handling
        if ($request->is_default) {
            $vendor->vendorInfo()
                ->where('role', $request->role)
                ->where('id', '!=', $vendor_info->id)
                ->update(['is_default' => false]);
        }

        return response()->json([
            'message' => 'Vendor info created successfully',
            'data' => new VendorInfoResource($vendor_info),
        ], 201);

    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}

    public function show($id)
    {
        $vendor_info = VendorInfo::with(['vendor'])->find($id);

        if (!$vendor_info) {
            return response()->json(['message' => 'Vendor info not found'], 404);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => new VendorInfoResource($vendor_info)
        ], 200);
    }

    public function update(UpdateVendorInfoRequest $request, $id)
    {
        try {
            $vendor_info = VendorInfo::find($id);

            if (!$vendor_info) {
                return response()->json(['message' => 'Vendor info not found'], 404);
            }

            if ($request->is_default) {
                VendorInfo::where('vendor_id', $vendor_info->vendor_id)
                    ->where('role', $request->role ?? $vendor_info->role)
                    ->where('id', '!=', $id)
                    ->update(['is_default' => false]);
            }

            $vendor_info->fill($request->validated());
            $vendor_info->updated_by = auth()->id();
            $vendor_info->update();

            return response()->json([
                'message' => 'Vendor info updated successfully',
                'data' => new VendorInfoResource($vendor_info),
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function destroy($id)
    {
        $vendor_info = VendorInfo::find($id);

        if (!$vendor_info) {
            return response()->json(['message' => 'Vendor info not found'], 404);
        }

        $vendor_info->delete();

        return response()->json([
            'message' => 'Vendor info deleted successfully',
        ], 200);
    }

    public function getByVendor($vendorId)
    {
        $vendor_infos = VendorInfo::where('vendor_id', $vendorId)
            ->where('status', 'active')
            ->latest()
            ->get();

        if ($vendor_infos->isEmpty()) {
            return response()->json(['message' => 'No vendor info found', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorInfoResource::collection($vendor_infos)
        ], 200);
    }

    public function setDefault($id)
    {
        try {
            $vendor_info = VendorInfo::find($id);

            if (!$vendor_info) {
                return response()->json(['message' => 'Vendor info not found'], 404);
            }

            VendorInfo::where('vendor_id', $vendor_info->vendor_id)
                ->where('role', $vendor_info->role)
                ->update(['is_default' => false]);

            // Set  as default
            $vendor_info->is_default = true;
            $vendor_info->update();

            return response()->json([
                'message' => 'Default vendor info set successfully',
                'data' => new VendorInfoResource($vendor_info),
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }
}