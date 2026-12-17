<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\QcReceivingDashboardReportService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class QcReceivingDashboardReportController extends Controller
{
    public function index(Request $request, QcReceivingDashboardReportService $service)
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

            'qcDepartmentId'  => ['nullable'],
            'qcDepartmentIds' => ['nullable'],

            'grnStatus'     => ['nullable'],
            'qcStatus'      => ['nullable'],
            'invoiceStatus' => ['nullable'],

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
            'message' => 'QC & Receiving Dashboard Report loaded successfully',
            'data'    => [
                $data
            ],
        ]);
    }
}
