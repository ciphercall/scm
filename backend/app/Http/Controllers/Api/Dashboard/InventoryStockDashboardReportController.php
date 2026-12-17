<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\InventoryStockDashboardReportService;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class InventoryStockDashboardReportController extends Controller
{
    use SectorFilter;

    public function index(Request $request, InventoryStockDashboardReportService $service)
    {
        $validator = Validator::make($request->all(), [
            'start_date' => ['nullable', 'date'],
            'end_date'   => ['nullable', 'date', 'after_or_equal:start_date'],

            'sectorId'   => ['nullable'],
            'sectorIds'  => ['nullable'],

            'productId'   => ['nullable'],
            'productIds'  => ['nullable'],

            'categoryId'  => ['nullable'],
            'categoryIds' => ['nullable'],

            'companyId'  => ['nullable'],
            'companyIds' => ['nullable'],

            'vehicleId'  => ['nullable'],
            'vehicleIds' => ['nullable'],

            'userId'     => ['nullable'],
            'userIds'    => ['nullable'],

            'stockCondition' => ['nullable'],
            'stockPool'      => ['nullable'],

            'transferStatus' => ['nullable'],
            'receiveStatus'  => ['nullable'],
            'issueStatus'    => ['nullable'],
            'returnStatus'   => ['nullable'],
            'alertStatus'    => ['nullable'],
            'alertSeverity'  => ['nullable'],

            'expiryWithinDays' => ['nullable', 'integer', 'min:0'],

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
            'message' => 'Inventory & Stock Dashboard Report loaded successfully',
            'data'    => [
                $data
            ],
        ]);
    }
}

