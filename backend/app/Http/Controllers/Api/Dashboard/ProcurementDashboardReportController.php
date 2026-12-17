<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\ProcurementDashboardReportService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ProcurementDashboardReportController extends Controller
{
    public function index(Request $request, ProcurementDashboardReportService $service)
    {
        $validator = Validator::make($request->all(), [
            'start_date'  => ['nullable', 'date'],
            'end_date'    => ['nullable', 'date', 'after_or_equal:start_date'],

            'startDate'   => ['nullable', 'date'],
            'endDate'     => ['nullable', 'date'],

            'companyId'   => ['nullable'],
            'companyIds'  => ['nullable'],

            'sectorId'    => ['nullable'],
            'sectorIds'   => ['nullable'],

            'vendorId'    => ['nullable'],
            'vendorIds'   => ['nullable'],

            'productId'   => ['nullable'],
            'productIds'  => ['nullable'],

            'categoryId'  => ['nullable'],
            'categoryIds' => ['nullable'],

            'prStatus'          => ['nullable'],
            'requisitionStatus' => ['nullable'],
            'rfqStatus'         => ['nullable'],
            'quotationStatus'   => ['nullable'],
            'poStatus'          => ['nullable'],

            'groupBy'        => ['nullable', 'string'],
            'withBreakdowns' => ['nullable'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'status'  => 'error',
                'message' => 'Validation failed',
                'errors'  => $validator->errors(),
            ], 422);
        }

        $data = $service->index($validator->validated());

        return response()->json([
            'success' => true,
            'status'  => 'success',
            'message' => 'Procurement Dashboard Report loaded successfully',
            'data'    => [
                $data
            ],
        ]);
    }
}
