<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\ProductionDashboardReportService;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ProductionDashboardReportController extends Controller
{
    use SectorFilter;

    public function index(Request $request, ProductionDashboardReportService $service)
    {
        $validator = Validator::make($request->all(), [
            'start_date' => ['nullable', 'date'],
            'end_date'   => ['nullable', 'date', 'after_or_equal:start_date'],

            'sectorId'   => ['nullable'],
            'sectorIds'  => ['nullable'],

            'productId'   => ['nullable'],
            'productIds'  => ['nullable'],

            'bomId'   => ['nullable'],
            'bomIds'  => ['nullable'],

            'workOrderId'  => ['nullable'],
            'workOrderIds' => ['nullable'],

            'companyId'  => ['nullable'],
            'companyIds' => ['nullable'],

            'userId'  => ['nullable'],
            'userIds' => ['nullable'],

            'workOrderStatus' => ['nullable'],
            'outputStatus'    => ['nullable'],
            'qcStatus'        => ['nullable'],
            'productionType'  => ['nullable'],
            'priority'        => ['nullable'],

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

        $payload = $validator->validated();
        $effective = $this->resolveEffectiveSectorIdsFromRequest($request);
        if ($effective !== null) {
            $payload['sectorIds'] = $effective;
        }

        $data = $service->index($payload);

        return response()->json([
            'success' => true,
            'status'  => 'success',
            'message' => 'Production Dashboard Report loaded successfully',
            'data'    => [
                $data
            ],
        ]);
    }
}
