<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\MaterialIssue;
use App\Models\MaterialReturn;
use App\Models\Product;
use App\Models\ProductionOutput;
use App\Models\QcFailedItem;
use App\Models\QuarantineEntry;
use App\Models\RepairOrder;
use App\Models\StockCustodyAssignment;
use App\Models\StockLedger;
use App\Models\StockReceive;
use App\Models\StockTransfer;
use App\Models\VendorReturn;
use App\Models\Wastage;
use App\Models\WorkOrder;
use Carbon\Carbon;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/**
 * Aggregates for the Stock Insights page: current stock state (overview),
 * enriched movement trace rows, and the product flow graph + timeline.
 *
 * stock_ledgers is the trace fact table. It has no "counterparty" column and
 * no stockPool column, so both are derived here:
 *  - counterparty comes from the row's own documentType/documentId morph
 *    (StockTransfer, StockReceive, MaterialIssue, StockCustodyAssignment,
 *    VendorReturn, ...) plus the vendor/customer/department/project FK columns
 *    the ledger writers actually populate;
 *  - pool events (quarantine, QC failed, wastage, WIP, ...) are mapped to
 *    pseudo nodes from the transactionType itself.
 */
class StockInsightsService
{
    /** Default analysis window when the request carries no dates. */
    private const DEFAULT_WINDOW_DAYS = 30;

    /** Flow map caps — keep the payload bounded regardless of data volume. */
    private const FLOW_MAX_PICKED_PRODUCTS = 8;
    private const FLOW_AUTO_PRODUCTS = 12;
    private const FLOW_MAX_LINKS = 200;
    private const FLOW_MAX_NODES = 40;
    private const TIMELINE_EVENTS_PER_PRODUCT = 80;

    /** Ledger types that never correspond to a physical move. */
    private const NON_PHYSICAL_TYPES = ['reserved', 'unreserved'];

    /** Labelled pseudo nodes for pool / process stops. */
    private const SYSTEM_NODES = [
        'quarantine' => ['label' => 'Quarantine (Recheck)', 'type' => 'quarantine'],
        'qc_failed' => ['label' => 'QC Failed', 'type' => 'qc_failed'],
        'wastage' => ['label' => 'Wastage', 'type' => 'wastage'],
        'disposal' => ['label' => 'Disposal', 'type' => 'disposal'],
        'adjustment' => ['label' => 'Adjustment', 'type' => 'adjustment'],
        'production' => ['label' => 'Production', 'type' => 'production'],
        'wip' => ['label' => 'Work In Progress', 'type' => 'wip'],
        'repair' => ['label' => 'Repair', 'type' => 'repair'],
        'opening' => ['label' => 'Opening / Import', 'type' => 'opening'],
        'issued' => ['label' => 'Issued (unassigned)', 'type' => 'issued'],
        'external' => ['label' => 'External / Unmapped', 'type' => 'external'],
    ];

    /**
     * Metric definitions per movement category for the dynamic category tabs.
     * Direct metrics aggregate their ledger types (count / qty / value); "net"
     * metrics subtract the inbound types from the outbound ones (out − in).
     * Keys mirror the frontend MOVEMENT_GROUPS.
     */
    private const CATEGORY_METRICS = [
        'receiving' => [
            'label' => 'Receiving & QC',
            'metrics' => [
                ['key' => 'receipts_posted', 'label' => 'Receipts Posted', 'direction' => 'in', 'types' => ['receive', 'grn_adjust_in', 'opening', 'vendor_return_replacement_in']],
                ['key' => 'qc_failed_in', 'label' => 'QC Failed In', 'direction' => 'out', 'types' => ['qc_failed_in']],
                ['key' => 'qc_failed_released', 'label' => 'QC Failed Released', 'direction' => 'in', 'types' => ['qc_failed_out']],
            ],
        ],
        'transfers' => [
            'label' => 'Transfers',
            'metrics' => [
                ['key' => 'transfer_out', 'label' => 'Transferred Out', 'direction' => 'out', 'types' => ['transfer_out']],
                ['key' => 'transfer_in', 'label' => 'Received In', 'direction' => 'in', 'types' => ['transfer_in']],
                ['key' => 'in_transit', 'label' => 'In Transit (out − in)', 'direction' => 'net', 'outTypes' => ['transfer_out'], 'inTypes' => ['transfer_in']],
                ['key' => 'transfer_return_in', 'label' => 'Transfer Return In', 'direction' => 'in', 'types' => ['transfer_return_in']],
            ],
        ],
        'issues' => [
            'label' => 'Issues & Custody',
            'metrics' => [
                ['key' => 'issued_out', 'label' => 'Issued Out', 'direction' => 'out', 'types' => ['issue']],
                ['key' => 'used_stock_in', 'label' => 'Used Stock Landed', 'direction' => 'in', 'types' => ['issue_used_in']],
                ['key' => 'issue_reversed', 'label' => 'Issue Reversed (Restored)', 'direction' => 'in', 'types' => ['issue_reversal_in']],
                ['key' => 'custody_in', 'label' => 'Custody In', 'direction' => 'in', 'types' => ['custody_in']],
                ['key' => 'custody_out', 'label' => 'Custody Out', 'direction' => 'out', 'types' => ['custody_out']],
            ],
        ],
        'quarantine' => [
            'label' => 'Quarantine & Repair',
            'metrics' => [
                ['key' => 'quarantine_in', 'label' => 'Sent to Quarantine', 'direction' => 'out', 'types' => ['quarantine_in']],
                ['key' => 'quarantine_out', 'label' => 'Released from Quarantine', 'direction' => 'in', 'types' => ['quarantine_out']],
                ['key' => 'recheck_out', 'label' => 'Sent to Repair', 'direction' => 'out', 'types' => ['recheck_out']],
                ['key' => 'recheck_in', 'label' => 'Back from Repair', 'direction' => 'in', 'types' => ['recheck_in']],
            ],
        ],
        'returns' => [
            'label' => 'Returns',
            'metrics' => [
                ['key' => 'return_out', 'label' => 'Returned Out', 'direction' => 'out', 'types' => ['return_out']],
                ['key' => 'return_in', 'label' => 'Restocked (Return In)', 'direction' => 'in', 'types' => ['return_in']],
                ['key' => 'return_reversal', 'label' => 'Return Reversals', 'direction' => 'in', 'types' => ['return_out_reversal']],
            ],
        ],
        'production' => [
            'label' => 'Production & WIP',
            'metrics' => [
                ['key' => 'production_in', 'label' => 'Production Output In', 'direction' => 'in', 'types' => ['production_in']],
                ['key' => 'production_out', 'label' => 'Consumed to WIP', 'direction' => 'out', 'types' => ['production_out']],
                ['key' => 'wip_net', 'label' => 'Net WIP Build (out − in)', 'direction' => 'net', 'outTypes' => ['production_out'], 'inTypes' => ['production_in']],
            ],
        ],
        'wastage' => [
            'label' => 'Wastage & Disposal',
            'metrics' => [
                ['key' => 'wastage', 'label' => 'Wasted', 'direction' => 'out', 'types' => ['wastage']],
                ['key' => 'wastage_reversal', 'label' => 'Wastage Reversed', 'direction' => 'in', 'types' => ['wastage_reversal']],
                ['key' => 'disposal', 'label' => 'Disposed', 'direction' => 'out', 'types' => ['disposal']],
            ],
        ],
        'adjustments' => [
            'label' => 'Adjustments',
            'metrics' => [
                ['key' => 'adjustment_in', 'label' => 'Adjustment In', 'direction' => 'in', 'types' => ['adjustment_in']],
                ['key' => 'adjustment_out', 'label' => 'Adjustment Out', 'direction' => 'out', 'types' => ['adjustment_out']],
                ['key' => 'adjustment_net', 'label' => 'Net Adjustment (out − in)', 'direction' => 'net', 'outTypes' => ['adjustment_out'], 'inTypes' => ['adjustment_in']],
            ],
        ],
    ];

    /** Document classes the trace knows how to resolve, and the columns needed. */
    private const DOCUMENT_TABLES = [
        StockTransfer::class => ['table' => 'stock_transfers', 'columns' => ['id', 'transferNo', 'fromSectorId', 'toSectorId']],
        StockReceive::class => ['table' => 'stock_receives', 'columns' => ['id', 'transferFrom', 'receiveStore', 'invoiceNo']],
        MaterialIssue::class => ['table' => 'material_issues', 'columns' => ['id', 'issueNo', 'issueType', 'issueTypeId', 'departmentId', 'projectId', 'vehicleId', 'employeeId', 'flockId']],
        StockCustodyAssignment::class => ['table' => 'stock_custody_assignments', 'columns' => ['id', 'custodyType', 'custodyHolderId', 'sectorId']],
        VendorReturn::class => ['table' => 'vendor_returns', 'columns' => ['id', 'returnNo', 'vendorId']],
        ProductionOutput::class => ['table' => 'production_outputs', 'columns' => ['id', 'outputNo', 'sectorId', 'destinationSectorId']],
        QuarantineEntry::class => ['table' => 'quarantine_entries', 'columns' => ['id', 'entryNo']],
        Wastage::class => ['table' => 'wastages', 'columns' => ['id', 'wastageNo']],
        GoodsReceiveNote::class => ['table' => 'goods_receive_notes', 'columns' => ['id', 'grnNo']],
        MaterialReturn::class => ['table' => 'material_returns', 'columns' => ['id', 'returnNo']],
        RepairOrder::class => ['table' => 'repair_orders', 'columns' => ['id', 'repairNo']],
        WorkOrder::class => ['table' => 'work_orders', 'columns' => ['id', 'workOrderNo']],
        QcFailedItem::class => ['table' => 'qc_failed_items', 'columns' => ['id']],
    ];

    private const POOL_LABELS = [
        'available' => 'Available',
        'in_custody' => 'In Custody',
        'quarantine' => 'Quarantine (Recheck)',
        'in_repair' => 'In Repair',
        'warranty_hold' => 'Warranty Hold',
        'qc_failed' => 'QC Failed',
        'wip' => 'Work In Progress',
    ];

    private const CONDITION_LABELS = [
        'good' => 'Good',
        'used' => 'Used',
    ];

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    /**
     * Bird's-eye overview: current stock state + in-window movement rollups.
     */
    public function overview(array $filters): array
    {
        [$start, $end] = $this->resolveWindow($filters);

        $stockQuery = $this->stockBaseQuery($filters);

        $poolRows = (clone $stockQuery)
            ->select('stockPool', 'stockCondition')
            ->selectRaw('COUNT(DISTINCT "productId") as products')
            ->selectRaw('COUNT(DISTINCT "sectorId") as sectors')
            ->selectRaw('COALESCE(SUM("quantity"), 0) as qty')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'available\' THEN "availableQty" ELSE 0 END), 0) as available_qty')
            ->selectRaw('COALESCE(SUM("totalValue"), 0) as value')
            ->groupBy('stockPool', 'stockCondition')
            ->get();

        $poolBreakdown = [];
        $conditionBreakdown = [];
        $kpis = [
            'products' => 0,
            'sectors' => 0,
            'totalQty' => 0.0,
            'totalValue' => 0.0,
            'goodQty' => 0.0,
            'goodValue' => 0.0,
            'usedQty' => 0.0,
            'usedValue' => 0.0,
            'poolQty' => [],
            'poolValue' => [],
        ];
        $productIds = [];
        $sectorIds = [];

        foreach ($poolRows as $row) {
            $pool = (string) ($row->stockPool ?? 'available');
            $condition = (string) ($row->stockCondition ?? 'good');
            $qty = (float) $row->qty;
            $value = (float) $row->value;

            if (!isset($poolBreakdown[$pool])) {
                $poolBreakdown[$pool] = [
                    'key' => $pool,
                    'label' => self::POOL_LABELS[$pool] ?? ucwords(str_replace('_', ' ', $pool)),
                    'qty' => 0.0,
                    'availableQty' => 0.0,
                    'value' => 0.0,
                    'products' => 0,
                    'sectors' => 0,
                ];
            }
            $poolBreakdown[$pool]['qty'] += $qty;
            $poolBreakdown[$pool]['availableQty'] += (float) $row->available_qty;
            $poolBreakdown[$pool]['value'] += $value;
            $poolBreakdown[$pool]['products'] = max($poolBreakdown[$pool]['products'], (int) $row->products);
            $poolBreakdown[$pool]['sectors'] = max($poolBreakdown[$pool]['sectors'], (int) $row->sectors);

            if (!isset($conditionBreakdown[$condition])) {
                $conditionBreakdown[$condition] = [
                    'key' => $condition,
                    'label' => self::CONDITION_LABELS[$condition] ?? ucwords($condition),
                    'qty' => 0.0,
                    'value' => 0.0,
                ];
            }
            $conditionBreakdown[$condition]['qty'] += $qty;
            $conditionBreakdown[$condition]['value'] += $value;

            $kpis['totalQty'] += $qty;
            $kpis['totalValue'] += $value;
            $kpis['poolQty'][$pool] = ($kpis['poolQty'][$pool] ?? 0) + $qty;
            $kpis['poolValue'][$pool] = ($kpis['poolValue'][$pool] ?? 0) + $value;

            if ($condition === 'good') {
                $kpis['goodQty'] += $qty;
                $kpis['goodValue'] += $value;
            } elseif ($condition === 'used') {
                $kpis['usedQty'] += $qty;
                $kpis['usedValue'] += $value;
            }
        }

        $kpis['products'] = (int) (clone $stockQuery)->distinct()->count('productId');
        $kpis['sectors'] = (int) (clone $stockQuery)->distinct()->count('sectorId');

        $sectorRows = (clone $stockQuery)
            ->select('sectorId')
            ->selectRaw('COALESCE(SUM("quantity"), 0) as qty')
            ->selectRaw('COALESCE(SUM("totalValue"), 0) as value')
            ->selectRaw('COUNT(DISTINCT "productId") as products')
            ->groupBy('sectorId')
            ->orderByDesc('value')
            ->limit(12)
            ->get();

        $sectorNames = $sectorRows->isEmpty()
            ? []
            : DB::table('sectors')->whereIn('id', $sectorRows->pluck('sectorId')->all())->pluck('name', 'id')->all();

        $sectorBreakdown = $sectorRows->map(fn ($row) => [
            'id' => (int) $row->sectorId,
            'name' => $sectorNames[(int) $row->sectorId] ?? ('Sector #' . $row->sectorId),
            'qty' => (float) $row->qty,
            'value' => (float) $row->value,
            'products' => (int) $row->products,
        ])->values()->all();

        // --- Movements inside the window ---
        $movementFilters = $filters;
        $movementFilters['startDate'] = $start;
        $movementFilters['endDate'] = $end;

        $movementQuery = DB::table('stock_ledgers');
        $this->applyLedgerFilters($movementQuery, $movementFilters);

        $movementByType = (clone $movementQuery)
            ->select('transactionType')
            ->selectRaw('COALESCE(SUM("inQty"), 0) as "inQty"')
            ->selectRaw('COALESCE(SUM("outQty"), 0) as "outQty"')
            ->selectRaw('COALESCE(SUM("totalCost"), 0) as "value"')
            ->selectRaw('COUNT(*) as "count"')
            ->groupBy('transactionType')
            ->orderByDesc(DB::raw('SUM("inQty") + SUM("outQty")'))
            ->get()
            ->map(fn ($row) => [
                'type' => (string) $row->transactionType,
                'label' => ucwords(str_replace('_', ' ', (string) $row->transactionType)),
                'inQty' => (float) $row->inQty,
                'outQty' => (float) $row->outQty,
                'value' => (float) $row->value,
                'count' => (int) $row->count,
            ])
            ->values()
            ->all();

        $trend = (clone $movementQuery)
            ->select('transactionDate')
            ->selectRaw('COALESCE(SUM("inQty"), 0) as "inQty"')
            ->selectRaw('COALESCE(SUM("outQty"), 0) as "outQty"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "inQty" > 0 THEN "totalCost" ELSE 0 END), 0) as "inValue"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "outQty" > 0 THEN "totalCost" ELSE 0 END), 0) as "outValue"')
            ->groupBy('transactionDate')
            ->orderBy('transactionDate')
            ->get()
            ->map(fn ($row) => [
                'date' => Carbon::parse($row->transactionDate)->toDateString(),
                'inQty' => (float) $row->inQty,
                'outQty' => (float) $row->outQty,
                'inValue' => (float) $row->inValue,
                'outValue' => (float) $row->outValue,
            ])
            ->values()
            ->all();

        $topMoverRows = (clone $movementQuery)
            ->select('productId')
            ->selectRaw('COALESCE(SUM("inQty"), 0) as "inQty"')
            ->selectRaw('COALESCE(SUM("outQty"), 0) as "outQty"')
            ->selectRaw('COALESCE(SUM("totalCost"), 0) as "value"')
            ->selectRaw('COUNT(*) as "count"')
            ->groupBy('productId')
            ->orderByRaw('SUM("inQty") + SUM("outQty") DESC')
            ->limit(10)
            ->get();

        $moverProductIds = $topMoverRows->pluck('productId')->all();
        $moverProducts = $moverProductIds
            ? DB::table('products')->whereIn('id', $moverProductIds)->select('id', 'productId as sku', 'productName')->get()->keyBy('id')
            : collect();

        $topMovers = $topMoverRows->map(function ($row) use ($moverProducts) {
            $product = $moverProducts->get($row->productId);

            return [
                'productId' => (int) $row->productId,
                'name' => $product->productName ?? ('Product #' . $row->productId),
                'sku' => $product->sku ?? null,
                'inQty' => (float) $row->inQty,
                'outQty' => (float) $row->outQty,
                'value' => (float) $row->value,
                'movements' => (int) $row->count,
            ];
        })->values()->all();

        return [
            'window' => ['startDate' => $start, 'endDate' => $end],
            'kpis' => $kpis,
            'poolBreakdown' => array_values($poolBreakdown),
            'conditionBreakdown' => array_values($conditionBreakdown),
            'sectorBreakdown' => $sectorBreakdown,
            'movementByType' => $movementByType,
            'trend' => $trend,
            'topMovers' => $topMovers,
        ];
    }

    /**
     * Paginated movement trace rows with resolved from/to counterparties.
     *
     * @return array{paginator: \Illuminate\Contracts\Pagination\LengthAwarePaginator, rows: array}
     */
    public function movements(array $filters, int $perPage): array
    {
        $query = StockLedger::query()
            ->select([
                'id', 'referenceNo', 'productId', 'sectorId', 'stockId', 'transactionDate',
                'transactionType', 'documentType', 'documentId', 'inQty', 'outQty', 'balanceQty',
                'unitCost', 'totalCost', 'balanceValue', 'batchNo', 'lotNo', 'vendorId', 'customerId',
                'departmentId', 'projectId', 'stockCondition', 'remarks', 'createdBy',
            ])
            ->with([
                'product:id,productId,productName',
                'sector:id,name',
                'creator:id,name',
            ]);

        $this->applyLedgerFilters($query, $filters);

        $paginator = $query
            ->orderByDesc('transactionDate')
            ->orderByDesc('id')
            ->paginate($perPage);

        $models = $paginator->getCollection();
        $documents = $this->loadDocumentsByType($models->pluck('documentType')->filter()->unique()->values()->all(), $models);

        $lookups = $this->buildLookups($models->map(fn ($model) => $this->contextFromLedgerModel($model, $documents))->all());

        $rows = $models->map(function ($model) use ($documents, $lookups) {
            $context = $this->contextFromLedgerModel($model, $documents);
            $description = $this->describeMovementContext($context, $lookups);
            $sectorName = $model->sector?->name ?? ('Sector #' . $model->sectorId);
            $productName = $model->product?->productName ?? ('Product #' . $model->productId);

            return [
                'id' => $model->id,
                'referenceNo' => $model->referenceNo,
                'date' => $model->transactionDate?->format('Y-m-d'),
                'type' => $model->transactionType,
                'typeLabel' => ucwords(str_replace('_', ' ', (string) $model->transactionType)),
                'product' => [
                    'id' => (int) $model->productId,
                    'name' => $productName,
                    'sku' => $model->product?->productId,
                ],
                'sector' => [
                    'id' => (int) $model->sectorId,
                    'name' => $sectorName,
                ],
                'direction' => $description['direction'],
                'counterparty' => $description['counterparty'],
                'from' => $description['from'],
                'to' => $description['to'],
                'condition' => $model->stockCondition,
                'batchNo' => $model->batchNo,
                'lotNo' => $model->lotNo,
                'inQty' => (float) $model->inQty,
                'outQty' => (float) $model->outQty,
                'balanceQty' => (float) $model->balanceQty,
                'unitCost' => (float) $model->unitCost,
                'totalCost' => (float) $model->totalCost,
                'document' => [
                    'type' => $model->documentType,
                    'id' => $model->documentId,
                    'label' => $context['documentLabel'],
                ],
                'remarks' => $model->remarks,
                'createdBy' => $model->creator?->name,
            ];
        })->values()->all();

        return ['paginator' => $paginator, 'rows' => $rows];
    }

    /** Known movement-category keys (mirrors the frontend MOVEMENT_GROUPS). */
    public static function categoryKeys(): array
    {
        return array_keys(self::CATEGORY_METRICS);
    }

    /**
     * Per-category movement rollups for the dynamic category tabs. Every
     * requested category returns only the metrics that make sense for its own
     * ledger types, scoped by the same filters as the rest of the page.
     */
    public function categorySummary(array $filters, array $categoryKeys): array
    {
        $definitions = array_intersect_key(self::CATEGORY_METRICS, array_flip($categoryKeys));

        if (empty($definitions)) {
            return ['categories' => []];
        }

        unset($filters['transactionTypes']);

        $types = [];

        foreach ($definitions as $definition) {
            foreach ($definition['metrics'] as $metric) {
                $metricTypes = array_merge($metric['types'] ?? [], $metric['outTypes'] ?? [], $metric['inTypes'] ?? []);

                foreach ($metricTypes as $type) {
                    $types[$type] = true;
                }
            }
        }

        $query = DB::table('stock_ledgers');
        $this->applyLedgerFilters($query, $filters);

        $rows = $query
            ->whereIn('transactionType', array_keys($types))
            ->select('transactionType')
            ->selectRaw('COUNT(*) as "moveCount"')
            ->selectRaw('COALESCE(SUM("inQty"), 0) as "inQty"')
            ->selectRaw('COALESCE(SUM("outQty"), 0) as "outQty"')
            ->selectRaw('COALESCE(SUM("totalCost"), 0) as "value"')
            ->groupBy('transactionType')
            ->get()
            ->keyBy('transactionType');

        $categories = [];

        foreach ($definitions as $key => $definition) {
            $metrics = [];
            $totals = ['count' => 0, 'qty' => 0.0, 'value' => 0.0];

            foreach ($definition['metrics'] as $metric) {
                if (($metric['direction'] ?? null) === 'net') {
                    $outQty = 0.0;
                    $inQty = 0.0;
                    $value = 0.0;

                    foreach ($metric['outTypes'] ?? [] as $type) {
                        $row = $rows->get($type);
                        $outQty += (float) ($row->outQty ?? 0);
                        $value += (float) ($row->value ?? 0);
                    }

                    foreach ($metric['inTypes'] ?? [] as $type) {
                        $row = $rows->get($type);
                        $inQty += (float) ($row->inQty ?? 0);
                        $value -= (float) ($row->value ?? 0);
                    }

                    $metrics[] = [
                        'key' => $metric['key'],
                        'label' => $metric['label'],
                        'direction' => 'net',
                        'count' => null,
                        'qty' => round($outQty - $inQty, 4),
                        'value' => round($value, 4),
                    ];

                    continue;
                }

                $count = 0;
                $inQty = 0.0;
                $outQty = 0.0;
                $value = 0.0;

                foreach ($metric['types'] ?? [] as $type) {
                    $row = $rows->get($type);

                    if ($row === null) {
                        continue;
                    }

                    $count += (int) $row->moveCount;
                    $inQty += (float) $row->inQty;
                    $outQty += (float) $row->outQty;
                    $value += (float) $row->value;
                }

                $qty = $metric['direction'] === 'out' ? $outQty : $inQty;

                $metrics[] = [
                    'key' => $metric['key'],
                    'label' => $metric['label'],
                    'direction' => $metric['direction'],
                    'count' => $count,
                    'qty' => round($qty, 4),
                    'value' => round($value, 4),
                ];

                $totals['count'] += $count;
                $totals['qty'] += $qty;
                $totals['value'] += $value;
            }

            $categories[] = [
                'key' => $key,
                'label' => $definition['label'],
                'totals' => [
                    'count' => $totals['count'],
                    'qty' => round($totals['qty'], 4),
                    'value' => round($totals['value'], 4),
                ],
                'metrics' => $metrics,
            ];
        }

        return ['categories' => $categories];
    }

    /**
     * Product-by-product stock state board for the All Stock tab: current
     * holdings per pool/condition, open dispatch and vendor-return states, and
     * the windowed wastage / disposal / scrap-sale activity — all scoped by the
     * shared filters (sector ACL, hierarchy, search, condition, product picks).
     *
     * @return array{window: array{startDate: string, endDate: string}, rows: array, totals: array, paginator: LengthAwarePaginator}
     */
    public function allStock(array $filters, int $perPage, int $page): array
    {
        [$start, $end] = $this->resolveWindow($filters);
        $endExclusive = Carbon::parse($end)->addDay()->toDateString();

        $companyId = $filters['companyId'] ?? null;
        $sectorIds = $filters['sectorIds'] ?? null;
        $condition = $filters['stockCondition'] ?? null;
        $pickedIds = !empty($filters['productIds']) ? array_map('intval', $filters['productIds']) : [];
        $productMatch = $this->productMatchSubquery($filters);

        $sectorScope = function ($query, string $column) use ($sectorIds): void {
            if (!is_array($sectorIds)) {
                return;
            }

            if (count($sectorIds) === 0) {
                $query->whereRaw('1 = 0');
                return;
            }

            $query->whereIn($column, $sectorIds);
        };

        $rows = [];

        $touch = static function (array &$board, int $productId): void {
            if (!isset($board[$productId])) {
                $board[$productId] = [
                    'productId' => $productId,
                    'good' => 0.0,
                    'used' => 0.0,
                    'inCustody' => 0.0,
                    'quarantine' => 0.0,
                    'repair' => 0.0,
                    'warranty' => 0.0,
                    'qcFailed' => 0.0,
                    'wip' => 0.0,
                    'inTransit' => 0.0,
                    'returnOpen' => 0.0,
                    'wastage' => 0.0,
                    'disposed' => 0.0,
                    'scrapSold' => 0.0,
                ];
            }
        };

        $holdingColumns = ['good', 'used', 'inCustody', 'quarantine', 'repair', 'warranty', 'qcFailed', 'wip'];

        // 1. Current holdings — one row per product with the pool/condition split.
        $holdingsQuery = DB::table('stocks')
            ->whereNull('deleted_at')
            ->when($companyId, fn ($builder) => $builder->where('companyId', $companyId))
            ->when($condition, fn ($builder) => $builder->where('stockCondition', $condition))
            ->when($pickedIds !== [], fn ($builder) => $builder->whereIn('productId', $pickedIds))
            ->when($productMatch !== null, fn ($builder) => $builder->whereIn('productId', $productMatch));

        $sectorScope($holdingsQuery, 'sectorId');

        $holdings = $holdingsQuery
            ->select('productId')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'available\' AND "stockCondition" = \'good\' THEN "quantity" ELSE 0 END), 0) as "good"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockCondition" = \'used\' THEN "quantity" ELSE 0 END), 0) as "used"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'in_custody\' AND "stockCondition" = \'good\' THEN "quantity" ELSE 0 END), 0) as "inCustody"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'quarantine\' THEN "quantity" ELSE 0 END), 0) as "quarantine"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'in_repair\' THEN "quantity" ELSE 0 END), 0) as "repair"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'warranty_hold\' THEN "quantity" ELSE 0 END), 0) as "warranty"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'qc_failed\' THEN "quantity" ELSE 0 END), 0) as "qcFailed"')
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = \'wip\' THEN "quantity" ELSE 0 END), 0) as "wip"')
            ->groupBy('productId')
            ->get();

        // 2. In transit — open dispatches touching the selected sectors.
        $inTransitQuery = DB::table('stock_transfers as t')
            ->join('stock_transfer_items as ti', 'ti.transferId', '=', 't.id')
            ->whereNull('t.deleted_at')
            ->whereIn('t.status', ['draft', 'pending_approval', 'approved', 'in_transit', 'partially_received'])
            ->when($companyId, fn ($builder) => $builder->where('t.companyId', $companyId))
            ->when($pickedIds !== [], fn ($builder) => $builder->whereIn('ti.productId', $pickedIds))
            ->when($productMatch !== null, fn ($builder) => $builder->whereIn('ti.productId', $productMatch));

        if (is_array($sectorIds)) {
            if (count($sectorIds) === 0) {
                $inTransitQuery->whereRaw('1 = 0');
            } else {
                $inTransitQuery->where(function ($inner) use ($sectorIds) {
                    $inner->whereIn('t.fromSectorId', $sectorIds)->orWhereIn('t.toSectorId', $sectorIds);
                });
            }
        }

        $inTransit = $inTransitQuery
            ->select('ti.productId')
            ->selectRaw('COALESCE(SUM("ti"."dispatchedQty" - "ti"."receivedQty"), 0) as "inTransit"')
            ->groupBy('ti.productId')
            ->get();

        // 3. Return — stock currently out with vendors (open returns).
        $returnQuery = DB::table('vendor_returns as vr')
            ->join('vendor_return_items as vri', 'vri.returnId', '=', 'vr.id')
            ->whereNull('vr.deleted_at')
            ->whereIn('vr.status', ['pending_pickup', 'shipped', 'received_by_vendor'])
            ->when($companyId, fn ($builder) => $builder->where('vr.companyId', $companyId))
            ->when($pickedIds !== [], fn ($builder) => $builder->whereIn('vri.productId', $pickedIds))
            ->when($productMatch !== null, fn ($builder) => $builder->whereIn('vri.productId', $productMatch));

        $sectorScope($returnQuery, 'vr.sectorId');

        $returns = $returnQuery
            ->select('vri.productId')
            ->selectRaw('COALESCE(SUM("vri"."quantity"), 0) as "returnOpen"')
            ->groupBy('vri.productId')
            ->get();

        // 4. Wastage — committed wastage docs inside the window.
        $wastageQuery = DB::table('wastages as w')
            ->join('wastage_items as wi', 'wi.wastageId', '=', 'w.id')
            ->whereNull('w.deleted_at')
            ->whereNotIn('w.status', ['draft', 'cancelled'])
            ->where('w.wastageDate', '>=', $start)
            ->where('w.wastageDate', '<', $endExclusive)
            ->when($companyId, fn ($builder) => $builder->where('w.companyId', $companyId))
            ->when($pickedIds !== [], fn ($builder) => $builder->whereIn('wi.productId', $pickedIds))
            ->when($productMatch !== null, fn ($builder) => $builder->whereIn('wi.productId', $productMatch));

        $sectorScope($wastageQuery, 'w.sectorId');

        $wastage = $wastageQuery
            ->select('wi.productId')
            ->selectRaw('COALESCE(SUM("wi"."quantity"), 0) as "wastage"')
            ->groupBy('wi.productId')
            ->get();

        // 5. Disposed — disposal docs inside the window.
        $disposalQuery = DB::table('disposals as d')
            ->join('disposal_items as di', 'di.disposalId', '=', 'd.id')
            ->whereNull('d.deleted_at')
            ->whereNotIn('d.status', ['draft', 'cancelled'])
            ->where('d.disposalDate', '>=', $start)
            ->where('d.disposalDate', '<', $endExclusive)
            ->when($companyId, fn ($builder) => $builder->where('d.companyId', $companyId))
            ->when($pickedIds !== [], fn ($builder) => $builder->whereIn('di.productId', $pickedIds))
            ->when($productMatch !== null, fn ($builder) => $builder->whereIn('di.productId', $productMatch));

        $sectorScope($disposalQuery, 'd.sectorId');

        $disposed = $disposalQuery
            ->select('di.productId')
            ->selectRaw('COALESCE(SUM("di"."quantity"), 0) as "disposed"')
            ->groupBy('di.productId')
            ->get();

        // 6. Scrap sold — non-cancelled scrap sales inside the window (sector via the disposal).
        $scrapQuery = DB::table('scrap_sales as s')
            ->join('scrap_sale_items as si', 'si.scrapSaleId', '=', 's.id')
            ->join('disposals as sd', 'sd.id', '=', 's.disposalId')
            ->whereNull('s.deleted_at')
            ->whereNotIn('s.status', ['draft', 'cancelled'])
            ->where('s.saleDate', '>=', $start)
            ->where('s.saleDate', '<', $endExclusive)
            ->when($companyId, fn ($builder) => $builder->where('s.companyId', $companyId))
            ->when($pickedIds !== [], fn ($builder) => $builder->whereIn('si.productId', $pickedIds))
            ->when($productMatch !== null, fn ($builder) => $builder->whereIn('si.productId', $productMatch));

        $sectorScope($scrapQuery, 'sd.sectorId');

        $scrap = $scrapQuery
            ->select('si.productId')
            ->selectRaw('COALESCE(SUM("si"."quantity"), 0) as "scrapSold"')
            ->groupBy('si.productId')
            ->get();

        foreach ($holdings as $row) {
            $productId = (int) $row->productId;
            $touch($rows, $productId);

            foreach ($holdingColumns as $column) {
                $rows[$productId][$column] += (float) $row->{$column};
            }
        }

        foreach ([['inTransit', $inTransit], ['returnOpen', $returns], ['wastage', $wastage], ['disposed', $disposed], ['scrapSold', $scrap]] as [$column, $aggregates]) {
            foreach ($aggregates as $row) {
                $productId = (int) $row->productId;
                $touch($rows, $productId);
                $rows[$productId][$column] += (float) $row->{$column};
            }
        }

        $products = $rows === []
            ? collect()
            : Product::query()
                ->whereIn('id', array_keys($rows))
                ->get(['id', 'productName', 'productId'])
                ->keyBy('id');

        $totals = array_fill_keys([...$holdingColumns, 'inTransit', 'returnOpen', 'wastage', 'disposed', 'scrapSold', 'total'], 0.0);
        $list = [];

        foreach ($rows as $productId => $row) {
            $product = $products->get($productId);

            if ($product === null) {
                continue;
            }

            $row['total'] = 0.0;

            foreach ($holdingColumns as $column) {
                $row[$column] = round($row[$column], 4);
                $row['total'] += $row[$column];
            }

            foreach (['inTransit', 'returnOpen', 'wastage', 'disposed', 'scrapSold'] as $column) {
                $row[$column] = round($row[$column], 4);
            }

            $row['total'] = round($row['total'], 4);
            $row['name'] = $product->productName;
            $row['sku'] = $product->productId;

            foreach (array_keys($totals) as $column) {
                $totals[$column] += (float) ($row[$column] ?? 0);
            }

            $list[] = $row;
        }

        usort($list, static function (array $a, array $b): int {
            $scoreA = $a['total'] + $a['inTransit'] + $a['returnOpen'] + $a['wastage'] + $a['disposed'] + $a['scrapSold'];
            $scoreB = $b['total'] + $b['inTransit'] + $b['returnOpen'] + $b['wastage'] + $b['disposed'] + $b['scrapSold'];

            if ($scoreA === $scoreB) {
                return strcasecmp((string) $a['name'], (string) $b['name']);
            }

            return $scoreB <=> $scoreA;
        });

        $page = max(1, $page);
        $items = array_slice($list, ($page - 1) * $perPage, $perPage);

        return [
            'window' => ['startDate' => $start, 'endDate' => $end],
            'rows' => $items,
            'totals' => array_map(static fn ($value) => round((float) $value, 4), $totals),
            'paginator' => new LengthAwarePaginator($items, count($list), $perPage, $page),
        ];
    }

    /**
     * Aggregated flow graph (nodes + links) and per-product timeline for the
     * selected window and product set.
     */
    public function flow(array $filters): array
    {
        [$start, $end] = $this->resolveWindow($filters);
        $filters['startDate'] = $start;
        $filters['endDate'] = $end;

        $productIds = $this->resolveFlowProductIds($filters);

        if (empty($productIds)) {
            return [
                'window' => ['startDate' => $start, 'endDate' => $end],
                'products' => [],
                'nodes' => [],
                'links' => [],
                'timeline' => [],
            ];
        }

        $rows = $this->flowAggregateRows($filters, $productIds);

        $lookups = $this->buildLookups($rows->map(fn ($row) => (array) $row)->all());

        $links = [];
        $nodeAggregates = [];

        foreach ($rows as $row) {
            $context = (array) $row;
            if (in_array($context['transactionType'], self::NON_PHYSICAL_TYPES, true)) {
                continue;
            }

            $description = $this->describeMovementContext($context, $lookups);
            if ($description['skip'] || $description['from'] === null || $description['to'] === null) {
                continue;
            }

            // Same-location bookkeeping (e.g. a transfer registered within one
            // sector) draws no link on the map.
            if ($description['from']['key'] === $description['to']['key']) {
                continue;
            }

            $qty = (float) $row->inQty > 0 ? (float) $row->inQty : (float) $row->outQty;
            $value = (float) $row->value;
            $productId = (int) $row->productId;
            $linkKey = $description['from']['key'] . '>' . $description['to']['key'] . '>' . $productId;

            if (!isset($links[$linkKey])) {
                $links[$linkKey] = [
                    'id' => $linkKey,
                    'from' => $description['from']['key'],
                    'to' => $description['to']['key'],
                    'productId' => $productId,
                    'qty' => 0.0,
                    'value' => 0.0,
                    'movementCount' => 0,
                    'firstDate' => null,
                    'lastDate' => null,
                    'breakdown' => [],
                ];
            }

            $links[$linkKey]['qty'] += $qty;
            $links[$linkKey]['value'] += $value;
            $links[$linkKey]['movementCount'] += (int) $row->movementCount;
            $firstDate = $row->firstDate ? Carbon::parse($row->firstDate)->toDateString() : null;
            $lastDate = $row->lastDate ? Carbon::parse($row->lastDate)->toDateString() : null;
            if ($firstDate !== null && ($links[$linkKey]['firstDate'] === null || $firstDate < $links[$linkKey]['firstDate'])) {
                $links[$linkKey]['firstDate'] = $firstDate;
            }
            if ($lastDate !== null && ($links[$linkKey]['lastDate'] === null || $lastDate > $links[$linkKey]['lastDate'])) {
                $links[$linkKey]['lastDate'] = $lastDate;
            }

            $type = (string) $row->transactionType;
            if (!isset($links[$linkKey]['breakdown'][$type])) {
                $links[$linkKey]['breakdown'][$type] = [
                    'type' => $type,
                    'label' => ucwords(str_replace('_', ' ', $type)),
                    'qty' => 0.0,
                    'count' => 0,
                ];
            }
            $links[$linkKey]['breakdown'][$type]['qty'] += $qty;
            $links[$linkKey]['breakdown'][$type]['count'] += (int) $row->movementCount;

            foreach ([$description['from'], $description['to']] as $position => $node) {
                $key = $node['key'];
                if (!isset($nodeAggregates[$key])) {
                    $nodeAggregates[$key] = $node + [
                        'inboundQty' => 0.0,
                        'outboundQty' => 0.0,
                        'movementCount' => 0,
                    ];
                }
                if ($position === 0) {
                    $nodeAggregates[$key]['outboundQty'] += $qty;
                } else {
                    $nodeAggregates[$key]['inboundQty'] += $qty;
                }
                $nodeAggregates[$key]['movementCount'] += (int) $row->movementCount;
            }
        }

        $linkList = array_values($links);
        usort($linkList, fn ($a, $b) => $b['qty'] <=> $a['qty']);
        $linkList = array_slice($linkList, 0, self::FLOW_MAX_LINKS);

        foreach ($linkList as &$link) {
            $link['breakdown'] = array_values($link['breakdown']);
        }
        unset($link);

        $usedNodeKeys = [];
        foreach ($linkList as $link) {
            $usedNodeKeys[$link['from']] = true;
            $usedNodeKeys[$link['to']] = true;
        }

        $nodeList = array_values(array_intersect_key($nodeAggregates, $usedNodeKeys));
        usort($nodeList, fn ($a, $b) => ($b['inboundQty'] + $b['outboundQty']) <=> ($a['inboundQty'] + $a['outboundQty']));
        $nodeList = array_slice($nodeList, 0, self::FLOW_MAX_NODES);

        $keptKeys = array_column($nodeList, 'key');
        $linkList = array_values(array_filter($linkList, fn ($link) => in_array($link['from'], $keptKeys, true) && in_array($link['to'], $keptKeys, true)));

        $this->attachCurrentHoldings($nodeList, $productIds, $filters);

        $productNames = DB::table('products')
            ->whereIn('id', $productIds)
            ->select('id', 'productId as sku', 'productName')
            ->get()
            ->keyBy('id');

        $productTotals = [];
        foreach ($linkList as $link) {
            $productTotals[$link['productId']] = ($productTotals[$link['productId']] ?? 0) + $link['qty'];
        }

        $products = [];
        foreach ($productIds as $productId) {
            $product = $productNames->get($productId);
            $products[] = [
                'id' => $productId,
                'name' => $product->productName ?? ('Product #' . $productId),
                'sku' => $product->sku ?? null,
                'totalQty' => (float) ($productTotals[$productId] ?? 0),
            ];
        }
        usort($products, fn ($a, $b) => $b['totalQty'] <=> $a['totalQty']);

        $timeline = $this->buildTimeline($filters, $productIds, $lookups);

        return [
            'window' => ['startDate' => $start, 'endDate' => $end],
            'products' => $products,
            'nodes' => $nodeList,
            'links' => $linkList,
            'timeline' => $timeline,
        ];
    }

    // ------------------------------------------------------------------
    // Query building
    // ------------------------------------------------------------------

    private function resolveWindow(array $filters): array
    {
        $start = $filters['startDate'] ?? null;
        $end = $filters['endDate'] ?? null;

        if ($start === null && $end === null) {
            return [
                now()->subDays(self::DEFAULT_WINDOW_DAYS - 1)->toDateString(),
                now()->toDateString(),
            ];
        }

        if ($start === null) {
            $start = Carbon::parse($end)->subDays(self::DEFAULT_WINDOW_DAYS - 1)->toDateString();
        }

        if ($end === null) {
            $end = now()->toDateString();
        }

        return [$start, $end];
    }

    private function stockBaseQuery(array $filters)
    {
        $query = DB::table('stocks')->whereNull('deleted_at');

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        if (array_key_exists('sectorIds', $filters) && is_array($filters['sectorIds'])) {
            if (count($filters['sectorIds']) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sectorId', $filters['sectorIds']);
            }
        }

        $productSubquery = $this->hierarchyProductSubquery($filters);
        if ($productSubquery !== null) {
            $query->whereIn('productId', $productSubquery);
        }

        if (!empty($filters['productId'])) {
            $query->where('productId', $filters['productId']);
        }

        if (!empty($filters['stockCondition'])) {
            $query->where('stockCondition', $filters['stockCondition']);
        }

        if (!empty($filters['stockPool'])) {
            $query->where('stockPool', $filters['stockPool']);
        }

        return $query;
    }

    /**
     * Shared ledger filters for every trace query. `$alias` prefixes columns
     * when the query joins other tables (flow / timeline).
     */
    private function applyLedgerFilters($query, array $filters, string $alias = ''): void
    {
        $column = fn (string $name): string => $alias === '' ? $name : $alias . '.' . $name;

        if (!empty($filters['companyId'])) {
            $query->where($column('companyId'), $filters['companyId']);
        }

        if (array_key_exists('sectorIds', $filters) && is_array($filters['sectorIds'])) {
            if (count($filters['sectorIds']) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn($column('sectorId'), $filters['sectorIds']);
            }
        }

        $productSubquery = $this->hierarchyProductSubquery($filters);
        if ($productSubquery !== null) {
            $query->whereIn($column('productId'), $productSubquery);
        }

        if (!empty($filters['productId'])) {
            $query->where($column('productId'), $filters['productId']);
        }

        if (!empty($filters['productIds']) && is_array($filters['productIds'])) {
            $query->whereIn($column('productId'), $filters['productIds']);
        }

        if (!empty($filters['transactionTypes']) && is_array($filters['transactionTypes'])) {
            $query->whereIn($column('transactionType'), $filters['transactionTypes']);
        }

        if (!empty($filters['stockCondition'])) {
            $query->where($column('stockCondition'), $filters['stockCondition']);
        }

        if (!empty($filters['batchNo'])) {
            $query->where($column('batchNo'), $filters['batchNo']);
        }

        if (!empty($filters['startDate'])) {
            $query->where($column('transactionDate'), '>=', $filters['startDate']);
        }

        if (!empty($filters['endDate'])) {
            $query->where($column('transactionDate'), '<', Carbon::parse($filters['endDate'])->addDay()->toDateString());
        }

        if (!empty($filters['search'])) {
            $term = '%' . $filters['search'] . '%';
            $query->where(function ($searchQuery) use ($term, $column) {
                $searchQuery->where($column('referenceNo'), 'ilike', $term)
                    ->orWhere($column('transactionType'), 'ilike', $term)
                    ->orWhereIn($column('productId'), Product::query()
                        ->select('id')
                        ->where('productName', 'ilike', $term)
                        ->orWhere('productId', 'ilike', $term));
            });
        }
    }

    /**
     * Product subquery combining the hierarchy cascade and the free-text search
     * for document-based aggregates (stocks, transfers, returns, dispositions).
     */
    private function productMatchSubquery(array $filters)
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $productId = !empty($filters['productId']) ? (int) $filters['productId'] : null;
        $categoryId = $filters['categoryId'] ?? null;
        $subCategoryId = $filters['subCategoryId'] ?? null;
        $childCategoryId = $filters['childCategoryId'] ?? null;

        if (!$categoryId && !$subCategoryId && !$childCategoryId && !$productId && $search === '') {
            return null;
        }

        $query = Product::query()->select('id');

        if ($productId) {
            $query->where('id', $productId);
        }

        if ($categoryId) {
            $query->where('categoryId', $categoryId);
        }

        if ($subCategoryId) {
            $query->where('subCategoryId', $subCategoryId);
        }

        if ($childCategoryId) {
            $query->where('childCategoryId', $childCategoryId);
        }

        if ($search !== '') {
            $term = '%' . $search . '%';
            $query->where(function ($inner) use ($term) {
                $inner->where('productName', 'ilike', $term)->orWhere('productId', 'ilike', $term);
            });
        }

        return $query;
    }

    private function hierarchyProductSubquery(array $filters)
    {
        $categoryId = $filters['categoryId'] ?? null;
        $subCategoryId = $filters['subCategoryId'] ?? null;
        $childCategoryId = $filters['childCategoryId'] ?? null;

        if (empty($categoryId) && empty($subCategoryId) && empty($childCategoryId)) {
            return null;
        }

        $query = Product::query()->select('id');

        if (!empty($categoryId)) {
            $query->where('categoryId', $categoryId);
        }
        if (!empty($subCategoryId)) {
            $query->where('subCategoryId', $subCategoryId);
        }
        if (!empty($childCategoryId)) {
            $query->where('childCategoryId', $childCategoryId);
        }

        return $query;
    }

    /**
     * Top (or explicitly picked) products for the flow map, by movement volume.
     */
    private function resolveFlowProductIds(array $filters): array
    {
        $picked = $filters['productIds'] ?? null;
        if (is_array($picked) && count($picked) > 0) {
            return array_slice(array_values(array_unique(array_map('intval', array_filter($picked)))), 0, self::FLOW_MAX_PICKED_PRODUCTS);
        }

        $query = DB::table('stock_ledgers');
        $this->applyLedgerFilters($query, $filters);

        return $query
            ->select('productId')
            ->groupBy('productId')
            ->orderByRaw('SUM("inQty") + SUM("outQty") DESC')
            ->limit(self::FLOW_AUTO_PRODUCTS)
            ->pluck('productId')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    private function ledgerQueryWithJoins(string $alias = 'l')
    {
        $query = DB::table('stock_ledgers as ' . $alias);

        $query->leftJoin('stock_transfers as st', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'st.id')
                ->where($alias . '.documentType', '=', StockTransfer::class);
        });

        $query->leftJoin('stock_receives as sr', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'sr.id')
                ->where($alias . '.documentType', '=', StockReceive::class);
        });

        $query->leftJoin('material_issues as mi', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'mi.id')
                ->where(function ($where) use ($alias) {
                    $where->where($alias . '.documentType', '=', MaterialIssue::class)
                        ->orWhere($alias . '.documentType', '=', 'MaterialIssue');
                });
        });

        $query->leftJoin('stock_custody_assignments as sca', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'sca.id')
                ->where($alias . '.documentType', '=', StockCustodyAssignment::class);
        });

        $query->leftJoin('vendor_returns as vr', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'vr.id')
                ->where($alias . '.documentType', '=', VendorReturn::class);
        });

        $query->leftJoin('quarantine_entries as qe', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'qe.id')
                ->where($alias . '.documentType', '=', QuarantineEntry::class);
        });

        $query->leftJoin('wastages as w', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'w.id')
                ->where($alias . '.documentType', '=', Wastage::class);
        });

        $query->leftJoin('production_outputs as po', function ($join) use ($alias) {
            $join->on($alias . '.documentId', '=', 'po.id')
                ->where($alias . '.documentType', '=', ProductionOutput::class);
        });

        return $query;
    }

    /**
     * Counterparty + label columns every joined trace query selects.
     */
    private function documentContextColumns(string $alias = 'l'): array
    {
        return [
            DB::raw('st."toSectorId" as "transferToSectorId"'),
            DB::raw('st."fromSectorId" as "transferFromSectorId"'),
            DB::raw('st."transferNo" as "transferNo"'),
            DB::raw('sr."transferFrom" as "receiveFromSectorId"'),
            DB::raw('sr."receiveStore" as "receiveStoreId"'),
            DB::raw('mi."issueType" as "issueType"'),
            DB::raw('mi."issueTypeId" as "issueTypeId"'),
            DB::raw('mi."departmentId" as "issueDepartmentId"'),
            DB::raw('mi."projectId" as "issueProjectId"'),
            DB::raw('mi."vehicleId" as "issueVehicleId"'),
            DB::raw('mi."employeeId" as "issueEmployeeId"'),
            DB::raw('mi."flockId" as "issueFlockId"'),
            DB::raw('mi."issueNo" as "issueNo"'),
            DB::raw('sca."custodyType" as "custodyType"'),
            DB::raw('sca."custodyHolderId" as "custodyHolderId"'),
            DB::raw('sca."sectorId" as "custodySectorId"'),
            DB::raw('vr."vendorId" as "vendorReturnVendorId"'),
            DB::raw('vr."returnNo" as "vendorReturnNo"'),
            DB::raw('qe."entryNo" as "quarantineEntryNo"'),
            DB::raw('w."wastageNo" as "wastageNo"'),
            DB::raw('po."outputNo" as "productionOutputNo"'),
        ];
    }

    private function flowAggregateRows(array $filters, array $productIds)
    {
        $query = $this->ledgerQueryWithJoins('l');

        $query->whereIn('l.productId', $productIds);
        $this->applyLedgerFilters($query, $filters, 'l');

        $query->groupBy(
            'l.productId',
            'l.sectorId',
            'l.transactionType',
            'l.documentType',
            'l.documentId',
            'st.id',
            'sr.id',
            'mi.id',
            'sca.id',
            'vr.id',
            'qe.id',
            'w.id',
            'po.id'
        );

        return $query
            ->select('l.productId', 'l.sectorId', 'l.transactionType', 'l.documentType')
            ->addSelect($this->documentContextColumns('l'))
            ->selectRaw('COALESCE(SUM("l"."inQty"), 0) as "inQty"')
            ->selectRaw('COALESCE(SUM("l"."outQty"), 0) as "outQty"')
            ->selectRaw('COALESCE(SUM("l"."totalCost"), 0) as "value"')
            ->selectRaw('COUNT(*) as "movementCount"')
            ->selectRaw('MIN("l"."transactionDate") as "firstDate"')
            ->selectRaw('MAX("l"."transactionDate") as "lastDate"')
            ->get();
    }

    /**
     * Annotate sector nodes with the product set's current holdings.
     */
    private function attachCurrentHoldings(array &$nodes, array $productIds, array $filters): void
    {
        $sectorIds = [];
        foreach ($nodes as $node) {
            if ($node['type'] === 'sector' && !empty($node['sectorId'])) {
                $sectorIds[] = (int) $node['sectorId'];
            }
        }

        if (empty($sectorIds)) {
            return;
        }

        $holdings = DB::table('stocks')
            ->whereNull('deleted_at')
            ->whereIn('sectorId', $sectorIds)
            ->whereIn('productId', $productIds)
            ->when(!empty($filters['companyId']), fn ($query) => $query->where('companyId', $filters['companyId']))
            ->select('sectorId')
            ->selectRaw('COALESCE(SUM("quantity"), 0) as qty')
            ->selectRaw('COALESCE(SUM("totalValue"), 0) as value')
            ->groupBy('sectorId')
            ->get()
            ->keyBy('sectorId');

        foreach ($nodes as &$node) {
            if ($node['type'] !== 'sector' || empty($node['sectorId'])) {
                continue;
            }
            $row = $holdings->get((int) $node['sectorId']);
            $node['currentQty'] = $row ? (float) $row->qty : 0.0;
            $node['currentValue'] = $row ? (float) $row->value : 0.0;
        }
        unset($node);
    }

    private function buildTimeline(array $filters, array $productIds, array $lookups): array
    {
        $pointsQuery = DB::table('stock_ledgers as l')
            ->whereIn('l.productId', $productIds);
        $this->applyLedgerFilters($pointsQuery, $filters, 'l');

        $points = $pointsQuery
            ->select('l.productId', 'l.transactionDate')
            ->selectRaw('COALESCE(SUM("l"."inQty"), 0) as "inQty"')
            ->selectRaw('COALESCE(SUM("l"."outQty"), 0) as "outQty"')
            ->groupBy('l.productId', 'l.transactionDate')
            ->orderBy('l.transactionDate')
            ->get();

        $eventsQuery = $this->ledgerQueryWithJoins('l');
        $eventsQuery->whereIn('l.productId', $productIds);
        $this->applyLedgerFilters($eventsQuery, $filters, 'l');

        $events = $eventsQuery
            ->select('l.id', 'l.productId', 'l.sectorId', 'l.transactionDate', 'l.transactionType', 'l.documentType', 'l.documentId', 'l.inQty', 'l.outQty', 'l.referenceNo', 'l.vendorId', 'l.departmentId', 'l.projectId')
            ->addSelect($this->documentContextColumns('l'))
            ->orderByRaw('GREATEST("l"."inQty", "l"."outQty") DESC')
            ->limit(self::TIMELINE_EVENTS_PER_PRODUCT * count($productIds))
            ->get();

        $pointsByProduct = [];
        foreach ($points as $row) {
            $pointsByProduct[(int) $row->productId][] = [
                'date' => Carbon::parse($row->transactionDate)->toDateString(),
                'inQty' => (float) $row->inQty,
                'outQty' => (float) $row->outQty,
            ];
        }

        $eventsByProduct = [];
        foreach ($events as $row) {
            $productId = (int) $row->productId;
            if (count($eventsByProduct[$productId] ?? []) >= self::TIMELINE_EVENTS_PER_PRODUCT) {
                continue;
            }

            $context = (array) $row;
            $description = $this->describeMovementContext($context, $lookups);
            $counterparty = $description['counterparty']['label'] ?? null;

            $eventsByProduct[$productId][] = [
                'date' => Carbon::parse($row->transactionDate)->toDateString(),
                'type' => (string) $row->transactionType,
                'label' => ucwords(str_replace('_', ' ', (string) $row->transactionType)),
                'qty' => (float) $row->inQty > 0 ? (float) $row->inQty : (float) $row->outQty,
                'direction' => $description['direction'],
                'counterparty' => $counterparty,
                'referenceNo' => $row->referenceNo,
            ];
        }

        foreach ($eventsByProduct as &$productEvents) {
            usort($productEvents, fn ($a, $b) => strcmp($a['date'], $b['date']));
        }
        unset($productEvents);

        $timeline = [];
        foreach ($productIds as $productId) {
            $timeline[] = [
                'productId' => (int) $productId,
                'points' => $pointsByProduct[$productId] ?? [],
                'events' => $eventsByProduct[$productId] ?? [],
            ];
        }

        return $timeline;
    }

    // ------------------------------------------------------------------
    // Counterparty resolution
    // ------------------------------------------------------------------

    /**
     * Batch-load the documents referenced by a ledger row set, keyed by
     * documentType class name then document id. Avoids N+1 lookups.
     */
    private function loadDocumentsByType(array $documentTypes, $models): array
    {
        $documents = [];

        foreach ($documentTypes as $documentType) {
            $class = $this->resolveDocumentClass((string) $documentType);
            if ($class === null) {
                continue;
            }

            $ids = $models
                ->where('documentType', $documentType)
                ->pluck('documentId')
                ->filter()
                ->unique()
                ->values()
                ->all();

            if (empty($ids)) {
                continue;
            }

            $config = self::DOCUMENT_TABLES[$class];
            $documents[$documentType] = DB::table($config['table'])
                ->whereIn('id', $ids)
                ->select($config['columns'])
                ->get()
                ->keyBy('id');
        }

        return $documents;
    }

    private function resolveDocumentClass(string $documentType): ?string
    {
        if (isset(self::DOCUMENT_TABLES[$documentType])) {
            return $documentType;
        }

        $candidate = 'App\\Models\\' . $documentType;

        return isset(self::DOCUMENT_TABLES[$candidate]) ? $candidate : null;
    }

    private function contextFromLedgerModel(StockLedger $model, array $documents): array
    {
        $context = [
            'id' => $model->id,
            'transactionType' => (string) $model->transactionType,
            'sectorId' => (int) $model->sectorId,
            'documentType' => $model->documentType,
            'documentId' => $model->documentId,
            'vendorId' => $model->vendorId,
            'customerId' => $model->customerId,
            'departmentId' => $model->departmentId,
            'projectId' => $model->projectId,
            'inQty' => (float) $model->inQty,
            'outQty' => (float) $model->outQty,
        ];

        $document = $documents[$model->documentType][$model->documentId] ?? null;
        $class = $this->resolveDocumentClass((string) $model->documentType);

        $context['documentLabel'] = $document?->transferNo
            ?? $document?->grnNo
            ?? $document?->issueNo
            ?? $document?->entryNo
            ?? $document?->wastageNo
            ?? $document?->returnNo
            ?? $document?->outputNo
            ?? $document?->repairNo
            ?? $document?->workOrderNo
            ?? $document?->invoiceNo
            ?? null;

        if ($document === null || $class === null) {
            return $context;
        }

        if ($class === StockTransfer::class) {
            $context['transferToSectorId'] = $document->toSectorId;
            $context['transferFromSectorId'] = $document->fromSectorId;
        } elseif ($class === StockReceive::class) {
            $context['receiveFromSectorId'] = $document->transferFrom;
            $context['receiveStoreId'] = $document->receiveStore;
        } elseif ($class === MaterialIssue::class) {
            $context['issueType'] = $document->issueType;
            $context['issueTypeId'] = $document->issueTypeId;
            $context['issueDepartmentId'] = $document->departmentId;
            $context['issueProjectId'] = $document->projectId;
            $context['issueVehicleId'] = $document->vehicleId;
            $context['issueEmployeeId'] = $document->employeeId;
            $context['issueFlockId'] = $document->flockId;
        } elseif ($class === StockCustodyAssignment::class) {
            $context['custodyType'] = $document->custodyType;
            $context['custodyHolderId'] = $document->custodyHolderId;
            $context['custodySectorId'] = $document->sectorId;
        } elseif ($class === VendorReturn::class) {
            $context['vendorReturnVendorId'] = $document->vendorId;
        } elseif ($class === ProductionOutput::class) {
            $context['productionSectorId'] = $document->sectorId;
            $context['productionDestinationSectorId'] = $document->destinationSectorId;
        }

        return $context;
    }

    /**
     * Resolve the node types referenced by a row set into labels in bulk.
     */
    private function buildLookups(array $contexts): array
    {
        $sectorIds = [];
        $vendorIds = [];
        $customerIds = [];
        $departmentIds = [];
        $projectIds = [];
        $vehicleIds = [];
        $employeeIds = [];
        $flockIds = [];
        $userIds = [];

        foreach ($contexts as $context) {
            if (!is_array($context)) {
                continue;
            }

            $sectorIds[] = (int) ($context['sectorId'] ?? 0);
            $sectorIds[] = (int) ($context['transferToSectorId'] ?? 0);
            $sectorIds[] = (int) ($context['transferFromSectorId'] ?? 0);
            $sectorIds[] = (int) ($context['receiveFromSectorId'] ?? 0);
            $sectorIds[] = (int) ($context['receiveStoreId'] ?? 0);
            $sectorIds[] = (int) ($context['custodySectorId'] ?? 0);
            $sectorIds[] = (int) ($context['departmentId'] ?? 0);

            if (($context['issueType'] ?? null) === 'sector') {
                $sectorIds[] = (int) ($context['issueTypeId'] ?? 0);
            }

            $vendorIds[] = (int) ($context['vendorId'] ?? 0);
            $vendorIds[] = (int) ($context['vendorReturnVendorId'] ?? 0);
            $customerIds[] = (int) ($context['customerId'] ?? 0);
            $departmentIds[] = (int) ($context['issueDepartmentId'] ?? 0);
            $projectIds[] = (int) ($context['issueProjectId'] ?? 0);
            $projectIds[] = (int) ($context['projectId'] ?? 0);
            $vehicleIds[] = (int) ($context['issueVehicleId'] ?? 0);
            $employeeIds[] = (int) ($context['issueEmployeeId'] ?? 0);
            $flockIds[] = (int) ($context['issueFlockId'] ?? 0);

            if (in_array($context['custodyType'] ?? null, ['user', 'custody'], true)) {
                $userIds[] = (int) ($context['custodyHolderId'] ?? 0);
            }
            if (($context['custodyType'] ?? null) === 'employee') {
                $employeeIds[] = (int) ($context['custodyHolderId'] ?? 0);
            }
        }

        $ids = fn (array $values): array => array_values(array_filter(array_unique($values), fn ($id) => $id > 0));

        $vendors = [];
        $vendorIds = $ids($vendorIds);
        if ($vendorIds) {
            $vendors = DB::table('vendors')
                ->whereIn('id', $vendorIds)
                ->select('id', 'display_name', 'legal_name', 'vendor_code')
                ->get()
                ->mapWithKeys(fn ($row) => [$row->id => $row->display_name ?? $row->legal_name ?? ('Vendor #' . $row->id)])
                ->all();
        }

        $employees = [];
        $employeeIds = $ids($employeeIds);
        if ($employeeIds) {
            $employees = DB::table('employees')
                ->whereIn('id', $employeeIds)
                ->select('id', 'first_name', 'last_name')
                ->get()
                ->mapWithKeys(fn ($row) => [$row->id => trim(($row->first_name ?? '') . ' ' . ($row->last_name ?? '')) ?: ('Employee #' . $row->id)])
                ->all();
        }

        return [
            'sectors' => $this->pluckNames('sectors', $ids($sectorIds), 'name'),
            'vendors' => $vendors,
            'customers' => $this->pluckNames('customers', $ids($customerIds), 'name'),
            'departments' => $this->pluckNames('departments', $ids($departmentIds), 'name'),
            'projects' => $this->pluckNames('projects', $ids($projectIds), 'projectName'),
            'vehicles' => $this->pluckNames('vehicles', $ids($vehicleIds), 'vehicleNo'),
            'employees' => $employees,
            'flocks' => $this->pluckNames('flock_info', $ids($flockIds), 'flockName'),
            'users' => $this->pluckNames('users', $ids($userIds), 'name'),
        ];
    }

    private function pluckNames(string $table, array $ids, string $column): array
    {
        if (empty($ids)) {
            return [];
        }

        return DB::table($table)->whereIn('id', $ids)->pluck($column, 'id')->all();
    }

    private function sectorNode(?int $sectorId, array $lookups): ?array
    {
        $sectorId = (int) $sectorId;
        if ($sectorId <= 0) {
            return null;
        }

        return [
            'key' => 'sector:' . $sectorId,
            'type' => 'sector',
            'label' => $lookups['sectors'][$sectorId] ?? ('Sector #' . $sectorId),
            'sectorId' => $sectorId,
        ];
    }

    private function vendorNode(?int $vendorId, array $lookups): ?array
    {
        $vendorId = (int) $vendorId;
        if ($vendorId <= 0) {
            return null;
        }

        return [
            'key' => 'vendor:' . $vendorId,
            'type' => 'vendor',
            'label' => $lookups['vendors'][$vendorId] ?? ('Vendor #' . $vendorId),
        ];
    }

    private function holderNode(?string $custodyType, ?int $holderId, array $lookups): ?array
    {
        $holderId = (int) $holderId;
        if ($holderId <= 0) {
            return null;
        }

        switch (strtolower((string) $custodyType)) {
            case 'vehicle':
                return [
                    'key' => 'vehicle:' . $holderId,
                    'type' => 'vehicle',
                    'label' => $lookups['vehicles'][$holderId] ?? ('Vehicle #' . $holderId),
                ];
            case 'department':
                return [
                    'key' => 'department:' . $holderId,
                    'type' => 'department',
                    'label' => $lookups['departments'][$holderId] ?? ('Department #' . $holderId),
                ];
            case 'project':
                return [
                    'key' => 'project:' . $holderId,
                    'type' => 'project',
                    'label' => $lookups['projects'][$holderId] ?? ('Project #' . $holderId),
                ];
            case 'employee':
                return [
                    'key' => 'employee:' . $holderId,
                    'type' => 'employee',
                    'label' => $lookups['employees'][$holderId] ?? ('Employee #' . $holderId),
                ];
            case 'flock':
                return [
                    'key' => 'flock:' . $holderId,
                    'type' => 'flock',
                    'label' => $lookups['flocks'][$holderId] ?? ('Flock #' . $holderId),
                ];
            case 'sector':
                return $this->sectorNode($holderId, $lookups);
            case 'user':
            case 'custody':
                return [
                    'key' => 'user:' . $holderId,
                    'type' => 'employee',
                    'label' => $lookups['users'][$holderId] ?? ('User #' . $holderId),
                ];
        }

        return $this->systemNode('issued', $lookups);
    }

    private function issueRecipientNode(array $context, array $lookups): ?array
    {
        $issueType = strtolower((string) ($context['issueType'] ?? ''));
        $issueTypeId = isset($context['issueTypeId']) ? (int) $context['issueTypeId'] : 0;

        switch ($issueType) {
            case 'sector':
                return $this->sectorNode($issueTypeId ?: (int) $context['sectorId'], $lookups);
            case 'department':
                $id = (int) ($context['issueDepartmentId'] ?? $issueTypeId);
                return $id > 0 ? [
                    'key' => 'department:' . $id,
                    'type' => 'department',
                    'label' => $lookups['departments'][$id] ?? ('Department #' . $id),
                ] : null;
            case 'project':
                $id = (int) ($context['issueProjectId'] ?? $issueTypeId);
                return $id > 0 ? [
                    'key' => 'project:' . $id,
                    'type' => 'project',
                    'label' => $lookups['projects'][$id] ?? ('Project #' . $id),
                ] : null;
            case 'vehicle':
                return $this->holderNode('vehicle', (int) ($context['issueVehicleId'] ?? $issueTypeId), $lookups);
            case 'employee':
                return $this->holderNode('employee', (int) ($context['issueEmployeeId'] ?? $issueTypeId), $lookups);
            case 'flock':
                return $this->holderNode('flock', (int) ($context['issueFlockId'] ?? $issueTypeId), $lookups);
            case 'user':
                return $this->holderNode('user', $issueTypeId, $lookups);
        }

        $documentClass = $this->resolveDocumentClass((string) ($context['documentType'] ?? ''));
        if ($documentClass === WorkOrder::class) {
            return $this->systemNode('wip', $lookups);
        }
        if ($documentClass === RepairOrder::class) {
            return $this->systemNode('repair', $lookups);
        }

        return $this->systemNode('issued', $lookups);
    }

    private function systemNode(string $key, array $lookups): array
    {
        $definition = self::SYSTEM_NODES[$key] ?? ['label' => ucwords(str_replace('_', ' ', $key)), 'type' => 'other'];

        return [
            'key' => $key,
            'type' => $definition['type'],
            'label' => $definition['label'],
        ];
    }

    /**
     * Map one ledger row context to from/to nodes. This is the single place
     * that encodes what each transactionType means physically.
     */
    private function describeMovementContext(array $context, array $lookups): array
    {
        $type = (string) ($context['transactionType'] ?? '');
        $skip = ['skip' => true, 'direction' => null, 'from' => null, 'to' => null, 'counterparty' => null];

        if (in_array($type, self::NON_PHYSICAL_TYPES, true) || $type === '') {
            return $skip;
        }

        $sector = $this->sectorNode((int) ($context['sectorId'] ?? 0), $lookups);
        if ($sector === null) {
            return $skip;
        }

        $edge = function (string $direction, ?array $from, ?array $to) use ($skip): array {
            if ($from === null || $to === null) {
                return $skip;
            }

            $counterparty = $direction === 'in' ? $from : $to;

            return [
                'skip' => false,
                'direction' => $direction,
                'from' => $from,
                'to' => $to,
                'counterparty' => $counterparty,
            ];
        };

        $transferCounterpart = function () use ($context, $lookups): ?array {
            if (!empty($context['transferToSectorId']) && $context['transactionType'] === 'transfer_out') {
                return $this->sectorNode((int) $context['transferToSectorId'], $lookups);
            }
            if (!empty($context['transferFromSectorId'])) {
                return $this->sectorNode((int) $context['transferFromSectorId'], $lookups);
            }
            if (!empty($context['receiveFromSectorId'])) {
                return $this->sectorNode((int) $context['receiveFromSectorId'], $lookups);
            }
            if (!empty($context['receiveStoreId'])) {
                return $this->sectorNode((int) $context['receiveStoreId'], $lookups);
            }

            return null;
        };

        switch ($type) {
            case 'receive':
            case 'vendor_return_replacement_in':
                return $edge('in', $this->vendorNode((int) ($context['vendorReturnVendorId'] ?? $context['vendorId'] ?? 0), $lookups), $sector);

            case 'grn_adjust_in':
                return $edge('in', $this->vendorNode((int) ($context['vendorId'] ?? 0), $lookups), $sector);

            case 'grn_adjust_out':
                return $edge('out', $sector, $this->vendorNode((int) ($context['vendorId'] ?? 0), $lookups));

            case 'qc_failed_in':
                return $edge('out', $sector, $this->systemNode('qc_failed', $lookups));

            case 'qc_failed_out':
                return $edge('in', $this->systemNode('qc_failed', $lookups), $sector);

            case 'return_out':
                return $edge('out', $sector, $this->vendorNode((int) ($context['vendorReturnVendorId'] ?? $context['vendorId'] ?? 0), $lookups));

            case 'return_out_reversal':
                return $edge('in', $this->vendorNode((int) ($context['vendorReturnVendorId'] ?? $context['vendorId'] ?? 0), $lookups), $sector);

            case 'transfer_out':
                return $edge('out', $sector, $transferCounterpart());

            case 'transfer_in':
            case 'transfer_return_in':
                return $edge('in', $transferCounterpart(), $sector);

            case 'issue':
            case 'issue_used_in':
            case 'issue_reversal_out':
                return $edge('out', $sector, $this->issueRecipientNode($context, $lookups));

            case 'issue_reversal_in':
                return $edge('in', $this->issueRecipientNode($context, $lookups), $sector);

            case 'custody_out':
                return $edge('out', $sector, $this->holderNode($context['custodyType'] ?? null, $context['custodyHolderId'] ?? null, $lookups));

            case 'custody_in':
                if (!empty($context['custodySectorId']) && (int) $context['custodySectorId'] === (int) $context['sectorId']) {
                    return $skip;
                }
                return $edge('in', $this->holderNode($context['custodyType'] ?? null, $context['custodyHolderId'] ?? null, $lookups), $sector);

            case 'quarantine_in':
                return $edge('out', $sector, $this->systemNode('quarantine', $lookups));

            case 'quarantine_out':
                return $edge('in', $this->systemNode('quarantine', $lookups), $sector);

            case 'recheck_in':
                return $edge('in', $this->systemNode('repair', $lookups), $sector);

            case 'recheck_out':
                return $edge('out', $sector, $this->systemNode('repair', $lookups));

            case 'production_in':
                return $edge('in', $this->systemNode('production', $lookups), $sector);

            case 'production_out':
                return $edge('out', $sector, $this->systemNode('wip', $lookups));

            case 'wastage':
                return $edge('out', $sector, $this->systemNode('wastage', $lookups));

            case 'wastage_reversal':
                return $edge('in', $this->systemNode('wastage', $lookups), $sector);

            case 'disposal':
                return $edge('out', $sector, $this->systemNode('disposal', $lookups));

            case 'opening':
                return $edge('in', $this->systemNode('opening', $lookups), $sector);

            case 'adjustment_in':
                return $edge('in', $this->systemNode('adjustment', $lookups), $sector);

            case 'adjustment_out':
                return $edge('out', $sector, $this->systemNode('adjustment', $lookups));

            case 'return_in':
                $documentClass = $this->resolveDocumentClass((string) ($context['documentType'] ?? ''));

                if ($documentClass === Wastage::class) {
                    return $edge('in', $this->systemNode('wastage', $lookups), $sector);
                }
                if ($documentClass === RepairOrder::class) {
                    return $edge('in', $this->systemNode('repair', $lookups), $sector);
                }
                if ($documentClass === WorkOrder::class) {
                    return $edge('in', $this->systemNode('production', $lookups), $sector);
                }
                if ($documentClass === StockCustodyAssignment::class) {
                    return $edge('in', $this->holderNode($context['custodyType'] ?? null, $context['custodyHolderId'] ?? null, $lookups), $sector);
                }

                $department = $this->sectorNode((int) ($context['departmentId'] ?? 0), $lookups);
                if ($department !== null) {
                    return $edge('in', $department, $sector);
                }

                $projectId = (int) ($context['projectId'] ?? 0);
                if ($projectId > 0) {
                    return $edge('in', [
                        'key' => 'project:' . $projectId,
                        'type' => 'project',
                        'label' => $lookups['projects'][$projectId] ?? ('Project #' . $projectId),
                    ], $sector);
                }

                return $skip;
        }

        return $skip;
    }
}
