<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ConsumeMaterialsRequest;
use App\Http\Requests\RecordOutputRequest;
use App\Http\Requests\RecordScrapRequest;
use App\Http\Requests\ReturnMaterialsRequest;
use App\Models\Bom;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Services\ProductionService;
use App\Services\WorkOrderService;
use Exception;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class WorkOrderController extends Controller
{
    private $workOrderService;

    public function __construct(
        WorkOrderService $workOrderService,
        private ProductionService $productionService
    ) {
        $this->workOrderService = $workOrderService;
    }

    // List all work orders with optional filters
    public function index(Request $request)
    {
        $status = $request->status ?? null;
        $productId = $request->productId ?? null;

        $query = WorkOrder::query()->with([
            // isSecretCode/secretCode included so the frontend's secret-name
            // reveal toggle (workOrder.viewSecretName permission) has the
            // real product name to show for permitted users.
            'product:id,productName,productId,categoryId,subCategoryId,childCategoryId,isSecretCode,secretCode',
            'sector',
            'bom',
            'items.product',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ]);

        if ($status) {
            $query->where('status', $status);
        }

        if ($productId) {
            $query->where('productId', $productId);
        }

        if ($request->companyId) {
            $query->where('companyId', $request->companyId);
        }

        if ($request->sectorId) {
            $query->where('sectorId', $request->sectorId);
        }

        if ($request->search) {
            $search = $request->search;
            $query->where(function ($workOrderQuery) use ($search) {
                $workOrderQuery->where('workOrderNo', 'ilike', "%{$search}%")
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('name', 'ilike', "%{$search}%")
                            ->orWhere('sku', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    });
            });
        }

        // Work Order No — individual, partial, case-insensitive match
        if ($request->filled('workOrderNo')) {
            $query->where('workOrderNo', 'ilike', '%'.trim((string) $request->input('workOrderNo')).'%');
        }

        // Production Type — exact match dropdown filter
        if ($request->filled('productionType')) {
            $query->where('productionType', $request->input('productionType'));
        }

        // Product hierarchy — filters via the related finished-good product
        if ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId')) {
            $query->whereHas('product', function ($productQuery) use ($request) {
                if ($request->filled('categoryId')) {
                    $productQuery->where('categoryId', $request->input('categoryId'));
                }
                if ($request->filled('subCategoryId')) {
                    $productQuery->where('subCategoryId', $request->input('subCategoryId'));
                }
                if ($request->filled('childCategoryId')) {
                    $productQuery->where('childCategoryId', $request->input('childCategoryId'));
                }
            });
        }

        $this->applyDateRangeFilter($request, $query, 'plannedStartDate');

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $workOrders = $query->latest()->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            'data' => $workOrders->items(),
            'meta' => $this->paginationMeta($workOrders),
        ], 200);
    }

    // Create a new work order
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'companyId' => 'required|integer',
            'sectorId' => 'required|integer',
            'destinationSectorId' => 'nullable|integer|exists:sectors,id',
            'bomId' => 'required|integer',
            'productId' => 'required|integer',
            'plannedQty' => 'required|numeric|min:0',
            'uom' => 'nullable|string|max:50',
            'productionType' => 'nullable|string|in:Finished Feed,Engineering,General,Wood Works,Interior',
            'plannedStartDate' => 'required|date',
            'plannedEndDate' => 'required|date',
            'estimatedOverheadCost' => 'nullable|numeric|min:0',
        ]);

        $validator->after(function ($v) use ($request) {
            $destinationSectorId = $request->input('destinationSectorId');
            if ($destinationSectorId !== null && (int) $destinationSectorId !== (int) $request->input('sectorId')) {
                $v->errors()->add('destinationSectorId', 'Destination sector must match production sector.');
            }
        });

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $wo = $this->workOrderService->create($request->all());

            return response()->json(['message' => 'Work order created successfully', 'data' => $wo], 201);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: '.$e->getMessage()], 500);
        }
    }

    // Create WorkOrder from BOM
    public function createFromBom(Request $request, Bom $bom)
    {
        $validator = Validator::make($request->all(), [
            'sectorId' => 'required|integer',
            'destinationSectorId' => 'nullable|integer|exists:sectors,id',
            'plannedQty' => 'required|numeric|min:0',
            'uom' => 'nullable|string|max:50',
            'productionType' => 'nullable|string|in:Finished Feed,Engineering,General,Wood Works,Interior',
            'plannedStartDate' => 'required|date',
            'plannedEndDate' => 'required|date',
            'instructions' => 'nullable|string',
            'remarks' => 'nullable|string',
            'estimatedOverheadCost' => 'nullable|numeric|min:0',
        ]);

        $validator->after(function ($v) use ($request) {
            $destinationSectorId = $request->input('destinationSectorId');
            if ($destinationSectorId !== null && (int) $destinationSectorId !== (int) $request->input('sectorId')) {
                $v->errors()->add('destinationSectorId', 'Destination sector must match production sector.');
            }
        });

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $wo = $this->workOrderService->createFromBom($bom, $request->plannedQty, $request->all());

            return response()->json(['message' => 'Work order created from BOM', 'data' => $wo], 201);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: '.$e->getMessage()], 500);
        }
    }

    // Show single work order
    public function show($id)
    {
        $wo = WorkOrder::with(['product', 'sector', 'items.product', 'localStocks.product'])->find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        $localStock = $this->workOrderService->getLocalStockService()->getLocalStockSummary($wo);
        $data = $wo->toArray();
        $data['localStockAssigned'] = $localStock['localStockAssigned'];
        $data['localStock'] = $localStock;

        return response()->json(['data' => $data], 200);
    }

    // Update work order
    public function update(Request $request, $id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'uom' => 'sometimes|nullable|string|max:50',
            'productionType' => 'sometimes|nullable|string|in:Finished Feed,Engineering,General,Wood Works,Interior',
            'sectorId' => 'sometimes|integer|exists:sectors,id',
            'destinationSectorId' => 'sometimes|nullable|integer|exists:sectors,id',
            'estimatedOverheadCost' => 'sometimes|nullable|numeric|min:0',
        ]);

        $validator->after(function ($v) use ($request, $wo) {
            $destinationSectorId = $request->input('destinationSectorId');
            if ($destinationSectorId !== null) {
                $effectiveSectorId = $request->input('sectorId') ?? $wo->sectorId;
                if ((int) $destinationSectorId !== (int) $effectiveSectorId) {
                    $v->errors()->add('destinationSectorId', 'Destination sector must match production sector.');
                }
            }
        });

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $updated = $this->workOrderService->update($wo, $request->all());

            return response()->json(['message' => 'WorkOrder updated successfully', 'data' => $updated], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    // Delete work order
    public function destroy($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $this->workOrderService->delete($wo);

            return response()->json(['message' => 'WorkOrder deleted successfully'], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    // items
    public function getItems(WorkOrder $workOrder)
    {
        return response()->json([
            'message' => 'WorkOrder items fetched successfully',
            'data' => $workOrder->items()->with('product')->get(),
        ], 200);
    }

    public function updateItem(Request $request, WorkOrder $workOrder, WorkOrderItem $item)
    {
        if ($item->workOrderId !== $workOrder->id) {
            return response()->json(['message' => 'Item does not belong to this WorkOrder'], 400);
        }

        $validated = $request->validate([
            'requiredQty' => 'sometimes|numeric|min:0',
            'allocatedQty' => 'sometimes|numeric|min:0',
            'issuedQty' => 'sometimes|numeric|min:0',
            'consumedQty' => 'sometimes|numeric|min:0',
            'returnedQty' => 'sometimes|numeric|min:0',
            'uom' => 'sometimes|nullable|string|max:20',
            'unitCost' => 'sometimes|numeric|min:0',
            'totalCost' => 'sometimes|numeric|min:0',
            'status' => 'sometimes|nullable|string|max:50',
            'destinationSectorId' => 'sometimes|nullable|integer|in:'.$workOrder->sectorId,
            'extraItemReason' => 'sometimes|nullable|string|max:1000',
        ]);

        try {
            $updatedItem = $this->workOrderService->updateItem($item, $validated);

            return response()->json(['message' => 'WorkOrder item updated successfully', 'data' => $updatedItem], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function addItem(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'productId' => 'required|integer|exists:products,id',
            'requiredQty' => 'required|numeric|min:0',
            'issuedQty' => 'nullable|numeric|min:0',
            'uomId' => 'nullable|integer|exists:units,id',
            'conversionFactor' => 'nullable|numeric|min:0.0001',
            'extraItemReason' => 'required|string|max:1000',
        ]);

        try {
            $item = $this->workOrderService->addItem($workOrder, $validated);

            return response()->json([
                'message' => 'WorkOrder item added successfully',
                'data' => $item->load('product'),
            ], 201);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    // WORKFLOW ACTIONS
    public function submit($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->submit($wo);

            return response()->json(['message' => 'WorkOrder submitted', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function approve($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->approve($wo, auth()->id());

            return response()->json(['message' => 'WorkOrder approved', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function release($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->release($wo, auth()->id());

            return response()->json(['message' => 'WorkOrder released', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function start($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->start($wo);

            return response()->json(['message' => 'WorkOrder started In progress', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function hold(Request $request, $id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'reason' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $wo = $this->workOrderService->hold($wo, $request->reason);

            return response()->json(['message' => 'WorkOrder put on hold', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function resume($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->resume($wo);

            return response()->json(['message' => 'WorkOrder resumed', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function complete($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->complete($wo);

            return response()->json(['message' => 'WorkOrder completed', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function close($id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        try {
            $wo = $this->workOrderService->close($wo);

            return response()->json(['message' => 'WorkOrder closed', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function cancel(Request $request, $id)
    {
        $wo = WorkOrder::find($id);
        if (! $wo) {
            return response()->json(['message' => 'WorkOrder not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'reason' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $wo = $this->workOrderService->cancel($wo, $request->reason);

            return response()->json(['message' => 'WorkOrder cancelled', 'data' => $wo], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function allocateMaterials(WorkOrder $workOrder)
    {
        try {
            $updatedWorkOrder = $this->workOrderService->allocateMaterials($workOrder);

            return response()->json(['message' => 'Materials allocated successfully', 'data' => $updatedWorkOrder], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function releaseMaterials(Request $request, WorkOrder $workOrder)
    {
        try {
            $validated = $request->validate([
                'sectorId' => 'nullable|integer|exists:sectors,id',
            ]);
            $updatedWorkOrder = $this->workOrderService->releaseMaterials(
                $workOrder,
                isset($validated['sectorId']) ? (int) $validated['sectorId'] : null
            );

            return response()->json(['message' => 'Materials released successfully', 'data' => $updatedWorkOrder], 200);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: '.$e->getMessage()], 422);
        }
    }

    public function createMaterialIssue(WorkOrder $workOrder)
    {
        try {
            $issue = $this->workOrderService->createMaterialIssue($workOrder);

            return response()->json(['message' => 'Material issue created successfully', 'data' => $issue], 201);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function consumeMaterials(ConsumeMaterialsRequest $request, WorkOrder $workOrder)
    {
        try {
            $payload = $request->validated();
            $updatedWorkOrder = $this->workOrderService->consumeMaterials($workOrder, $payload['items']);

            return response()->json(['message' => 'Materials consumed successfully', 'data' => $updatedWorkOrder], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function returnMaterials(ReturnMaterialsRequest $request, WorkOrder $workOrder)
    {
        try {
            $payload = $request->validated();
            $updatedWorkOrder = $this->workOrderService->returnMaterials($workOrder, $payload['items']);

            return response()->json(['message' => 'Materials returned successfully', 'data' => $updatedWorkOrder], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function recordOutput(RecordOutputRequest $request, WorkOrder $workOrder)
    {
        try {
            $this->workOrderService->recordOutput($workOrder, $request->validated());

            return response()->json(['message' => 'Output recorded successfully', 'data' => $workOrder->fresh()], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    /**
     * Read-only unit-cost preview for a would-be production output on this
     * work order. Mirrors the posting math (cumulative-share consumption over
     * the oldest FIFO in-movements + labour + overhead share) without writing
     * anything, so the output form can show the per-unit cost before submit.
     */
    public function outputCostPreview(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'productId' => 'nullable|integer|exists:products,id',
            'goodQty' => 'required|numeric|min:0',
            'rejectQty' => 'nullable|numeric|min:0',
            'reworkQty' => 'nullable|numeric|min:0',
            'uom' => 'nullable|string|max:50',
            'uomId' => 'nullable|integer|exists:units,id',
            'labourCost' => 'nullable|numeric|min:0',
        ]);

        try {
            $preview = $this->productionService->previewOutputCost($workOrder, $validated);

            return response()->json([
                'message' => 'Output cost preview',
                'data' => $preview,
            ], 200);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: '.$e->getMessage()], 422);
        }
    }

    public function outputs(WorkOrder $workOrder)
    {
        $outputs = $this->workOrderService->getOutputs($workOrder);

        return response()->json(['message' => 'Outputs fetched successfully', 'data' => $outputs], 200);
    }

    public function recordScrap(RecordScrapRequest $request, WorkOrder $workOrder)
    {
        try {
            $this->workOrderService->recordScrap($workOrder, $request->validated());

            return response()->json(['message' => 'Scrap recorded successfully', 'data' => $workOrder->fresh()], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function pending()
    {
        $workOrders = WorkOrder::where('status', 'pending_approval')->latest()->get();

        return response()->json([
            'message' => 'Pending work orders fetched successfully',
            'data' => $workOrders,
        ], 200);
    }

    public function inProgress()
    {
        $workOrders = WorkOrder::whereIn('status', ['approved', 'released', 'in_progress'])->latest()->get();

        return response()->json([
            'message' => 'In-progress work orders fetched successfully',
            'data' => $workOrders,
        ], 200);
    }

    public function schedule(Request $request)
    {
        $workOrders = WorkOrder::whereIn('status', ['approved', 'released'])
            ->whereBetween('plannedStartDate', [$request->startDate, $request->endDate])
            ->latest()
            ->get();

        return response()->json([
            'message' => 'Scheduled work orders fetched successfully',
            'data' => $workOrders,
        ], 200);
    }

    public function analytics(Request $request)
    {
        $data = $this->workOrderService->getAnalytics($request->all());

        return response()->json([
            'message' => 'Work order analytics fetched successfully',
            'data' => $data,
        ], 200);
    }

    public function varianceReport(WorkOrder $workOrder)
    {
        $report = $this->workOrderService->generateVarianceReport($workOrder);

        return response()->json([
            'message' => 'Variance report generated successfully',
            'data' => $report,
        ], 200);
    }

    public function print(WorkOrder $workOrder)
    {
        $workOrder->load(['product', 'sector', 'items.product']);

        return response()->json([
            'message' => 'Work order printable data fetched successfully',
            'data' => $workOrder,
        ], 200);
    }

    public function updatePriority(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'priority' => 'required|in:low,normal,high,urgent',
            'plannedStartDate' => 'nullable|date',
            'plannedEndDate' => 'nullable|date|after_or_equal:plannedStartDate',
        ]);

        try {
            $updated = $this->workOrderService->updatePriority($workOrder, $validated);

            return response()->json([
                'status' => 'success',
                'message' => 'Work order updated successfully',
                'data' => $updated,
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Failed to update: '.$e->getMessage(),
            ], 403);
        }
    }

    public function localStock(WorkOrder $workOrder)
    {
        $summary = $this->workOrderService->getLocalStockService()->getLocalStockSummary($workOrder);

        return response()->json([
            'message' => 'Work order local stock fetched successfully',
            'data' => $summary,
        ], 200);
    }

    public function localStockLeftovers(Request $request)
    {
        $leftovers = $this->workOrderService->getLocalStockService()->leftovers(
            $request->companyId ? (int) $request->companyId : null,
            $request->sectorId ? (int) $request->sectorId : null
        );

        return response()->json([
            'message' => 'Local stock leftovers fetched successfully',
            'data' => $leftovers,
        ], 200);
    }

    public function topUpLocalStock(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|integer|exists:products,id',
            'items.*.qty' => 'required|numeric|min:0.0001',
            'sectorId' => 'sometimes|nullable|integer|exists:sectors,id',
        ]);

        try {
            $results = $this->workOrderService->getLocalStockService()->topUp(
                $workOrder,
                $validated['items'],
                auth()->id(),
                $validated['sectorId'] ?? null
            );

            $fullyFunded = $results->every(fn ($r) => ((float) ($r['fundedQty'] ?? 0)) >= ((float) ($r['requestedQty'] ?? 0)) - 0.0001);
            $message = $fullyFunded
                ? 'Local stock topped up'
                : 'Local stock topped up partially — some products could not be fully funded from the selected sector';

            return response()->json([
                'message' => $message,
                'data' => [
                    'results' => $results,
                    'localStock' => $this->workOrderService->getLocalStockService()->getLocalStockSummary($workOrder->fresh()),
                ],
            ], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function returnUnusedLocalStock(WorkOrder $workOrder)
    {
        try {
            $results = $this->workOrderService->getLocalStockService()->returnUnused($workOrder, auth()->id());

            return response()->json([
                'message' => 'Unused local stock returned to sector',
                'data' => [
                    'returned' => $results,
                    'localStock' => $this->workOrderService->getLocalStockService()->getLocalStockSummary($workOrder->fresh()),
                ],
            ], 200);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function requestLocalStockMaterials(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'departmentId' => 'required|integer|exists:departments,id',
            'toSectorId' => 'nullable|integer|exists:sectors,id',
            'priority' => 'nullable|string|in:low,medium,high,urgent',
            'requiredDate' => 'nullable|date',
            'reason' => 'nullable|string|max:1000',
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|integer|exists:products,id',
            'items.*.qty' => 'required|numeric|min:0.0001',
            'items.*.departmentId' => 'nullable|integer|exists:departments,id',
        ]);

        try {
            $productRequest = $this->workOrderService->getLocalStockService()->requestMaterials(
                $workOrder,
                $validated,
                auth()->id()
            );

            return response()->json([
                'message' => 'Product request created for work order materials',
                'data' => $productRequest,
            ], 201);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 403);
        }
    }

    public function recordByproduct(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'productId' => 'required|integer|exists:products,id',
            'quantity' => 'required|numeric|min:0.0001',
            'uomId' => 'nullable|integer|exists:units,id',
            'uom' => 'nullable|string|max:10',
            'outputDate' => 'nullable|date',
            'batchNo' => 'nullable|string|max:50',
            'lotNo' => 'nullable|string|max:50',
            'estimatedValue' => 'nullable|numeric|min:0',
            'disposition' => 'nullable|string|in:stock,sale,waste,recycle,other',
            'remarks' => 'nullable|string|max:500',
        ]);

        try {
            $byproduct = app(\App\Services\ProductionService::class)->recordByproduct($workOrder, $validated);

            return response()->json([
                'message' => 'Byproduct recorded successfully',
                'data' => $byproduct,
            ], 201);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function recordWastage(Request $request, WorkOrder $workOrder)
    {
        $validated = $request->validate([
            'productId' => 'required|integer|exists:products,id',
            'quantity' => 'required|numeric|min:0.0001',
            'uomId' => 'nullable|integer|exists:units,id',
            'uom' => 'nullable|string|max:10',
            'wastageDate' => 'nullable|date',
            'reason' => 'nullable|string|max:500',
            'estimatedValue' => 'nullable|numeric|min:0',
            'referenceNo' => 'nullable|string|max:50',
        ]);

        try {
            $wastage = app(\App\Services\ProductionService::class)->recordWastage($workOrder, $validated);

            return response()->json([
                'message' => 'Wastage recorded successfully',
                'data' => $wastage,
            ], 201);
        } catch (Exception $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }
}
