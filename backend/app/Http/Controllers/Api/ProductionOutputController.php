<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\RecordOutputRequest;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\ProductionOutput;
use App\Models\WorkOrder;
use App\Services\ProductionService;
use App\Services\WorkOrderService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Exception;

class ProductionOutputController extends Controller
{
    public function __construct(
    private ProductionService $productionService,
    private WorkOrderService $workOrderService
) {
}

    /**
     * List production outputs with optional filters
     */
    public function index(Request $request)
    {
        $query = ProductionOutput::with([
            'workOrder.items.product',
            'workOrder.items.unit',
            // 'product' is loaded with no column restriction, so
            // isSecretCode/secretCode already come through on every row.
            // The frontend's secret-name reveal toggle
            // (productionOutput.viewSecretName permission) uses those to
            // show the real product name for permitted users — don't add a
            // column allow-list here without keeping those two fields in it.
            'product',
            'sector',
            'destinationSector',
            'unit',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
            'producedBy:id,name,username',
            'verifiedBy:id,name,username',
        ]);

        $this->applyIndexFilters($query, $request);

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $outputs = $query->latest()->paginate($limit);
        $this->attachExtraItemAdders($outputs->items());

        return response()->json([
            'message' => 'Success!',
            'data' => $outputs->items(),
            'meta' => $this->paginationMeta($outputs),
        ], 200);
    }

    /**
     * Adds `extraItemAddedByUser` ({id, name, username}) to each extra item on the
     * loaded work orders, so the UI can show who added it after the WO was created.
     */
    private function attachExtraItemAdders(iterable $outputs): void
    {
        $items = collect($outputs)
            ->flatMap(fn ($output) => $output->workOrder?->items ?? [])
            ->filter(fn ($item) => $item->isExtraItem && $item->extraItemAddedBy);

        if ($items->isEmpty()) {
            return;
        }

        $users = \App\Models\User::query()
            ->whereIn('id', $items->pluck('extraItemAddedBy')->unique()->all())
            ->get(['id', 'name', 'username'])
            ->keyBy('id');

        $items->each(function ($item) use ($users) {
            $item->setAttribute('extraItemAddedByUser', $users->get($item->extraItemAddedBy));
        });
    }

    /**
     * Shared list filters (used by index() and averageCost()).
     */
    private function applyIndexFilters($query, Request $request)
    {
        $workOrderId = $request->workOrderId ?? null;
        $status = $request->status ?? null;

        if ($workOrderId) {
            $query->where('workOrderId', $workOrderId);
        }

        if ($status) {
            $query->where('status', $status);
        }

        if ($request->filled('sectorId')) {
            $query->where('sectorId', $request->integer('sectorId'));
        }

        if ($request->filled('destinationSectorId')) {
            $query->where('destinationSectorId', $request->integer('destinationSectorId'));
        }

        if ($request->filled('productId')) {
            $query->where('productId', $request->integer('productId'));
        }

        if ($request->filled('labourId')) {
            $query->where('labourId', $request->integer('labourId'));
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

        if ($request->search) {
            $search = $request->search;
            $query->where(function ($outputQuery) use ($search) {
                $outputQuery->where('outputNo', 'ilike', "%{$search}%")
                    ->orWhereHas('workOrder', function ($workOrderQuery) use ($search) {
                        $workOrderQuery->where('workOrderNo', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('name', 'ilike', "%{$search}%")
                            ->orWhere('sku', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    });
            });
        }

        $this->applyDateRangeFilter($request, $query, 'outputDate');

        return $query;
    }

    /**
     * Weighted average unit cost per product for the filtered range.
     * avg = SUM(totalCost) / SUM(quantity) where quantity is the actual qty (good + reject + rework), posted outputs only, across all pages.
     */
    public function averageCost(Request $request)
    {
        $query = ProductionOutput::query();
        $this->applyIndexFilters($query, $request);

        $rows = $query->where('status', 'posted')
            ->selectRaw('"productId", COUNT(*) as outputs_count, SUM("quantity") as total_qty, SUM("totalCost") as total_cost')
            ->groupBy('productId')
            ->get();

        // Resolve the Product model through the relation so we don't hard-code its namespace.
        // Unrestricted columns keep isSecretCode/secretCode available for the reveal toggle.
        $products = (new ProductionOutput)->product()->getRelated()->newQuery()
            ->whereIn('id', $rows->pluck('productId')->all())
            ->get()
            ->keyBy('id');

        $items = $rows->map(function ($row) use ($products) {
            $count = (int) $row->outputs_count;
            $qty = (float) $row->total_qty;
            $cost = (float) $row->total_cost;
            $product = $products->get($row->productId);

            return [
                'productId' => (int) $row->productId,
                'product' => $product ? $product->only(['id', 'productName', 'isSecretCode', 'secretCode']) : null,
                'outputsCount' => $count,
                'totalQty' => round($qty, 4),
                'totalCost' => round($cost, 2),
                'avgUnitCost' => $qty > 0 ? round($cost / $qty, 4) : 0,
            ];
        })->sortBy(fn ($item) => $item['product']['productName'] ?? '')->values();

        return response()->json([
            'message' => 'Success!',
            'data' => ['items' => $items],
        ], 200);
    }

    /**
     * Show single production output
     */
    public function show(ProductionOutput $productionOutput)
    {
        // 'product' unrestricted → isSecretCode/secretCode included for the
        // secret-name reveal toggle (see index() above).
        $productionOutput->load(['workOrder.items.product', 'workOrder.items.unit', 'product', 'sector', 'destinationSector', 'unit']);
        $this->attachExtraItemAdders([$productionOutput]);

        return response()->json([
            'message' => 'Success!',
            'data' => $productionOutput
        ], 200);
    }

    public function nextBatchNo(Request $request)
    {
        $outputDate = $request->input('outputDate', now()->toDateString());

        return response()->json([
            'message' => 'Success!',
            'data' => [
                'batchNo' => $this->productionService->generateBatchNo($outputDate),
                'outputDate' => $outputDate,
            ],
        ], 200);
    }

    public function store(RecordOutputRequest $request)
    {
        try {
            $wo = WorkOrder::findOrFail($request->validated('workOrderId'));
            $outputData = $request->validated();
            unset($outputData['workOrderId']);
            $output = $this->productionService->recordOutput($wo, $outputData);

            return response()->json([
                'message' => 'Production output draft created successfully',
                'data' => $output->load(['workOrder.items.product', 'workOrder.items.unit', 'product', 'sector', 'destinationSector', 'unit']),
            ], 201);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    /**
     * Update a draft production output.
     */
    public function update(
        RecordOutputRequest $request,
        ProductionOutput $productionOutput
    ) {
        try {
            $wo = WorkOrder::findOrFail(
                $request->validated('workOrderId')
            );

            $outputData = $request->validated();
            unset($outputData['workOrderId']);

            $output = $this->productionService->updateDraft(
                $productionOutput,
                $wo,
                $outputData
            );

            return response()->json([
                'message' => 'Production output draft updated successfully',
                'data' => $output->load([
                    'workOrder.items.product',
                    'workOrder.items.unit',
                    'product',
                    'sector',
                    'destinationSector',
                    'unit',
                ]),
            ], 200);
        } catch (Exception $e) {
            return response()->json([
                'message' => 'Error: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Draft -> Posted.
     *
     * This is intentionally a separate endpoint. Stock/material/work-order
     * posting happens only inside ProductionService::postOutput().
     */

    public function postPreview(ProductionOutput $productionOutput)
{
    $wo = WorkOrder::findOrFail($productionOutput->workOrderId);

    $producedBefore = (float) $wo->completedQty + (float) $wo->rejectedQty + (float) $wo->reworkedQty;
    $thisOutput = (float) $productionOutput->goodQty
        + (float) $productionOutput->rejectQty
        + (float) $productionOutput->reworkQty;

    $short = max(0.0, (float) $wo->plannedQty - ($producedBefore + $thisOutput));

    return response()->json([
        'message' => 'Success!',
        'data' => [
            'workOrderNo' => $wo->workOrderNo,
            'plannedQty'  => (float) $wo->plannedQty,
            'producedQty' => round($producedBefore + $thisOutput, 4),
            'shortQty'    => round($short, 4),
            'uom'         => $wo->uom,
        ],
    ], 200);
}

    public function post(
        Request $request,
        ProductionOutput $productionOutput
    ) {
        try {
        $output = DB::transaction(function () use ($request, $productionOutput) {
            $output = $this->productionService->postOutput($productionOutput);
            $wo = WorkOrder::findOrFail($output->workOrderId);

            if ($request->boolean('completeWorkOrder')) {
                $this->workOrderService->complete($wo, null, true);   // allow short
            } else {
                $this->workOrderService->completeIfFullyProduced($wo); // only if fully produced
            }

            return $output;
        });

            return response()->json([
                'message' => 'Production output posted successfully',
                'data' => $output->load([
                    'workOrder.items.product',
                    'workOrder.items.unit',
                    'product',
                    'sector',
                    'destinationSector',
                    'unit',
                ]),
            ], 200);
        } catch (Exception $e) {
            return response()->json([
                'message' => 'Error: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Draft -> Cancelled.
     *
     * Draft cancellation has no stock side effect because a draft has never
     * been posted to finished stock or material consumption.
     */
    public function cancel(
        Request $request,
        ProductionOutput $productionOutput
    ) {
        $validator = Validator::make($request->all(), [
            'reason' => 'nullable|string|max:500',
            'remarks' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        try {
            $reason = $request->input('reason')
                ?: $request->input('remarks');

            $output = $this->productionService->cancelDraft(
                $productionOutput,
                $reason
            );

            return response()->json([
                'message' => 'Production output cancelled successfully',
                'data' => $output->load([
                    'workOrder.items.product',
                    'workOrder.items.unit',
                    'product',
                    'sector',
                    'destinationSector',
                    'unit',
                ]),
            ], 200);
        } catch (Exception $e) {
            return response()->json([
                'message' => 'Error: ' . $e->getMessage(),
            ], 422);
        }
    }

    public function reverse(Request $request, ProductionOutput $productionOutput)
    {
        $validator = Validator::make($request->all(), [
            'reason' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $output = $this->productionService->reverseOutput($productionOutput, $request->input('reason'));

            return response()->json([
                'message' => 'Production output reversed successfully',
                'data' => $output,
            ], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'VALIDATION_FAILED', 'The submitted data is invalid.', 422);
        }
    }

    /**
     * Daily production report
     */
    public function dailyProduction(Request $request)
    {
        $date = $request->input('date', now()->format('Y-m-d'));

        $outputs = ProductionOutput::where('status', 'posted')
            ->whereDate('outputDate', $date)
            ->get();

        $report = [
            'date' => $date,
            'totalGoodQty' => $outputs->sum('goodQty'),
            'totalRejectQty' => $outputs->sum('rejectQty'),
            'totalScrapQty' => 0,
        ];

        return response()->json([
            'message' => 'Daily production report',
            'data' => $report,
        ], 200);
    }

    /**
     * Yield analysis
     */
    public function yieldAnalysis(Request $request)
    {
        $outputs = ProductionOutput::where('status', 'posted')->get();

        $totalProduced = $outputs->sum('goodQty') + $outputs->sum('rejectQty');
        $yieldRate = $totalProduced > 0
            ? ($outputs->sum('goodQty') / $totalProduced) * 100
            : 0;

        return response()->json([
            'message' => 'Yield analysis',
            'data' => [
                'totalProduced' => $totalProduced,
                'goodQty' => $outputs->sum('goodQty'),
                'rejectQty' => $outputs->sum('rejectQty'),
                'yieldRate' => round($yieldRate, 2),
            ],
        ], 200);
    }

    /**
     * Efficiency report
     */
    public function efficiency(Request $request)
    {
        $outputs = ProductionOutput::all();

        $totalGood = $outputs->sum('goodQty');
        $totalPlanned = WorkOrder::sum('plannedQty');

        $efficiency = $totalPlanned > 0
            ? ($totalGood / $totalPlanned) * 100
            : 0;

        return response()->json([
            'message' => 'Production efficiency',
            'data' => [
                'totalPlannedQty' => $totalPlanned,
                'totalGoodQty' => $totalGood,
                'efficiencyRate' => round($efficiency, 2),
            ],
        ], 200);
    }





    /**
     * Print production output details (could be used to generate PDF)
     */
    public function print(ProductionOutput $productionOutput)
    {
        return response()->json([
            'message' => 'Production output details',
            'data' => $productionOutput->load(['workOrder.items.product', 'workOrder.items.unit', 'product', 'sector', 'destinationSector', 'unit']),
        ], 200);
    }
}