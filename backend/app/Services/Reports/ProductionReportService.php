<?php

namespace App\Services\Reports;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Production reports (Feed / Other).
 *
 * Tabs
 *   register               Production register, one row per output
 *   work_orders            Work order summary, planned vs produced vs cost
 *   material_consumption   Raw material, one row per work order item (detail or grouped)
 *   material_batches       FIFO batch layers consumed by each output
 *   extra_material         Items added to a work order beyond the BOM
 *   labour_cost            Labour per output (detail or grouped)
 *   cost_analysis          Standard vs actual cost (detail or grouped)
 *   yield_loss             Good / reject / rework, wastage and by-products
 *   exceptions             Cancelled / reversed outputs, cancelled work orders, rejected qty
 *
 * Common filters: companyId, sectorId, destinationSectorId, productId, fromDate, toDate,
 *   productionGroup (feed|other|all), categoryId, productIds (csv, from sub-category), status, labourId, labourSearch, materialId, materialSearch,
 *   exceptionType, groupBy, revealSecretNames.
 *
 * Every response: rows, summary {tab, rowCount, cards, ...}, columns (key/label/type), filters.
 */
class ProductionReportService
{
    private const TABS = [
        'register',
        'work_orders',
        'material_consumption',
        'material_batches',
        'extra_material',
        'labour_cost',
        'cost_analysis',
        'yield_loss',
        'exceptions',
    ];

    public function generate(string $tab, array $filters): array
    {
        if (! in_array($tab, self::TABS, true)) {
            throw new InvalidArgumentException("Unsupported production report tab: {$tab}");
        }

        $filters = $this->normalizeFilters($filters);
        $this->currentRevealFlag = (bool) $filters['revealSecretNames'];

        $result = match ($tab) {
            'register' => $this->register($filters),
            'work_orders' => $this->workOrders($filters),
            'material_consumption' => $this->materialConsumption($filters),
            'material_batches' => $this->materialBatches($filters),
            'extra_material' => $this->extraMaterial($filters),
            'labour_cost' => $this->labourCost($filters),
            'cost_analysis' => $this->costAnalysis($filters),
            'yield_loss' => $this->yieldLoss($filters),
            'exceptions' => $this->exceptions($filters),
        };

        $rows = $result['rows'];

        return [
            'rows' => $rows,
            'summary' => array_merge([
                'tab' => $tab,
                'rowCount' => count($rows),
                'truncated' => ! ($result['grouped'] ?? false) && count($rows) >= $this->rowLimit(),
                'grouped' => $result['grouped'] ?? false,
                'cards' => $result['cards'] ?? [],
                'totals' => $this->totals($rows, $result['columns'], $tab),
            ], $result['extra'] ?? []),
            'columns' => $result['columns'],
            'filters' => $filters,
        ];
    }

    // ------------------------------------------------------------------ tabs

    private function register(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_register'), $f, ['date' => 'outputDate', 'dest' => 'destinationSectorId']);

        // Totals only make sense for posted outputs, so posted is the default.
        $status = $f['status'] ?: 'posted';
        if ($status !== 'all') {
            $q->where('status', $status);
        }

        $rows = $this->limit($q->orderByDesc('outputDate')->orderByDesc('id'))->get()
            ->map(function ($r) {
                $r = (array) $r;
                $r['qcLabel'] = $r['qcStatus'] ?: ($r['requiresQc'] ? 'Pending' : 'Not required');
                $good = (float) $r['goodQty'];
                $r['costPerUnit'] = $good > 0 ? round((float) $r['totalCost'] / $good, 2) : 0;
                // Saved labourCost on a labour bill is a per-unit rate; show the total bill.
                // Overhead is saved per unit, like labour: show the total (rate x good quantity).
                $r['overheadTotal'] = round((float) $r['overheadCost'] * $good, 2);
                $r['labourTotal'] = ! empty($r['isLabourBill'])
                    ? round((float) $r['labourCost'] * $good, 2)
                    : round((float) $r['labourCost'], 2);

                return $this->decorate($r);
            });

        $posted = $rows->where('status', 'posted');
        $good = (float) $posted->sum('goodQty');
        $cost = (float) $posted->sum('totalCost');

        return [
            'rows' => $this->cast($rows, self::REGISTER_COLS),
            'columns' => self::REGISTER_COLS,
            'cards' => [
                $this->card('outputs', 'Outputs posted', $posted->count(), 'number'),
                $this->card('goodQty', 'Good quantity', $good, 'qty'),
                $this->card('rejectQty', 'Rejected quantity', (float) $posted->sum('rejectQty'), 'qty'),
                $this->card('totalCost', 'Total production cost', $cost, 'money'),
                $this->card('costPerUnit', 'Average cost per unit', $good > 0 ? round($cost / $good, 2) : 0, 'money'),
            ],
        ];
    }

    private function workOrders(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_work_orders'), $f, ['date' => 'plannedStartDate', 'product' => 'productId']);
        if ($f['status']) {
            $q->where('status', $f['status']);
        }

        $rows = $this->limit($q->orderByDesc('workOrderId'))->get()->map(fn ($r) => $this->decorate((array) $r));

        $planned = (float) $rows->sum('plannedQty');
        $done = (float) $rows->sum('completedQty');

        return [
            'rows' => $this->cast($rows, self::WORK_ORDER_COLS),
            'columns' => self::WORK_ORDER_COLS,
            'cards' => [
                $this->card('workOrders', 'Work orders', $rows->count(), 'number'),
                $this->card('planned', 'Planned quantity', $planned, 'qty'),
                $this->card('completed', 'Completed quantity', $done, 'qty'),
                $this->card('progress', 'Overall progress', $planned > 0 ? round($done / $planned * 100, 1) : 0, 'percent'),
                $this->card('delayed', 'Running late', $rows->where('delayDays', '>', 0)->count(), 'number'),
            ],
        ];
    }

    private function materialConsumption(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_material_items'), $f, [
            'date' => 'workOrderDate',
            'product' => 'productId',
        ]);
        $this->materialFilters($q, $f);
        if ($f['status']) {
            $q->where('workOrderStatus', $f['status']);
        }

        if ($f['groupBy']) {
            $def = $this->materialGroups()[$f['groupBy']] ?? null;
            if (! $def) {
                throw new InvalidArgumentException('Unsupported group by: ' . $f['groupBy']);
            }
            $rows = $this->grouped($q, $def)->get()->map(fn ($r) => $this->decorate((array) $r));

            return [
                'rows' => $this->cast($rows, $def['columns']),
                'columns' => $def['columns'],
                'grouped' => true,
                'cards' => [
                    $this->card('groups', 'Groups', $rows->count(), 'number'),
                    $this->card('consumedCost', 'Material consumed', (float) $rows->sum('consumedCost'), 'money'),
                    $this->card('returnedCost', 'Returned unused', (float) $rows->sum('returnedCost'), 'money'),
                ],
            ];
        }

        $rows = $this->limit($q->orderByDesc('workOrderDate')->orderByDesc('itemId'))->get()
            ->map(fn ($r) => $this->decorate((array) $r));

        return [
            'rows' => $this->cast($rows, self::MATERIAL_COLS),
            'columns' => self::MATERIAL_COLS,
            'cards' => [
                $this->card('lines', 'Material lines', $rows->count(), 'number'),
                $this->card('consumedCost', 'Material consumed', (float) $rows->sum('consumedCost'), 'money'),
                $this->card('returnedCost', 'Returned unused', (float) $rows->sum('returnedCost'), 'money'),
                $this->card('varianceCost', 'Cost over / (under) BOM', (float) $rows->sum('varianceCost'), 'money'),
            ],
        ];
    }

    private function materialBatches(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_material_batches'), $f, ['date' => 'outputDate', 'product' => 'productId']);
        $this->materialFilters($q, $f);
        if ($f['status']) {
            $q->where('outputStatus', $f['status']);
        } else {
            $q->where('outputStatus', 'posted');
        }

        $rows = $this->limit($q->orderByDesc('outputDate')->orderByDesc('movementId'))->get()
            ->map(fn ($r) => $this->decorate((array) $r));

        return [
            'rows' => $this->cast($rows, self::BATCH_COLS),
            'columns' => self::BATCH_COLS,
            'cards' => [
                $this->card('layers', 'Batch lines', $rows->count(), 'number'),
                $this->card('cost', 'Material cost', (float) $rows->sum('cost'), 'money'),
            ],
        ];
    }

    private function extraMaterial(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_material_items'), $f, ['date' => 'workOrderDate', 'product' => 'productId'])
            ->where('isExtraItem', true);
        $this->materialFilters($q, $f);

        if ($f['groupBy']) {
            $def = $this->extraGroups()[$f['groupBy']] ?? null;
            if (! $def) {
                throw new InvalidArgumentException('Unsupported group by: ' . $f['groupBy']);
            }
            $rows = $this->grouped($q, $def)->get()->map(fn ($r) => $this->decorate((array) $r));

            return [
                'rows' => $this->cast($rows, $def['columns']),
                'columns' => $def['columns'],
                'grouped' => true,
                'cards' => [
                    $this->card('groups', 'Groups', $rows->count(), 'number'),
                    $this->card('issuedCost', 'Extra material cost', (float) $rows->sum('issuedCost'), 'money'),
                ],
            ];
        }

        $rows = $this->limit($q->orderByDesc('addedOn'))->get()->map(function ($r) {
            $r = (array) $r;
            $batchCost = (float) $r['workOrderActualMaterialCost'];
            $r['shareOfWorkOrderPercent'] = $batchCost > 0 ? round((float) $r['issuedCost'] / $batchCost * 100, 2) : 0;

            return $this->decorate($r);
        });

        return [
            'rows' => $this->cast($rows, self::EXTRA_COLS),
            'columns' => self::EXTRA_COLS,
            'cards' => [
                $this->card('lines', 'Extra material lines', $rows->count(), 'number'),
                $this->card('workOrders', 'Work orders affected', $rows->pluck('workOrderId')->unique()->count(), 'number'),
                $this->card('issuedCost', 'Extra material cost', (float) $rows->sum('issuedCost'), 'money'),
            ],
        ];
    }

    private function labourCost(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_register'), $f, ['date' => 'outputDate', 'dest' => 'destinationSectorId'])
            ->where('isLabourBill', true)
            ->where('status', $f['status'] ?: 'posted');

        if ($f['labourId']) {
            $q->where('labourId', $f['labourId']);
        }
        if ($f['labourSearch']) {
            $q->where('labourName', 'ilike', '%' . $f['labourSearch'] . '%');
        }

        $amount = $this->labourIsRate()
            ? '"labourCost" * "goodQty"'
            : '"labourCost"';

        if ($f['groupBy']) {
            $def = $this->labourGroups($amount)[$f['groupBy']] ?? null;
            if (! $def) {
                throw new InvalidArgumentException('Unsupported group by: ' . $f['groupBy']);
            }
            $rows = $this->grouped($q, $def)->get()->map(function ($r) {
                return (array) $r;
            });

            return [
                'rows' => $this->cast($rows, $def['columns']),
                'columns' => $def['columns'],
                'grouped' => true,
                'cards' => $this->labourCards($rows),
                'extra' => ['labourCostBasis' => $this->labourBasis()],
            ];
        }

        $rows = $this->limit($q->orderByDesc('outputDate')->orderByDesc('id'))->get()->map(function ($r) {
            $r = (array) $r;
            $good = (float) $r['goodQty'];
            $r['labourAmount'] = $this->labourIsRate() ? round((float) $r['labourCost'] * $good, 2) : round((float) $r['labourCost'], 2);

            return $this->decorate($r);
        });

        return [
            'rows' => $this->cast($rows, self::LABOUR_COLS),
            'columns' => self::LABOUR_COLS,
            'cards' => $this->labourCards($rows),
            'extra' => ['labourCostBasis' => $this->labourBasis()],
        ];
    }

    private function costAnalysis(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_work_orders'), $f, ['date' => 'plannedStartDate', 'product' => 'productId'])
            ->where('completedQty', '>', 0);

        if ($f['status']) {
            $q->where('status', $f['status']);
        } else {
            $q->where('status', '!=', 'cancelled');
        }

        if ($f['groupBy']) {
            $def = $this->costGroups()[$f['groupBy']] ?? null;
            if (! $def) {
                throw new InvalidArgumentException('Unsupported group by: ' . $f['groupBy']);
            }
            $rows = $this->grouped($q, $def)->get()->map(fn ($r) => $this->costRatios((array) $r));
            $cols = $def['columns'];
        } else {
            $rows = $this->limit($q->orderByDesc('workOrderId'))->get()
                ->map(fn ($r) => $this->costRatios($this->decorate((array) $r)));
            $cols = self::COST_COLS;
        }

        $std = (float) $rows->sum('standardTotalCost');
        $act = (float) $rows->sum('totalActualCost');

        return [
            'rows' => $this->cast($rows, $cols),
            'columns' => $cols,
            'grouped' => (bool) $f['groupBy'],
            'cards' => [
                $this->card('standard', 'Standard cost', $std, 'money'),
                $this->card('actual', 'Actual cost', $act, 'money'),
                $this->card('variance', 'Over / (under) standard', $act - $std, 'money'),
                $this->card('variancePercent', 'Variance %', $std > 0 ? round(($act - $std) / $std * 100, 2) : 0, 'percent'),
            ],
            'extra' => ['topCostDrivers' => $this->topCostDrivers($f)],
        ];
    }

    private function yieldLoss(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_yield_loss'), $f, ['date' => 'workOrderDate'])
            ->where('status', '!=', 'cancelled');
        if ($f['status']) {
            $q->where('status', $f['status']);
        }

        $rows = $this->limit($q->orderByDesc('workOrderId'))->get()->map(fn ($r) => $this->decorate((array) $r));

        $good = (float) $rows->sum('completedQty');
        $rej = (float) $rows->sum('rejectedQty');
        $rew = (float) $rows->sum('reworkedQty');
        $total = $good + $rej + $rew;

        return [
            'rows' => $this->cast($rows, self::YIELD_COLS),
            'columns' => self::YIELD_COLS,
            'cards' => [
                $this->card('yield', 'Yield', $total > 0 ? round($good / $total * 100, 2) : 0, 'percent'),
                $this->card('reject', 'Reject rate', $total > 0 ? round($rej / $total * 100, 2) : 0, 'percent'),
                $this->card('wastage', 'Wastage value', (float) $rows->sum('wastageValue'), 'money'),
                $this->card('byproduct', 'By-product value', (float) $rows->sum('byproductValue'), 'money'),
            ],
        ];
    }

    private function exceptions(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_exceptions'), $f, ['date' => 'documentDate', 'dest' => null]);

        if ($f['exceptionType'] && $f['exceptionType'] !== 'all') {
            $types = [
                'cancelled_output' => 'Cancelled output',
                'reversed_output' => 'Reversed output',
                'cancelled_work_order' => 'Cancelled work order',
                'rejected_quantity' => 'Rejected quantity',
            ];
            if (! isset($types[$f['exceptionType']])) {
                throw new InvalidArgumentException('Unsupported exception type: ' . $f['exceptionType']);
            }
            $q->where('exceptionType', $types[$f['exceptionType']]);
        }

        $rows = $this->limit($q->orderByDesc('documentDate')->orderByDesc('actionAt'))->get()
            ->map(fn ($r) => $this->decorate((array) $r));

        $byType = fn (string $t) => $rows->where('exceptionType', $t)->count();

        return [
            'rows' => $this->cast($rows, self::EXCEPTION_COLS),
            'columns' => self::EXCEPTION_COLS,
            'cards' => [
                $this->card('cancelledOutputs', 'Cancelled outputs', $byType('Cancelled output'), 'number'),
                $this->card('reversedOutputs', 'Reversed outputs', $byType('Reversed output'), 'number'),
                $this->card('cancelledWos', 'Cancelled work orders', $byType('Cancelled work order'), 'number'),
                $this->card('rejected', 'Rejected quantity lines', $byType('Rejected quantity'), 'number'),
                $this->card('costImpact', 'Total cost impact', (float) $rows->sum('costImpact'), 'money'),
            ],
        ];
    }

    // ------------------------------------------------------- shared helpers

    private function normalizeFilters(array $f): array
    {
        $group = strtolower((string) ($f['productionGroup'] ?? 'all'));

        return array_merge($f, [
            'companyId' => ! empty($f['companyId']) ? (int) $f['companyId'] : null,
            'sectorId' => ! empty($f['sectorId']) ? (int) $f['sectorId'] : null,
            'destinationSectorId' => ! empty($f['destinationSectorId']) ? (int) $f['destinationSectorId'] : null,
            'productId' => ! empty($f['productId']) ? (int) $f['productId'] : null,
            'categoryId' => ! empty($f['categoryId']) ? (int) $f['categoryId'] : null,
            // Product ids resolved from the Category / Sub-category filters (array or comma list).
            'productIds' => array_values(array_filter(array_map(
                'intval',
                is_array($f['productIds'] ?? null) ? $f['productIds'] : explode(',', (string) ($f['productIds'] ?? ''))
            ))),
            'fromDate' => $f['fromDate'] ?? null,
            'toDate' => $f['toDate'] ?? null,
            'productionGroup' => in_array($group, ['feed', 'other'], true) ? $group : 'all',
            'status' => isset($f['status']) ? strtolower(trim((string) $f['status'])) : '',
            'labourId' => ! empty($f['labourId']) ? (int) $f['labourId'] : null,
            'labourSearch' => trim((string) ($f['labourSearch'] ?? '')),
            'materialId' => ! empty($f['materialId']) ? (int) $f['materialId'] : null,
            'materialSearch' => trim((string) ($f['materialSearch'] ?? '')),
            'exceptionType' => $f['exceptionType'] ?? null,
            'groupBy' => $f['groupBy'] ?? null,
            'revealSecretNames' => filter_var($f['revealSecretNames'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]);
    }

    /** Company / sector / product / group / date scoping shared by every view. */
    private function scope(Builder $q, array $f, array $o = []): Builder
    {
        $o = array_merge(['date' => null, 'product' => 'productId', 'category' => 'productCategoryId', 'dest' => null], $o);

        if ($f['companyId']) {
            $q->where('companyId', $f['companyId']);
        }
        if ($f['sectorId']) {
            $q->where('sectorId', $f['sectorId']);
        }
        if ($f['destinationSectorId'] && $o['dest']) {
            $q->where($o['dest'], $f['destinationSectorId']);
        }
        if ($f['categoryId']) {
            $q->where($o['category'], $f['categoryId']);
        }
        if ($f['productId']) {
            $q->where($o['product'], $f['productId']);
        } elseif ($f['productIds']) {
            $q->whereIn($o['product'], $f['productIds']);
        }
        if ($o['date'] && $f['fromDate']) {
            $q->whereDate($o['date'], '>=', $f['fromDate']);
        }
        if ($o['date'] && $f['toDate']) {
            $q->whereDate($o['date'], '<=', $f['toDate']);
        }

        $feedIds = $this->feedCategoryIds();
        if ($f['productionGroup'] === 'feed') {
            $q->whereIn($o['category'], $feedIds);
        } elseif ($f['productionGroup'] === 'other') {
            $q->where(fn ($w) => $w->whereNull($o['category'])->orWhereNotIn($o['category'], $feedIds));
        }

        return $q;
    }

    private function materialFilters(Builder $q, array $f): void
    {
        if ($f['materialId']) {
            $q->where('materialId', $f['materialId']);
        }
        if ($f['materialSearch']) {
            $q->where('materialName', 'ilike', '%' . $f['materialSearch'] . '%');
        }
    }

    private function limit(Builder $q): Builder
    {
        return $q->limit($this->rowLimit());
    }

    private function rowLimit(): int
    {
        return (int) config('production_reports.row_limit', 2000);
    }

    private function feedCategoryIds(): array
    {
        return array_map('intval', (array) config('production_reports.feed_category_ids', [15, 17]));
    }

    private function labourIsRate(): bool
    {
        // Saved labourCost is a per-unit rate: amount = rate x good quantity.
        return true;
    }

    private function labourBasis(): string
    {
        return $this->labourIsRate() ? 'rate_per_unit' : 'total';
    }

    /** Adds the Feed / Other label and hides secret product names unless allowed. */
    private function decorate(array $r): array
    {
        if (array_key_exists('productCategoryId', $r)) {
            $r['productionGroup'] = in_array((int) $r['productCategoryId'], $this->feedCategoryIds(), true) ? 'Feed' : 'Other';
        }
        if (isset($r['status'])) {
            $r['statusLabel'] = ucwords(str_replace('_', ' ', (string) $r['status']));
        }
        if (isset($r['workOrderStatus'])) {
            $r['statusLabel'] = ucwords(str_replace('_', ' ', (string) $r['workOrderStatus']));
        }

        return $this->maskNames($r);
    }

    private function maskNames(array $r): array
    {
        $mask = config('production_reports.mask_secret_names', true);
        $reveal = (bool) ($this->currentRevealFlag ?? false);

        foreach (['product', 'material'] as $prefix) {
            $flag = $prefix . 'IsSecretCode';
            $code = $prefix . 'SecretCode';
            $name = $prefix . 'Name';

            if (array_key_exists($flag, $r)) {
                if ($mask && ! $reveal && filter_var($r[$flag], FILTER_VALIDATE_BOOLEAN) && ! empty($r[$code])) {
                    $r[$name] = $r[$code];
                }
                unset($r[$flag], $r[$code]);
            }
        }

        return $r;
    }

    /** Set per request in generate(); read in maskNames(). */
    private ?bool $currentRevealFlag = null;

    private function cast(Collection $rows, array $columns): array
    {
        $numeric = collect($columns)
            ->whereIn('type', ['money', 'qty', 'percent', 'number'])
            ->pluck('key')
            ->all();

        return $rows->map(function (array $r) use ($numeric) {
            foreach ($numeric as $key) {
                if (isset($r[$key]) && is_numeric($r[$key])) {
                    $r[$key] = round((float) $r[$key], 4);
                }
            }

            return $r;
        })->values()->all();
    }

    /**
     * Footer totals for the returned rows: one entry per summable column.
     * Only money and qty columns are summed. Percent columns and per-unit
     * rates are left out because adding them up gives a meaningless number.
     * Quantities are summed as-is, so a mix of units (kg and bags) in one
     * report adds together without conversion.
     */
    private function totals(array $rows, array $columns, string $tab): array
    {
        $skip = ['unitCost', 'costPerUnit', 'labourPerUnit', 'standardCostPerUnit', 'actualCostPerUnit'];
        if ($tab === 'labour_cost') {
            $skip[] = 'labourCost'; // saved rate per unit; labourAmount is the bill
        }

        $totals = [];
        foreach ($columns as $col) {
            if (! in_array($col['type'], ['money', 'qty'], true) || in_array($col['key'], $skip, true)) {
                continue;
            }
            $sum = 0.0;
            foreach ($rows as $r) {
                $sum += (float) (((array) $r)[$col['key']] ?? 0);
            }
            $totals[$col['key']] = round($sum, 2);
        }

        return $totals;
    }

    private function card(string $key, string $label, $value, string $type): array
    {
        return ['key' => $key, 'label' => $label, 'value' => $value, 'type' => $type];
    }

    private function labourCards(Collection $rows): array
    {
        $good = (float) $rows->sum('goodQty');
        $amount = (float) $rows->sum('labourAmount');

        return [
            $this->card('outputs', 'Outputs with labour', (int) ($rows->sum('outputs') ?: $rows->count()), 'number'),
            $this->card('labourAmount', 'Labour amount', $amount, 'money'),
            $this->card('goodQty', 'Good quantity', $good, 'qty'),
        ];
    }

    private function costRatios(array $r): array
    {
        $std = (float) ($r['standardTotalCost'] ?? 0);
        $act = (float) ($r['totalActualCost'] ?? 0);
        $planned = (float) ($r['plannedQty'] ?? 0);
        $done = (float) ($r['completedQty'] ?? 0);

        $r['totalVariance'] = round($act - $std, 2);
        $r['variancePercent'] = $std > 0 ? round(($act - $std) / $std * 100, 2) : 0;
        $r['standardCostPerUnit'] = $planned > 0 ? round($std / $planned, 2) : 0;
        $r['actualCostPerUnit'] = $done > 0 ? round($act / $done, 2) : 0;

        return $r;
    }

    /** Five biggest materials by consumed cost for the same scope, with share of the total. */
    private function topCostDrivers(array $f): array
    {
        $q = $this->scope(DB::table('vw_production_material_items'), $f, ['date' => 'workOrderDate', 'product' => 'productId'])
            ->where('workOrderStatus', '!=', 'cancelled');

        $rows = $q->select([
                'materialName',
                DB::raw('BOOL_OR("materialIsSecretCode") AS "materialIsSecretCode"'),
                DB::raw('MAX("materialSecretCode") AS "materialSecretCode"'),
                DB::raw('SUM("consumedCost") AS "cost"'),
            ])
            ->groupBy('materialId', 'materialName')
            ->orderByRaw('SUM("consumedCost") DESC')
            ->limit(5)
            ->get();

        $total = (float) $this->scope(DB::table('vw_production_material_items'), $f, ['date' => 'workOrderDate', 'product' => 'productId'])
            ->where('workOrderStatus', '!=', 'cancelled')
            ->sum('consumedCost');

        return $rows->map(function ($r) use ($total) {
            $r = $this->maskNames((array) $r);

            return [
                'materialName' => $r['materialName'],
                'cost' => round((float) $r['cost'], 2),
                'sharePercent' => $total > 0 ? round((float) $r['cost'] / $total * 100, 1) : 0,
            ];
        })->all();
    }

    // --------------------------------------------------- grouped query maps

    /** Applies a whitelisted group definition. Never accepts raw column names from the request. */
    private function grouped(Builder $q, array $def): Builder
    {
        $select = [];
        foreach ($def['select'] as $alias => $expr) {
            $select[] = DB::raw($expr . ' AS "' . $alias . '"');
        }

        return $q->select($select)->groupByRaw(implode(', ', $def['group']))->orderByRaw($def['order']);
    }

    private function materialGroups(): array
    {
        $costs = [
            'consumedCost' => 'SUM("consumedCost")',
            'issuedCost' => 'SUM("issuedCost")',
            'returnedCost' => 'SUM("returnedCost")',
            'varianceCost' => 'SUM("varianceCost")',
            'workOrders' => 'COUNT(DISTINCT "workOrderId")',
        ];
        $costCols = [
            self::c('workOrders', 'Work Orders', 'number'),
            self::c('issuedCost', 'Cost Issued', 'money'),
            self::c('consumedCost', 'Cost Consumed', 'money'),
            self::c('returnedCost', 'Returned Unused', 'money'),
            self::c('varianceCost', 'Over / (Under) BOM', 'money'),
        ];
        // Quantities only make sense when the group is a single material (one unit).
        $qty = [
            'requiredQty' => 'SUM("requiredQty")',
            'issuedQty' => 'SUM("issuedQty")',
            'consumedQty' => 'SUM("consumedQty")',
            'returnedQty' => 'SUM("returnedQty")',
        ];
        $qtyCols = [
            self::c('requiredQty', 'Required', 'qty'),
            self::c('issuedQty', 'Issued', 'qty'),
            self::c('consumedQty', 'Consumed', 'qty'),
            self::c('returnedQty', 'Returned', 'qty'),
        ];

        return [
            'material' => [
                'select' => array_merge([
                    'materialName' => 'MAX("materialName")',
                    'materialIsSecretCode' => 'BOOL_OR("materialIsSecretCode")',
                    'materialSecretCode' => 'MAX("materialSecretCode")',
                    'materialCategoryName' => 'MAX("materialCategoryName")',
                    'uomName' => 'MAX("uomName")',
                ], $qty, $costs),
                'group' => ['"materialId"'],
                'order' => 'SUM("consumedCost") DESC',
                'columns' => array_merge([
                    self::c('materialName', 'Material'),
                    self::c('materialCategoryName', 'Ingredient Class'),
                    self::c('uomName', 'Unit'),
                ], $qtyCols, $costCols),
            ],
            'product' => [
                'select' => array_merge(['productName' => 'MAX("productName")'], $costs),
                'group' => ['"productId"'],
                'order' => 'SUM("consumedCost") DESC',
                'columns' => array_merge([self::c('productName', 'Finished Product')], $costCols),
            ],
            'work_order' => [
                'select' => array_merge(['workOrderNo' => 'MAX("workOrderNo")', 'productName' => 'MAX("productName")'], $costs),
                'group' => ['"workOrderId"'],
                'order' => 'MAX("workOrderId") DESC',
                'columns' => array_merge([self::c('workOrderNo', 'Work Order'), self::c('productName', 'Finished Product')], $costCols),
            ],
            'sector' => [
                'select' => array_merge(['sectorName' => 'MAX("sectorName")'], $costs),
                'group' => ['"sectorId"'],
                'order' => 'SUM("consumedCost") DESC',
                'columns' => array_merge([self::c('sectorName', 'Sector')], $costCols),
            ],
            'month' => [
                'select' => array_merge(['month' => 'TO_CHAR("workOrderDate", \'YYYY-MM\')'], $costs),
                'group' => ['TO_CHAR("workOrderDate", \'YYYY-MM\')'],
                'order' => 'TO_CHAR("workOrderDate", \'YYYY-MM\') DESC',
                'columns' => array_merge([self::c('month', 'Month')], $costCols),
            ],
        ];
    }

    private function extraGroups(): array
    {
        $agg = [
            'lines' => 'COUNT(*)',
            'issuedCost' => 'SUM("issuedCost")',
        ];
        $cols = [self::c('lines', 'Extra Lines', 'number'), self::c('issuedCost', 'Extra Material Cost', 'money')];

        return [
            'work_order' => [
                'select' => array_merge(['workOrderNo' => 'MAX("workOrderNo")', 'productName' => 'MAX("productName")'], $agg),
                'group' => ['"workOrderId"'],
                'order' => 'SUM("issuedCost") DESC',
                'columns' => array_merge([self::c('workOrderNo', 'Work Order'), self::c('productName', 'Finished Product')], $cols),
            ],
            'material' => [
                'select' => array_merge([
                    'materialName' => 'MAX("materialName")',
                    'materialIsSecretCode' => 'BOOL_OR("materialIsSecretCode")',
                    'materialSecretCode' => 'MAX("materialSecretCode")',
                ], $agg),
                'group' => ['"materialId"'],
                'order' => 'SUM("issuedCost") DESC',
                'columns' => array_merge([self::c('materialName', 'Material')], $cols),
            ],
            'user' => [
                'select' => array_merge(['extraItemAddedByName' => 'MAX("extraItemAddedByName")'], $agg),
                'group' => ['COALESCE("extraItemAddedByName", \'Unknown\')'],
                'order' => 'SUM("issuedCost") DESC',
                'columns' => array_merge([self::c('extraItemAddedByName', 'Added By')], $cols),
            ],
        ];
    }

    private function labourGroups(string $amount): array
    {
        $agg = [
            'outputs' => 'COUNT(*)',
            'goodQty' => 'SUM("goodQty")',
            'labourAmount' => "SUM({$amount})",
        ];
        $cols = [
            self::c('outputs', 'Outputs', 'number'),
            self::c('goodQty', 'Good Quantity', 'qty'),
            self::c('labourAmount', 'Labour Amount', 'money'),
        ];

        return [
            'labour' => [
                'select' => array_merge(['labourName' => 'COALESCE(MAX("labourName"), \'Labour #\' || "labourId")'], $agg),
                'group' => ['"labourId"'],
                'order' => "SUM({$amount}) DESC",
                'columns' => array_merge([self::c('labourName', 'Labour')], $cols),
            ],
            'product' => [
                'select' => array_merge(['productName' => 'MAX("productName")'], $agg),
                'group' => ['"productId"'],
                'order' => "SUM({$amount}) DESC",
                'columns' => array_merge([self::c('productName', 'Finished Product')], $cols),
            ],
            'month' => [
                'select' => array_merge(['month' => 'TO_CHAR("outputDate", \'YYYY-MM\')'], $agg),
                'group' => ['TO_CHAR("outputDate", \'YYYY-MM\')'],
                'order' => 'TO_CHAR("outputDate", \'YYYY-MM\') DESC',
                'columns' => array_merge([self::c('month', 'Month')], $cols),
            ],
        ];
    }

    private function costGroups(): array
    {
        $agg = [
            'plannedQty' => 'SUM("plannedQty")',
            'completedQty' => 'SUM("completedQty")',
            'standardMaterialCost' => 'SUM("standardMaterialCost")',
            'actualMaterialCost' => 'SUM("actualMaterialCost")',
            'materialVariance' => 'SUM("materialVariance")',
            'actualLaborCost' => 'SUM(COALESCE("actualLaborCost", 0))',
            'actualOverheadCost' => 'SUM(COALESCE("actualOverheadCost", 0))',
            'standardTotalCost' => 'SUM("standardTotalCost")',
            'totalActualCost' => 'SUM("totalActualCost")',
        ];
        $cols = [
            self::c('plannedQty', 'Planned Qty', 'qty'),
            self::c('completedQty', 'Produced Qty', 'qty'),
            self::c('standardMaterialCost', 'Standard Material', 'money'),
            self::c('actualMaterialCost', 'Actual Material', 'money'),
            self::c('materialVariance', 'Material Over / (Under)', 'money'),
            self::c('actualLaborCost', 'Actual Labour', 'money'),
            self::c('actualOverheadCost', 'Actual Overhead', 'money'),
            self::c('standardTotalCost', 'Standard Total', 'money'),
            self::c('totalActualCost', 'Actual Total', 'money'),
            self::c('totalVariance', 'Total Over / (Under)', 'money'),
            self::c('variancePercent', 'Variance %', 'percent'),
            self::c('actualCostPerUnit', 'Actual Cost per Unit', 'money'),
        ];

        return [
            'product' => [
                'select' => array_merge(['productName' => 'MAX("productName")'], $agg),
                'group' => ['"productId"'],
                'order' => 'SUM("totalActualCost") DESC',
                'columns' => array_merge([self::c('productName', 'Finished Product')], $cols),
            ],
            'sector' => [
                'select' => array_merge(['sectorName' => 'MAX("sectorName")'], $agg),
                'group' => ['"sectorId"'],
                'order' => 'SUM("totalActualCost") DESC',
                'columns' => array_merge([self::c('sectorName', 'Sector')], $cols),
            ],
            'month' => [
                'select' => array_merge(['month' => 'TO_CHAR("plannedStartDate", \'YYYY-MM\')'], $agg),
                'group' => ['TO_CHAR("plannedStartDate", \'YYYY-MM\')'],
                'order' => 'TO_CHAR("plannedStartDate", \'YYYY-MM\') DESC',
                'columns' => array_merge([self::c('month', 'Month')], $cols),
            ],
        ];
    }

    // ------------------------------------------------ column definitions
    // type: text | date | number | qty | money | percent | badge

    private static function c(string $key, string $label, string $type = 'text'): array
    {
        return ['key' => $key, 'label' => $label, 'type' => $type];
    }

    private const REGISTER_COLS = [
        ['key' => 'outputNo', 'label' => 'Output No', 'type' => 'text'],
        ['key' => 'outputDate', 'label' => 'Date', 'type' => 'date'],
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'batchNo', 'label' => 'Batch No', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Product', 'type' => 'text'],
        ['key' => 'productionGroup', 'label' => 'Group', 'type' => 'badge'],
        ['key' => 'sectorName', 'label' => 'Produced At', 'type' => 'text'],
        ['key' => 'goodQty', 'label' => 'Good Qty', 'type' => 'qty'],
        ['key' => 'rejectQty', 'label' => 'Rejected Qty', 'type' => 'qty'],
        ['key' => 'reworkQty', 'label' => 'Rework Qty', 'type' => 'qty'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'materialCost', 'label' => 'Material Cost', 'type' => 'money'],
        ['key' => 'labourTotal', 'label' => 'Labour Cost', 'type' => 'money'],
        ['key' => 'overheadTotal', 'label' => 'Overhead', 'type' => 'money'],
        ['key' => 'totalCost', 'label' => 'Total Cost', 'type' => 'money'],
        ['key' => 'costPerUnit', 'label' => 'Cost per Unit', 'type' => 'money'],
        ['key' => 'statusLabel', 'label' => 'Status', 'type' => 'badge'],
        ['key' => 'producedByName', 'label' => 'Produced By', 'type' => 'text'],
        ['key' => 'verifiedByName', 'label' => 'Verified By', 'type' => 'text'],
    ];

    private const WORK_ORDER_COLS = [
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Product', 'type' => 'text'],
        ['key' => 'productionGroup', 'label' => 'Group', 'type' => 'badge'],
        ['key' => 'sectorName', 'label' => 'Sector', 'type' => 'text'],
        ['key' => 'plannedQty', 'label' => 'Planned Qty', 'type' => 'qty'],
        ['key' => 'completedQty', 'label' => 'Produced Qty', 'type' => 'qty'],
        ['key' => 'rejectedQty', 'label' => 'Rejected Qty', 'type' => 'qty'],
        ['key' => 'reworkedQty', 'label' => 'Rework Qty', 'type' => 'qty'],
        ['key' => 'remainingQty', 'label' => 'Remaining Qty', 'type' => 'qty'],
        ['key' => 'progressPercent', 'label' => 'Progress %', 'type' => 'percent'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'plannedStartDate', 'label' => 'Planned Start', 'type' => 'date'],
        ['key' => 'plannedEndDate', 'label' => 'Planned End', 'type' => 'date'],
        ['key' => 'actualStartDate', 'label' => 'Actual Start', 'type' => 'date'],
        ['key' => 'actualEndDate', 'label' => 'Actual End', 'type' => 'date'],
        ['key' => 'delayDays', 'label' => 'Days Late', 'type' => 'number'],
        ['key' => 'standardMaterialCost', 'label' => 'Standard Material', 'type' => 'money'],
        ['key' => 'actualMaterialCost', 'label' => 'Actual Material', 'type' => 'money'],
        ['key' => 'actualLaborCost', 'label' => 'Actual Labour', 'type' => 'money'],
        ['key' => 'actualOverheadCost', 'label' => 'Actual Overhead', 'type' => 'money'],
        ['key' => 'totalActualCost', 'label' => 'Total Actual Cost', 'type' => 'money'],
        ['key' => 'statusLabel', 'label' => 'Status', 'type' => 'badge'],
        ['key' => 'supervisorName', 'label' => 'Supervisor', 'type' => 'text'],
    ];

    private const MATERIAL_COLS = [
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'workOrderDate', 'label' => 'Date', 'type' => 'date'],
        ['key' => 'productName', 'label' => 'Finished Product', 'type' => 'text'],
        ['key' => 'materialName', 'label' => 'Material', 'type' => 'text'],
        ['key' => 'materialCategoryName', 'label' => 'Ingredient Class', 'type' => 'text'],
        ['key' => 'materialSubCategoryName', 'label' => 'Sub-category', 'type' => 'text'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'requiredQty', 'label' => 'Required', 'type' => 'qty'],
        ['key' => 'issuedQty', 'label' => 'Issued', 'type' => 'qty'],
        ['key' => 'consumedQty', 'label' => 'Consumed', 'type' => 'qty'],
        ['key' => 'returnedQty', 'label' => 'Returned', 'type' => 'qty'],
        ['key' => 'balanceQty', 'label' => 'Balance', 'type' => 'qty'],
        ['key' => 'varianceQty', 'label' => 'Over / (Under) BOM', 'type' => 'qty'],
        ['key' => 'variancePercent', 'label' => 'Variance %', 'type' => 'percent'],
        ['key' => 'unitCost', 'label' => 'Unit Cost', 'type' => 'money'],
        ['key' => 'consumedCost', 'label' => 'Cost Consumed', 'type' => 'money'],
        ['key' => 'returnedCost', 'label' => 'Returned Unused', 'type' => 'money'],
        ['key' => 'varianceCost', 'label' => 'Cost Over / (Under)', 'type' => 'money'],
        ['key' => 'itemStatusLabel', 'label' => 'Status', 'type' => 'badge'],
    ];

    private const BATCH_COLS = [
        ['key' => 'outputNo', 'label' => 'Output No', 'type' => 'text'],
        ['key' => 'outputDate', 'label' => 'Date', 'type' => 'date'],
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Finished Product', 'type' => 'text'],
        ['key' => 'materialName', 'label' => 'Material', 'type' => 'text'],
        ['key' => 'materialCategoryName', 'label' => 'Ingredient Class', 'type' => 'text'],
        ['key' => 'sourceBatchNo', 'label' => 'Stock Batch', 'type' => 'text'],
        ['key' => 'qty', 'label' => 'Quantity', 'type' => 'qty'],
        ['key' => 'unitCost', 'label' => 'Unit Cost', 'type' => 'money'],
        ['key' => 'cost', 'label' => 'Cost', 'type' => 'money'],
    ];

    private const EXTRA_COLS = [
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Finished Product', 'type' => 'text'],
        ['key' => 'materialName', 'label' => 'Extra Material', 'type' => 'text'],
        ['key' => 'extraItemReason', 'label' => 'Reason', 'type' => 'text'],
        ['key' => 'extraItemAddedByName', 'label' => 'Added By', 'type' => 'text'],
        ['key' => 'addedOn', 'label' => 'Added On', 'type' => 'date'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'issuedQty', 'label' => 'Issued', 'type' => 'qty'],
        ['key' => 'consumedQty', 'label' => 'Consumed', 'type' => 'qty'],
        ['key' => 'unitCost', 'label' => 'Unit Cost', 'type' => 'money'],
        ['key' => 'issuedCost', 'label' => 'Cost Issued', 'type' => 'money'],
        ['key' => 'shareOfWorkOrderPercent', 'label' => '% of Batch Material Cost', 'type' => 'percent'],
        ['key' => 'statusLabel', 'label' => 'Work Order Status', 'type' => 'badge'],
    ];

    private const LABOUR_COLS = [
        ['key' => 'outputNo', 'label' => 'Output No', 'type' => 'text'],
        ['key' => 'outputDate', 'label' => 'Date', 'type' => 'date'],
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Product', 'type' => 'text'],
        ['key' => 'labourName', 'label' => 'Labour', 'type' => 'text'],
        ['key' => 'goodQty', 'label' => 'Good Qty', 'type' => 'qty'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'labourAmount', 'label' => 'Labour Amount', 'type' => 'money'],
        ['key' => 'statusLabel', 'label' => 'Status', 'type' => 'badge'],
    ];

    private const COST_COLS = [
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Product', 'type' => 'text'],
        ['key' => 'productionGroup', 'label' => 'Group', 'type' => 'badge'],
        ['key' => 'plannedQty', 'label' => 'Planned Qty', 'type' => 'qty'],
        ['key' => 'completedQty', 'label' => 'Produced Qty', 'type' => 'qty'],
        ['key' => 'standardMaterialCost', 'label' => 'Standard Material', 'type' => 'money'],
        ['key' => 'actualMaterialCost', 'label' => 'Actual Material', 'type' => 'money'],
        ['key' => 'materialVariance', 'label' => 'Material Over / (Under)', 'type' => 'money'],
        ['key' => 'estimatedLaborCost', 'label' => 'Estimated Labour', 'type' => 'money'],
        ['key' => 'actualLaborCost', 'label' => 'Actual Labour', 'type' => 'money'],
        ['key' => 'laborVariance', 'label' => 'Labour Over / (Under)', 'type' => 'money'],
        ['key' => 'estimatedOverheadCost', 'label' => 'Estimated Overhead', 'type' => 'money'],
        ['key' => 'actualOverheadCost', 'label' => 'Actual Overhead', 'type' => 'money'],
        ['key' => 'overheadVariance', 'label' => 'Overhead Over / (Under)', 'type' => 'money'],
        ['key' => 'standardTotalCost', 'label' => 'Standard Total', 'type' => 'money'],
        ['key' => 'totalActualCost', 'label' => 'Actual Total', 'type' => 'money'],
        ['key' => 'totalVariance', 'label' => 'Total Over / (Under)', 'type' => 'money'],
        ['key' => 'variancePercent', 'label' => 'Variance %', 'type' => 'percent'],
        ['key' => 'standardCostPerUnit', 'label' => 'Standard Cost per Unit', 'type' => 'money'],
        ['key' => 'actualCostPerUnit', 'label' => 'Actual Cost per Unit', 'type' => 'money'],
    ];

    private const YIELD_COLS = [
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Product', 'type' => 'text'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'completedQty', 'label' => 'Good Qty', 'type' => 'qty'],
        ['key' => 'rejectedQty', 'label' => 'Rejected Qty', 'type' => 'qty'],
        ['key' => 'reworkedQty', 'label' => 'Rework Qty', 'type' => 'qty'],
        ['key' => 'yieldPercent', 'label' => 'Yield %', 'type' => 'percent'],
        ['key' => 'rejectPercent', 'label' => 'Reject %', 'type' => 'percent'],
        ['key' => 'wastageQty', 'label' => 'Wastage Qty', 'type' => 'qty'],
        ['key' => 'wastageValue', 'label' => 'Wastage Value', 'type' => 'money'],
        ['key' => 'byproductQty', 'label' => 'By-product Qty', 'type' => 'qty'],
        ['key' => 'byproductValue', 'label' => 'By-product Value', 'type' => 'money'],
        ['key' => 'scrapQty', 'label' => 'Scrap Qty', 'type' => 'qty'],
        ['key' => 'statusLabel', 'label' => 'Status', 'type' => 'badge'],
    ];

    private const EXCEPTION_COLS = [
        ['key' => 'exceptionType', 'label' => 'Type', 'type' => 'badge'],
        ['key' => 'documentNo', 'label' => 'Document', 'type' => 'text'],
        ['key' => 'documentDate', 'label' => 'Date', 'type' => 'date'],
        ['key' => 'workOrderNo', 'label' => 'Work Order', 'type' => 'text'],
        ['key' => 'productName', 'label' => 'Product', 'type' => 'text'],
        ['key' => 'sectorName', 'label' => 'Sector', 'type' => 'text'],
        ['key' => 'quantity', 'label' => 'Quantity', 'type' => 'qty'],
        ['key' => 'uomName', 'label' => 'Unit', 'type' => 'text'],
        ['key' => 'costImpact', 'label' => 'Cost Impact', 'type' => 'money'],
        ['key' => 'reason', 'label' => 'Reason', 'type' => 'text'],
        ['key' => 'actionByName', 'label' => 'Done By', 'type' => 'text'],
        ['key' => 'actionAt', 'label' => 'Done On', 'type' => 'date'],
        ['key' => 'statusLabel', 'label' => 'Status', 'type' => 'badge'],
    ];
}