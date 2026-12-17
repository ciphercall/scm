<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\QcFailedItemResource;
use App\Models\QcFailedItem;
use App\Services\QcFailedItemService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QcFailedItemController extends Controller
{
    public function __construct(
        protected QcFailedItemService $service,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $paginator = $this->service->paginate($request);

        return response()->json([
            'message' => 'Success',
            'data' => QcFailedItemResource::collection($paginator->items()),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function summary(Request $request): JsonResponse
{
    $filters = array_filter($request->only([
        'companyId',
        'sectorId',
        'vendorId',
        'productId',
        'poId',
        'startDate',
        'endDate',
    ]), function ($value, $key) {
        if (in_array($key, ['companyId', 'sectorId', 'vendorId', 'productId', 'poId'])) {
            return is_numeric($value);
        }
        return ! empty($value);
    }, ARRAY_FILTER_USE_BOTH);

    return response()->json([
        'message' => 'Success',
        'data' => $this->service->summary($filters),
    ]);
}

    public function show(QcFailedItem $qcFailedItem): JsonResponse
    {
        $qcFailedItem->load([
            'inspection',
            'purchaseOrder',
            'product',
            'vendor',
            'sector',
            'company',
            'vendorReturn',
            'chunkLog',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ]);

        return response()->json([
            'message' => 'Success',
            'data' => new QcFailedItemResource($qcFailedItem),
        ]);
    }

    public function returnToVendor(Request $request, QcFailedItem $qcFailedItem): JsonResponse
    {
        $validated = $request->validate([
            'returnDestination' => 'nullable|in:source_sector,main_inventory',
            'replacementReceiveDestination' => 'nullable|in:source_sector,main_inventory',
            'mainSectorId' => 'nullable|exists:sectors,id',
            'replacementMainSectorId' => 'nullable|exists:sectors,id',
            'expectedResolution' => 'nullable|in:credit_note,replacement,refund,repair',
            'description' => 'nullable|string',
            'remarks' => 'nullable|string',
        ]);

        if (empty($validated['replacementReceiveDestination']) && ! empty($validated['returnDestination'])) {
            $validated['replacementReceiveDestination'] = $validated['returnDestination'];
        }

        if (empty($validated['replacementMainSectorId']) && ! empty($validated['mainSectorId'])) {
            $validated['replacementMainSectorId'] = $validated['mainSectorId'];
        }

        $vendorReturn = $this->service->returnToVendor($qcFailedItem, $validated);

        return response()->json([
            'message' => 'Vendor return draft created from QC failed item',
            'data' => [
                'qcFailedItem' => new QcFailedItemResource($qcFailedItem->fresh([
                    'inspection',
                    'purchaseOrder',
                    'product',
                    'vendor',
                    'sector',
                    'vendorReturn',
                    'chunkLog',
                    'creator:id,name,username',
                    'updater:id,name,username',
                    'submitter:id,name,username',
                    'approver:id,name,username',
                ])),
                'vendorReturn' => $vendorReturn,
            ],
        ], 201);
    }
}
