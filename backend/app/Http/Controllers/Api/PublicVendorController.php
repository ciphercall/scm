<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vendor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicVendorController extends Controller
{
    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return response(null, 204)
                ->header('Access-Control-Allow-Origin', '*')
                ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
                ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
        }

        $limit = max(1, min((int) $request->input('limit', 1000), 5000));

        $vendors = Vendor::query()
            ->where('status', 'active')
            ->select([
                'id',
                'company_id',
                'vendor_code',
                'legal_name',
                'display_name',
                'phone',
                'email',
                'vendor_category',
                'vendor_type',
                'status',
                'created_at',
                'updated_at',
            ])
            ->when($request->filled('company_id'), fn ($query) => $query->where('company_id', (int) $request->input('company_id')))
            ->when($request->filled('updated_since'), fn ($query) => $query->where('updated_at', '>=', $request->input('updated_since')))
            ->orderBy('vendor_code')
            ->limit($limit)
            ->get();

        return response()->json([
            'message' => 'Success!',
            'data' => $vendors,
        ])
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}
