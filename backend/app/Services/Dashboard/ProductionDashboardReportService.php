<?php

namespace App\Services\Dashboard;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ProductionDashboardReportService
{
    public function index(array $request): array
    {
        $f = $this->filters($request);

        $sectorInfos = $this->sectorInfos($f['sectorIds']);
        $bomInfos    = $this->bomInfos($f['bomIds']);

        $bucket = [];

        foreach ($this->workOrderRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'workOrder', [
                'count'        => (int) $r->count,
                'plannedQty'   => $this->num($r->planned_qty),
                'completedQty' => $this->num($r->completed_qty),
                'rejectedQty'  => $this->num($r->rejected_qty),
                'scrapQty'     => $this->num($r->scrap_qty),
                'reworkedQty'  => $this->num($r->reworked_qty),
            ]);
        }

        foreach ($this->outputRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'output', [
                'count'     => (int) $r->count,
                'qty'       => $this->num($r->qty),
                'goodQty'   => $this->num($r->good_qty),
                'rejectQty' => $this->num($r->reject_qty),
                'reworkQty' => $this->num($r->rework_qty),
                'value'     => $this->num($r->value),
            ]);
        }

        foreach ($this->movementRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'movement', [
                'count'  => (int) $r->count,
                'inQty'  => $this->num($r->in_qty),
                'outQty' => $this->num($r->out_qty),
                'netQty' => $this->num($r->in_qty - $r->out_qty),
                'value'  => $this->num($r->value),
            ]);
        }

        foreach ($this->qcRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'qc', [
                'count'         => (int) $r->count,
                'passedCount'   => (int) $r->passed_count,
                'failedCount'   => (int) $r->failed_count,
                'pendingCount'  => (int) $r->pending_count,
                'requiresQcQty' => $this->num($r->requires_qc_qty),
            ]);
        }

        foreach ($this->costRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'cost', [
                'count'          => (int) $r->count,
                'estimatedCost'  => $this->num($r->estimated_cost),
                'actualCost'     => $this->num($r->actual_cost),
                'costVariance'   => $this->num($r->actual_cost - $r->estimated_cost),
            ]);
        }

        $dateWiseData = $this->fillDateRange($bucket, $f);
        $summary      = $this->summary($dateWiseData);

        $productWise         = $this->productWiseRows($f);
        $sectorWise          = $this->sectorWiseRows($f);
        $workOrderStatusWise = $this->workOrderStatusWiseRows($f);
        $productionTypeWise  = $this->productionTypeWiseRows($f);
        $qcStatusWise        = $this->qcStatusWiseRows($f);
        $bomWise             = $this->bomWiseRows($f);
        $labourWise          = $this->labourWiseRows($f);
        $labourSummary       = $this->labourCostSummary($labourWise);

        $topProducedProducts         = $this->topProducedProducts($productWise, 10);
        $highestRejectRateProducts   = $this->highestRejectRateProducts($productWise, 10);
        $delayedWorkOrders           = $this->delayedWorkOrders($f, 10);
        $highestCostVarianceOrders   = $this->highestCostVarianceWorkOrders($f, 10);
        $topBomUsage                 = $this->topBomUsage($bomWise, 10);

        $last10WorkOrders  = $this->last10WorkOrders($f);
        $last10Outputs     = $this->last10ProductionOutputs($f);
        $last10Movements   = $this->last10StockMovements($f);

        $qcStatusCounts = $this->qcStatusCounts($f);

        return [
            'filters' => [
                'startDate'  => $f['start'],
                'endDate'    => $f['end'],
                'start_date' => $f['start'],
                'end_date'   => $f['end'],

                'sectorIds'   => $f['sectorIds'],
                'sectors'     => $sectorInfos,
                'sectorNames' => collect($sectorInfos)->pluck('name')->implode(', '),

                'bomIds' => $f['bomIds'],
                'boms'   => $bomInfos,

                'productIds'    => $f['productIds'],
                'workOrderIds'  => $f['workOrderIds'],
                'companyIds'    => $f['companyIds'],
                'userIds'       => $f['userIds'],

                'workOrderStatus' => $f['workOrderStatus'],
                'outputStatus'    => $f['outputStatus'],
                'qcStatus'        => $f['qcStatus'],
                'productionType'  => $f['productionType'],
                'priority'        => $f['priority'],
            ],

            'productionOverview' => [
                'cards'               => $this->productionOverviewCards($f),
                'workOrderStatusChart'=> $this->workOrderStatusChart($workOrderStatusWise),
                'productionTypeChart' => $this->productionTypeChart($productionTypeWise),
            ],

            'productionMovement' => [
                'cards' => $this->productionMovementCards($summary),
                'chart' => $this->productionMovementChart($dateWiseData),
                'table' => $dateWiseData,
            ],

            'costSummary' => [
                'cards' => $this->costSummaryCards($summary),
                'table' => $bomWise,
            ],

            'labourCostSummary' => [
                'cards' => $this->labourCostCards($labourSummary),
                'summary' => $labourSummary,
                'table' => $labourWise,
            ],

            'qcSummary' => [
                'cards'        => $this->qcSummaryCards($qcStatusCounts, $summary),
                'statusCounts' => $qcStatusCounts,
                'chart'        => $this->qcStatusChart($qcStatusWise),
                'table'        => $qcStatusWise,
            ],

            'productWiseSummary' => [
                'chart' => $this->productOutputChart($productWise),
                'table' => $productWise,
            ],

            'sectorWiseSummary' => [
                'chart' => $this->sectorOutputChart($sectorWise),
                'table' => $sectorWise,
            ],

            'bomWiseSummary' => [
                'table' => $bomWise,
            ],

            'topPerformers' => [
                'topProducedProducts'       => $topProducedProducts,
                'highestRejectRateProducts' => $highestRejectRateProducts,
                'delayedWorkOrders'         => $delayedWorkOrders,
                'highestCostVarianceOrders' => $highestCostVarianceOrders,
                'topBomUsage'               => $topBomUsage,
            ],

            'recentActivities' => [
                'last10WorkOrders' => $last10WorkOrders,
                'last10Outputs'    => $last10Outputs,
                'last10Movements'  => $last10Movements,
            ],

            'breakdowns' => [
                'productWise'         => $productWise,
                'sectorWise'          => $sectorWise,
                'workOrderStatusWise' => $workOrderStatusWise,
                'productionTypeWise'  => $productionTypeWise,
                'qcStatusWise'        => $qcStatusWise,
                'bomWise'             => $bomWise,
            ],

            // old structure compatible rakhlam
            'summary' => $summary,
            'data'    => $dateWiseData,
        ];
    }

    // ============================================================
    // Filters
    // ============================================================

    private function filters(array $r): array
    {
        $sectorIds = $this->ids(
            $r['sectorIds']
            ?? $r['sectorId']
            ?? $r['sector_ids']
            ?? $r['sector_id']
            ?? null
        );

        return [
            'start' => Carbon::parse(
                $r['start_date'] ?? $r['startDate'] ?? now()->subMonth()->toDateString()
            )->toDateString(),

            'end' => Carbon::parse(
                $r['end_date'] ?? $r['endDate'] ?? now()->toDateString()
            )->toDateString(),

            'sectorIds' => $sectorIds === [] && (
                array_key_exists('sectorIds', $r)
                || array_key_exists('sectorId', $r)
                || array_key_exists('sector_ids', $r)
                || array_key_exists('sector_id', $r)
            ) ? [0] : $sectorIds,

            'productIds' => $this->ids(
                $r['productIds']
                ?? $r['productId']
                ?? $r['product_ids']
                ?? $r['product_id']
                ?? null
            ),

            'bomIds' => $this->ids(
                $r['bomIds']
                ?? $r['bomId']
                ?? $r['bom_ids']
                ?? $r['bom_id']
                ?? null
            ),

            'workOrderIds' => $this->ids(
                $r['workOrderIds']
                ?? $r['workOrderId']
                ?? $r['work_order_ids']
                ?? $r['work_order_id']
                ?? null
            ),

            'companyIds' => $this->ids(
                $r['companyIds']
                ?? $r['companyId']
                ?? $r['company_ids']
                ?? $r['company_id']
                ?? null
            ),

            'userIds' => $this->ids(
                $r['userIds']
                ?? $r['userId']
                ?? $r['user_ids']
                ?? $r['user_id']
                ?? null
            ),

            // NOTE: unlike the inventory dashboard's status filters, these are
            // left empty by default (no filtering) because the actual status
            // enum values used by work_orders.status / production_outputs.status
            // / production_outputs.qcStatus weren't available when this was
            // generated. Fill in real defaults once you confirm the enum
            // values, e.g. ->: ['released', 'in_progress', 'completed'].
            'workOrderStatus' => $this->list($r['workOrderStatus'] ?? $r['work_order_status'] ?? null),
            'outputStatus'    => $this->list($r['outputStatus'] ?? $r['output_status'] ?? null),
            'qcStatus'        => $this->list($r['qcStatus'] ?? $r['qc_status'] ?? null),
            'productionType'  => $this->list($r['productionType'] ?? $r['production_type'] ?? null),
            'priority'        => $this->list($r['priority'] ?? null),

            'groupBy' => $r['groupBy'] ?? 'day',
        ];
    }

    // ============================================================
    // Date-wise row fetchers
    // ============================================================

    private function workOrderRows(array $f)
    {
        return DB::table('work_orders as w')
            ->selectRaw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date) as report_date')
            ->selectRaw('COUNT(DISTINCT w.id) as count')
            ->selectRaw('COALESCE(SUM(w."plannedQty"), 0) as planned_qty')
            ->selectRaw('COALESCE(SUM(w."completedQty"), 0) as completed_qty')
            ->selectRaw('COALESCE(SUM(w."rejectedQty"), 0) as rejected_qty')
            ->selectRaw('COALESCE(SUM(w."scrapQty"), 0) as scrap_qty')
            ->selectRaw('COALESCE(SUM(w."reworkedQty"), 0) as reworked_qty')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['workOrderStatus'], fn ($q) => $q->whereIn('w.status', $f['workOrderStatus']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('w.productId', $f['productIds']))
            ->when($f['bomIds'], fn ($q) => $q->whereIn('w.bomId', $f['bomIds']))
            ->when($f['workOrderIds'], fn ($q) => $q->whereIn('w.id', $f['workOrderIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('w.companyId', $f['companyIds']))
            ->when($f['productionType'], fn ($q) => $q->whereIn('w.productionType', $f['productionType']))
            ->when($f['priority'], fn ($q) => $q->whereIn('w.priority', $f['priority']))
            ->groupBy(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'))
            ->get();
    }

    private function outputRows(array $f)
    {
        return DB::table('production_outputs as o')
            ->join('work_orders as w', 'w.id', '=', 'o.workOrderId')
            ->selectRaw('o."outputDate" as report_date')
            ->selectRaw('COUNT(DISTINCT o.id) as count')
            ->selectRaw('COALESCE(SUM(o.quantity), 0) as qty')
            ->selectRaw('COALESCE(SUM(o."goodQty"), 0) as good_qty')
            ->selectRaw('COALESCE(SUM(o."rejectQty"), 0) as reject_qty')
            ->selectRaw('COALESCE(SUM(o."reworkQty"), 0) as rework_qty')
            ->selectRaw('COALESCE(SUM(o."totalCost"), 0) as value')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->when($f['outputStatus'], fn ($q) => $q->whereIn('o.status', $f['outputStatus']))
            ->when($f['qcStatus'], fn ($q) => $q->whereIn('o.qcStatus', $f['qcStatus']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->when($f['workOrderIds'], fn ($q) => $q->whereIn('o.workOrderId', $f['workOrderIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('o.companyId', $f['companyIds']))
            ->when($f['bomIds'], fn ($q) => $q->whereIn('w.bomId', $f['bomIds']))
            ->groupBy('o.outputDate')
            ->get();
    }

    private function movementRows(array $f)
    {
        $query = DB::table('work_order_stock_movements as m')
            ->join('work_orders as w', 'w.id', '=', 'm.workOrderId')
            ->selectRaw('m.created_at::date as report_date')
            ->selectRaw('COUNT(DISTINCT m.id) as count')
            ->selectRaw("COALESCE(SUM(CASE WHEN m.direction = 'in' THEN m.qty ELSE 0 END), 0) as in_qty")
            ->selectRaw("COALESCE(SUM(CASE WHEN m.direction = 'out' THEN m.qty ELSE 0 END), 0) as out_qty")
            ->selectRaw('COALESCE(SUM(m.qty * COALESCE(m."unitCost", 0)), 0) as value')
            ->whereBetween(DB::raw('m.created_at::date'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('m.productId', $f['productIds']))
            ->when($f['workOrderIds'], fn ($q) => $q->whereIn('m.workOrderId', $f['workOrderIds']))
            ->groupBy(DB::raw('m.created_at::date'));

        return $query->get();
    }

    private function qcRows(array $f)
    {
        return DB::table('production_outputs as o')
            ->selectRaw('o."outputDate" as report_date')
            ->selectRaw('COUNT(DISTINCT o.id) as count')
            ->selectRaw("COUNT(DISTINCT CASE WHEN o.\"qcStatus\" = 'passed' THEN o.id END) as passed_count")
            ->selectRaw("COUNT(DISTINCT CASE WHEN o.\"qcStatus\" = 'failed' THEN o.id END) as failed_count")
            ->selectRaw("COUNT(DISTINCT CASE WHEN o.\"qcStatus\" = 'pending' THEN o.id END) as pending_count")
            ->selectRaw('COALESCE(SUM(CASE WHEN o."requiresQc" = true THEN o.quantity ELSE 0 END), 0) as requires_qc_qty')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('o.companyId', $f['companyIds']))
            ->groupBy('o.outputDate')
            ->get();
    }

    private function costRows(array $f)
    {
        return DB::table('work_orders as w')
            ->selectRaw('COALESCE(w."actualEndDate", w."completedAt"::date, w."plannedEndDate") as report_date')
            ->selectRaw('COUNT(DISTINCT w.id) as count')
            ->selectRaw('COALESCE(SUM(w."totalEstimatedCost"), 0) as estimated_cost')
            ->selectRaw('COALESCE(SUM(w."totalActualCost"), 0) as actual_cost')
            ->whereBetween(DB::raw('COALESCE(w."actualEndDate", w."completedAt"::date, w."plannedEndDate")'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['workOrderStatus'], fn ($q) => $q->whereIn('w.status', $f['workOrderStatus']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('w.productId', $f['productIds']))
            ->when($f['bomIds'], fn ($q) => $q->whereIn('w.bomId', $f['bomIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('w.companyId', $f['companyIds']))
            ->groupBy(DB::raw('COALESCE(w."actualEndDate", w."completedAt"::date, w."plannedEndDate")'))
            ->get();
    }

    // ============================================================
    // Bucket helpers
    // ============================================================

    private function fillDateRange(array $bucket, array $f): array
    {
        $start = Carbon::parse($f['start']);
        $end   = Carbon::parse($f['end']);

        for ($date = $start->copy(); $date->lte($end); $date->addDay()) {
            $key = $date->toDateString();

            if (!isset($bucket[$key])) {
                $bucket[$key] = $this->emptyDateRow($key);
            }
        }

        ksort($bucket);

        return array_values($bucket);
    }

    private function put(array &$bucket, ?string $date, string $section, array $value): void
    {
        if (!$date) {
            return;
        }

        $date = Carbon::parse($date)->toDateString();

        if (!isset($bucket[$date])) {
            $bucket[$date] = $this->emptyDateRow($date);
        }

        $bucket[$date][$section] = array_replace($bucket[$date][$section], $value);
    }

    private function emptyDateRow(string $date): array
    {
        return [
            'date' => $date,

            'workOrder' => [
                'count'        => 0,
                'plannedQty'   => 0,
                'completedQty' => 0,
                'rejectedQty'  => 0,
                'scrapQty'     => 0,
                'reworkedQty'  => 0,
            ],

            'output' => [
                'count'     => 0,
                'qty'       => 0,
                'goodQty'   => 0,
                'rejectQty' => 0,
                'reworkQty' => 0,
                'value'     => 0,
            ],

            'movement' => [
                'count'  => 0,
                'inQty'  => 0,
                'outQty' => 0,
                'netQty' => 0,
                'value'  => 0,
            ],

            'qc' => [
                'count'         => 0,
                'passedCount'   => 0,
                'failedCount'   => 0,
                'pendingCount'  => 0,
                'requiresQcQty' => 0,
            ],

            'cost' => [
                'count'         => 0,
                'estimatedCost' => 0,
                'actualCost'    => 0,
                'costVariance'  => 0,
            ],
        ];
    }

    private function summary(array $data): array
    {
        $s = [
            'plannedQty'        => 0,
            'completedQty'      => 0,
            'rejectedQty'       => 0,
            'scrapQty'          => 0,
            'reworkedQty'       => 0,
            'outputQty'         => 0,
            'goodQty'           => 0,
            'rejectQty'         => 0,
            'reworkQty'         => 0,
            'outputValue'       => 0,
            'movementInQty'     => 0,
            'movementOutQty'    => 0,
            'qcPassedCount'     => 0,
            'qcFailedCount'     => 0,
            'qcPendingCount'    => 0,
            'estimatedCost'     => 0,
            'actualCost'        => 0,
        ];

        foreach ($data as $row) {
            $s['plannedQty']     += $row['workOrder']['plannedQty'];
            $s['completedQty']   += $row['workOrder']['completedQty'];
            $s['rejectedQty']    += $row['workOrder']['rejectedQty'];
            $s['scrapQty']       += $row['workOrder']['scrapQty'];
            $s['reworkedQty']    += $row['workOrder']['reworkedQty'];

            $s['outputQty']      += $row['output']['qty'];
            $s['goodQty']        += $row['output']['goodQty'];
            $s['rejectQty']      += $row['output']['rejectQty'];
            $s['reworkQty']      += $row['output']['reworkQty'];
            $s['outputValue']    += $row['output']['value'];

            $s['movementInQty']  += $row['movement']['inQty'];
            $s['movementOutQty'] += $row['movement']['outQty'];

            $s['qcPassedCount']  += $row['qc']['passedCount'];
            $s['qcFailedCount']  += $row['qc']['failedCount'];
            $s['qcPendingCount'] += $row['qc']['pendingCount'];

            $s['estimatedCost']  += $row['cost']['estimatedCost'];
            $s['actualCost']     += $row['cost']['actualCost'];
        }

        $s['netMovementQty'] = $s['movementInQty'] - $s['movementOutQty'];
        $s['costVariance']   = $s['actualCost'] - $s['estimatedCost'];
        $s['yieldRate']      = $s['outputQty'] > 0 ? round(($s['goodQty'] / $s['outputQty']) * 100, 2) : 0;
        $s['completionRate'] = $s['plannedQty'] > 0 ? round(($s['completedQty'] / $s['plannedQty']) * 100, 2) : 0;

        return array_map(fn ($v) => $this->num($v), $s);
    }

    // ============================================================
    // Cards / charts
    // ============================================================

    private function productionOverviewCards(array $f): array
    {
        $row = DB::table('work_orders as w')
            ->selectRaw('COALESCE(SUM(w."plannedQty"), 0) as planned_qty')
            ->selectRaw('COALESCE(SUM(w."completedQty"), 0) as completed_qty')
            ->selectRaw('COALESCE(SUM(w."rejectedQty"), 0) as rejected_qty')
            ->selectRaw('COALESCE(SUM(w."scrapQty"), 0) as scrap_qty')
            ->selectRaw('COALESCE(SUM(w."reworkedQty"), 0) as reworked_qty')
            ->selectRaw('COUNT(DISTINCT w.id) as work_order_count')
            ->selectRaw('COUNT(DISTINCT w."productId") as product_count')
            ->selectRaw('COUNT(DISTINCT w."bomId") as bom_count')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('w.productId', $f['productIds']))
            ->when($f['bomIds'], fn ($q) => $q->whereIn('w.bomId', $f['bomIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('w.companyId', $f['companyIds']))
            ->when($f['workOrderStatus'], fn ($q) => $q->whereIn('w.status', $f['workOrderStatus']))
            ->first();

        $planned   = (float) ($row->planned_qty ?? 0);
        $completed = (float) ($row->completed_qty ?? 0);

        return [
            ['key' => 'plannedQty', 'label' => 'Planned Qty', 'value' => $this->num($planned)],
            ['key' => 'completedQty', 'label' => 'Completed Qty', 'value' => $this->num($completed)],
            ['key' => 'rejectedQty', 'label' => 'Rejected Qty', 'value' => $this->num($row->rejected_qty ?? 0)],
            ['key' => 'scrapQty', 'label' => 'Scrap Qty', 'value' => $this->num($row->scrap_qty ?? 0)],
            ['key' => 'reworkedQty', 'label' => 'Reworked Qty', 'value' => $this->num($row->reworked_qty ?? 0)],
            ['key' => 'completionRate', 'label' => 'Completion Rate %', 'value' => $planned > 0 ? round(($completed / $planned) * 100, 2) : 0],
            ['key' => 'workOrderCount', 'label' => 'Work Orders', 'value' => (int) ($row->work_order_count ?? 0)],
            ['key' => 'productCount', 'label' => 'Products in Production', 'value' => (int) ($row->product_count ?? 0)],
        ];
    }

    private function productionMovementCards(array $summary): array
    {
        return [
            ['key' => 'outputQty', 'label' => 'Output Qty', 'value' => $this->num($summary['outputQty'] ?? 0)],
            ['key' => 'goodQty', 'label' => 'Good Qty', 'value' => $this->num($summary['goodQty'] ?? 0)],
            ['key' => 'rejectQty', 'label' => 'Reject Qty', 'value' => $this->num($summary['rejectQty'] ?? 0)],
            ['key' => 'reworkQty', 'label' => 'Rework Qty', 'value' => $this->num($summary['reworkQty'] ?? 0)],
            ['key' => 'yieldRate', 'label' => 'Yield Rate %', 'value' => $this->num($summary['yieldRate'] ?? 0)],
            ['key' => 'outputValue', 'label' => 'Output Value', 'value' => $this->num($summary['outputValue'] ?? 0)],
            ['key' => 'netMovementQty', 'label' => 'Net Material Movement', 'value' => $this->num($summary['netMovementQty'] ?? 0)],
        ];
    }

    private function productionMovementChart(array $dateWiseData): array
    {
        return collect($dateWiseData)
            ->map(fn ($row) => [
                'label'        => $row['date'],
                'plannedQty'   => $this->num($row['workOrder']['plannedQty'] ?? 0),
                'completedQty' => $this->num($row['workOrder']['completedQty'] ?? 0),
                'goodQty'      => $this->num($row['output']['goodQty'] ?? 0),
                'rejectQty'    => $this->num($row['output']['rejectQty'] ?? 0),
                'reworkQty'    => $this->num($row['output']['reworkQty'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function costSummaryCards(array $summary): array
    {
        return [
            ['key' => 'estimatedCost', 'label' => 'Estimated Cost', 'value' => $this->num($summary['estimatedCost'] ?? 0)],
            ['key' => 'actualCost', 'label' => 'Actual Cost', 'value' => $this->num($summary['actualCost'] ?? 0)],
            ['key' => 'costVariance', 'label' => 'Cost Variance', 'value' => $this->num($summary['costVariance'] ?? 0)],
        ];
    }

    private function qcSummaryCards(array $qcStatusCounts, array $summary): array
    {
        return [
            ['key' => 'qcPassed', 'label' => 'QC Passed', 'value' => (int) ($qcStatusCounts['passed'] ?? 0)],
            ['key' => 'qcFailed', 'label' => 'QC Failed', 'value' => (int) ($qcStatusCounts['failed'] ?? 0)],
            ['key' => 'qcPending', 'label' => 'QC Pending', 'value' => (int) ($qcStatusCounts['pending'] ?? 0)],
            ['key' => 'requiresQc', 'label' => 'Requires QC', 'value' => (int) ($qcStatusCounts['requiresQc'] ?? 0)],
            ['key' => 'yieldRate', 'label' => 'Yield Rate %', 'value' => $this->num($summary['yieldRate'] ?? 0)],
        ];
    }

    private function workOrderStatusChart(array $workOrderStatusWise): array
    {
        return collect($workOrderStatusWise)
            ->map(fn ($row) => [
                'label' => $row['status'] ?? 'N/A',
                'qty'   => $this->num($row['plannedQty'] ?? 0),
                'count' => (int) ($row['count'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function productionTypeChart(array $productionTypeWise): array
    {
        return collect($productionTypeWise)
            ->map(fn ($row) => [
                'label' => $row['productionType'] ?? 'N/A',
                'qty'   => $this->num($row['plannedQty'] ?? 0),
                'count' => (int) ($row['count'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function qcStatusChart(array $qcStatusWise): array
    {
        return collect($qcStatusWise)
            ->map(fn ($row) => [
                'label' => $row['qcStatus'] ?? 'N/A',
                'qty'   => $this->num($row['qty'] ?? 0),
                'count' => (int) ($row['count'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function productOutputChart(array $productWise): array
    {
        return collect($productWise)
            ->sortByDesc(fn ($row) => $row['outputQty'] ?? 0)
            ->take(15)
            ->map(fn ($row) => [
                'label' => $row['productName'] ?? 'N/A',
                'qty'   => $this->num($row['outputQty'] ?? 0),
                'value' => $this->num($row['value'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function sectorOutputChart(array $sectorWise): array
    {
        return collect($sectorWise)
            ->map(fn ($row) => [
                'label' => $row['sectorName'] ?? 'N/A',
                'qty'   => $this->num($row['outputQty'] ?? 0),
                'value' => $this->num($row['value'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Breakdown rows
    // ============================================================

    private function productWiseRows(array $f): array
    {
        $output = DB::table('production_outputs as o')
            ->leftJoin('products as p', 'p.id', '=', 'o.productId')
            ->selectRaw('o."productId" as product_id')
            ->selectRaw('MAX(p."productName") as product_name')
            ->selectRaw('COALESCE(SUM(o.quantity), 0) as output_qty')
            ->selectRaw('COALESCE(SUM(o."goodQty"), 0) as good_qty')
            ->selectRaw('COALESCE(SUM(o."rejectQty"), 0) as reject_qty')
            ->selectRaw('COALESCE(SUM(o."reworkQty"), 0) as rework_qty')
            ->selectRaw('COALESCE(SUM(o."totalCost"), 0) as value')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('o.companyId', $f['companyIds']))
            ->groupBy('o.productId')
            ->get()
            ->keyBy('product_id');

        $workOrders = DB::table('work_orders as w')
            ->selectRaw('w."productId" as product_id')
            ->selectRaw('COUNT(DISTINCT w.id) as work_order_count')
            ->selectRaw('COALESCE(SUM(w."plannedQty"), 0) as planned_qty')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->groupBy('w.productId')
            ->get()
            ->keyBy('product_id');

        return $output->map(function ($row, $productId) use ($workOrders) {
            $outputQty = (float) $row->output_qty;
            $rejectQty = (float) $row->reject_qty;

            return [
                'productId'      => (int) $productId,
                'productName'    => $row->product_name ?? 'N/A',
                'outputQty'      => $this->num($outputQty),
                'goodQty'        => $this->num($row->good_qty),
                'rejectQty'      => $this->num($rejectQty),
                'reworkQty'      => $this->num($row->rework_qty),
                'value'          => $this->num($row->value),
                'rejectRate'     => $outputQty > 0 ? round(($rejectQty / $outputQty) * 100, 2) : 0,
                'workOrderCount' => (int) ($workOrders[$productId]->work_order_count ?? 0),
                'plannedQty'     => $this->num($workOrders[$productId]->planned_qty ?? 0),
            ];
        })->values()->toArray();
    }

    private function sectorWiseRows(array $f): array
    {
        $output = DB::table('production_outputs as o')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'o.sectorId')
            ->selectRaw('o."sectorId" as sector_id')
            ->selectRaw('MAX(sec.name) as sector_name')
            ->selectRaw('COALESCE(SUM(o.quantity), 0) as output_qty')
            ->selectRaw('COALESCE(SUM(o."goodQty"), 0) as good_qty')
            ->selectRaw('COALESCE(SUM(o."rejectQty"), 0) as reject_qty')
            ->selectRaw('COALESCE(SUM(o."totalCost"), 0) as value')
            ->selectRaw('COUNT(DISTINCT o."productId") as product_count')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('o.companyId', $f['companyIds']))
            ->groupBy('o.sectorId')
            ->get();

        $workOrders = DB::table('work_orders as w')
            ->selectRaw('w."sectorId" as sector_id')
            ->selectRaw('COUNT(DISTINCT w.id) as work_order_count')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->groupBy('w.sectorId')
            ->get()
            ->keyBy('sector_id');

        return $output->map(fn ($row) => [
            'sectorId'       => (int) $row->sector_id,
            'sectorName'     => $row->sector_name ?? 'N/A',
            'outputQty'      => $this->num($row->output_qty),
            'goodQty'        => $this->num($row->good_qty),
            'rejectQty'      => $this->num($row->reject_qty),
            'value'          => $this->num($row->value),
            'productCount'   => (int) $row->product_count,
            'workOrderCount' => (int) ($workOrders[$row->sector_id]->work_order_count ?? 0),
        ])
            ->values()
            ->toArray();
    }

    private function workOrderStatusWiseRows(array $f): array
    {
        return DB::table('work_orders as w')
            ->selectRaw('w.status')
            ->selectRaw('COUNT(DISTINCT w.id) as count')
            ->selectRaw('COALESCE(SUM(w."plannedQty"), 0) as planned_qty')
            ->selectRaw('COALESCE(SUM(w."completedQty"), 0) as completed_qty')
            ->selectRaw('COALESCE(SUM(w."rejectedQty"), 0) as rejected_qty')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('w.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('w.companyId', $f['companyIds']))
            ->groupBy('w.status')
            ->get()
            ->map(fn ($row) => [
                'status'       => $row->status,
                'count'        => (int) $row->count,
                'plannedQty'   => $this->num($row->planned_qty),
                'completedQty' => $this->num($row->completed_qty),
                'rejectedQty'  => $this->num($row->rejected_qty),
            ])
            ->values()
            ->toArray();
    }

    private function productionTypeWiseRows(array $f): array
    {
        return DB::table('work_orders as w')
            ->selectRaw('w."productionType"')
            ->selectRaw('COUNT(DISTINCT w.id) as count')
            ->selectRaw('COALESCE(SUM(w."plannedQty"), 0) as planned_qty')
            ->selectRaw('COALESCE(SUM(w."completedQty"), 0) as completed_qty')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->groupBy('w.productionType')
            ->get()
            ->map(fn ($row) => [
                'productionType' => $row->productionType,
                'count'          => (int) $row->count,
                'plannedQty'     => $this->num($row->planned_qty),
                'completedQty'   => $this->num($row->completed_qty),
            ])
            ->values()
            ->toArray();
    }

    private function qcStatusWiseRows(array $f): array
    {
        return DB::table('production_outputs as o')
            ->selectRaw('o."qcStatus"')
            ->selectRaw('COUNT(DISTINCT o.id) as count')
            ->selectRaw('COALESCE(SUM(o.quantity), 0) as qty')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->groupBy('o.qcStatus')
            ->get()
            ->map(fn ($row) => [
                'qcStatus' => $row->qcStatus,
                'count'    => (int) $row->count,
                'qty'      => $this->num($row->qty),
            ])
            ->values()
            ->toArray();
    }

    private function bomWiseRows(array $f): array
    {
        return DB::table('work_orders as w')
            ->leftJoin('boms as b', 'b.id', '=', 'w.bomId')
            ->selectRaw('w."bomId" as bom_id')
            ->selectRaw('MAX(b."bomNo") as bom_no')
            ->selectRaw('MAX(b.name) as bom_name')
            ->selectRaw('COUNT(DISTINCT w.id) as work_order_count')
            ->selectRaw('COALESCE(SUM(w."plannedQty"), 0) as planned_qty')
            ->selectRaw('COALESCE(SUM(w."completedQty"), 0) as completed_qty')
            ->selectRaw('COALESCE(SUM(w."totalEstimatedCost"), 0) as estimated_cost')
            ->selectRaw('COALESCE(SUM(w."totalActualCost"), 0) as actual_cost')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('w.deleted_at')
            ->whereNotNull('w.bomId')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['bomIds'], fn ($q) => $q->whereIn('w.bomId', $f['bomIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('w.companyId', $f['companyIds']))
            ->groupBy('w.bomId')
            ->get()
            ->map(fn ($row) => [
                'bomId'         => (int) $row->bom_id,
                'bomNo'         => $row->bom_no,
                'bomName'       => $row->bom_name,
                'workOrderCount'=> (int) $row->work_order_count,
                'plannedQty'    => $this->num($row->planned_qty),
                'completedQty'  => $this->num($row->completed_qty),
                'estimatedCost' => $this->num($row->estimated_cost),
                'actualCost'    => $this->num($row->actual_cost),
                'costVariance'  => $this->num($row->actual_cost - $row->estimated_cost),
            ])
            ->values()
            ->toArray();
    }

    private function labourWiseRows(array $f): array
    {
        // Labour master data (name/rate) lives in the external software.
        // Keep this report query limited to local production output data.
        return DB::table('production_outputs as o')
            ->selectRaw('o."labourId" as labour_id')
            ->selectRaw('COUNT(DISTINCT o.id) as output_count')
            ->selectRaw('COALESCE(SUM(o.quantity), 0) as output_qty')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->where('o.isLabourBill', true)
            ->whereNotNull('o.labourId')
            ->when($f['outputStatus'], fn ($q) => $q->whereIn('o.status', $f['outputStatus']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->when($f['workOrderIds'], fn ($q) => $q->whereIn('o.workOrderId', $f['workOrderIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('o.companyId', $f['companyIds']))
            ->when($f['bomIds'], function ($q) use ($f) {
                $q->join('work_orders as w', 'w.id', '=', 'o.workOrderId')
                  ->whereIn('w.bomId', $f['bomIds']);
            })
            ->groupByRaw('o."labourId"')
            ->orderByDesc('output_qty')
            ->get()
            ->map(fn ($row) => [
                'labourId'        => (int) $row->labour_id,
                'labourName'      => null,
                'outputCount'     => (int) $row->output_count,
                'outputQty'       => $this->num($row->output_qty),
                'labourCostRate'  => null,
                'totalLabourCost' => null,
            ])
            ->values()
            ->toArray();
    }

    private function labourCostSummary(array $rows): array
    {
        $qty = 0;
        $outputs = 0;

        foreach ($rows as $row) {
            $qty += (float) ($row['outputQty'] ?? 0);
            $outputs += (int) ($row['outputCount'] ?? 0);
        }

        return [
            'labourCount'     => count($rows),
            'outputCount'     => $outputs,
            'outputQty'       => $this->num($qty),
            'totalLabourCost' => null,
        ];
    }

    private function labourCostCards(array $summary): array
    {
        return [
            ['key' => 'totalLabourCost', 'label' => 'Total Labour Cost', 'value' => null],
            ['key' => 'labourCount', 'label' => 'Labour IDs', 'value' => (int) ($summary['labourCount'] ?? 0)],
            ['key' => 'outputCount', 'label' => 'Labour Outputs', 'value' => (int) ($summary['outputCount'] ?? 0)],
            ['key' => 'outputQty', 'label' => 'Production Qty', 'value' => $this->num($summary['outputQty'] ?? 0)],
        ];
    }

    // ============================================================
    // Top performers
    // ============================================================

    private function topProducedProducts(array $productWise, int $limit): array
    {
        return collect($productWise)
            ->sortByDesc('outputQty')
            ->take($limit)
            ->values()
            ->toArray();
    }

    private function highestRejectRateProducts(array $productWise, int $limit): array
    {
        return collect($productWise)
            ->filter(fn ($row) => ($row['outputQty'] ?? 0) > 0)
            ->sortByDesc('rejectRate')
            ->take($limit)
            ->values()
            ->toArray();
    }

    private function delayedWorkOrders(array $f, int $limit): array
    {
        return DB::table('work_orders as w')
            ->leftJoin('products as p', 'p.id', '=', 'w.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'w.sectorId')
            ->selectRaw('w.id')
            ->selectRaw('w."workOrderNo" as work_order_no')
            ->selectRaw('COALESCE(p."productName", p."productId") as product_name')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('w."plannedEndDate" as planned_end_date')
            ->selectRaw('w."actualEndDate" as actual_end_date')
            ->selectRaw('w."plannedQty" as planned_qty')
            ->selectRaw('w."completedQty" as completed_qty')
            ->selectRaw('w.status')
            ->whereNull('w.deleted_at')
            ->whereNotNull('w.plannedEndDate')
            ->where(function ($q) {
                $q->whereColumn('w.actualEndDate', '>', 'w.plannedEndDate')
                  ->orWhere(function ($qq) {
                      $qq->whereNull('w.actualEndDate')
                         ->where('w.plannedEndDate', '<', now()->toDateString());
                  });
            })
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('w.productId', $f['productIds']))
            ->orderBy('w.plannedEndDate')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'id'             => (int) $row->id,
                'workOrderNo'    => $row->work_order_no,
                'productName'    => $row->product_name ?? 'N/A',
                'sectorName'     => $row->sector_name ?? 'N/A',
                'plannedEndDate' => $row->planned_end_date,
                'actualEndDate'  => $row->actual_end_date,
                'plannedQty'     => $this->num($row->planned_qty),
                'completedQty'   => $this->num($row->completed_qty),
                'status'         => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function highestCostVarianceWorkOrders(array $f, int $limit): array
    {
        return DB::table('work_orders as w')
            ->leftJoin('products as p', 'p.id', '=', 'w.productId')
            ->selectRaw('w.id')
            ->selectRaw('w."workOrderNo" as work_order_no')
            ->selectRaw('COALESCE(p."productName", p."productId") as product_name')
            ->selectRaw('w."totalEstimatedCost" as estimated_cost')
            ->selectRaw('w."totalActualCost" as actual_cost')
            ->selectRaw('(w."totalActualCost" - w."totalEstimatedCost") as variance')
            ->selectRaw('w.status')
            ->whereNull('w.deleted_at')
            ->whereBetween(DB::raw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date)'), [$f['start'], $f['end']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('w.productId', $f['productIds']))
            ->orderByDesc(DB::raw('ABS(w."totalActualCost" - w."totalEstimatedCost")'))
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'id'            => (int) $row->id,
                'workOrderNo'   => $row->work_order_no,
                'productName'   => $row->product_name ?? 'N/A',
                'estimatedCost' => $this->num($row->estimated_cost),
                'actualCost'    => $this->num($row->actual_cost),
                'variance'      => $this->num($row->variance),
                'status'        => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function topBomUsage(array $bomWise, int $limit): array
    {
        return collect($bomWise)
            ->sortByDesc('workOrderCount')
            ->take($limit)
            ->values()
            ->toArray();
    }

    // ============================================================
    // Recent activities
    // ============================================================

    private function last10WorkOrders(array $f): array
    {
        return DB::table('work_orders as w')
            ->leftJoin('products as p', 'p.id', '=', 'w.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'w.sectorId')
            ->selectRaw('w.id')
            ->selectRaw('w."workOrderNo" as work_order_no')
            ->selectRaw('COALESCE(w."actualStartDate", w."plannedStartDate", w.created_at::date) as report_date')
            ->selectRaw('COALESCE(p."productName", p."productId") as product_name')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('w."plannedQty" as planned_qty')
            ->selectRaw('w."completedQty" as completed_qty')
            ->selectRaw('w.status')
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->orderByDesc('w.created_at')
            ->orderByDesc('w.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'          => (int) $row->id,
                'workOrderNo' => $row->work_order_no,
                'reportDate'  => $row->report_date,
                'productName' => $row->product_name ?? 'N/A',
                'sectorName'  => $row->sector_name ?? 'N/A',
                'plannedQty'  => $this->num($row->planned_qty),
                'completedQty'=> $this->num($row->completed_qty),
                'status'      => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function last10ProductionOutputs(array $f): array
    {
        return DB::table('production_outputs as o')
            ->leftJoin('products as p', 'p.id', '=', 'o.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'o.sectorId')
            ->selectRaw('o.id')
            ->selectRaw('o."outputNo" as output_no')
            ->selectRaw('o."outputDate" as output_date')
            ->selectRaw('COALESCE(p."productName", p."productId") as product_name')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('o.quantity')
            ->selectRaw('o."goodQty" as good_qty')
            ->selectRaw('o."rejectQty" as reject_qty')
            ->selectRaw('o."qcStatus" as qc_status')
            ->selectRaw('o.status')
            ->whereNull('o.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->orderByDesc('o.outputDate')
            ->orderByDesc('o.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'          => (int) $row->id,
                'outputNo'    => $row->output_no,
                'outputDate'  => $row->output_date,
                'productName' => $row->product_name ?? 'N/A',
                'sectorName'  => $row->sector_name ?? 'N/A',
                'quantity'    => $this->num($row->quantity),
                'goodQty'     => $this->num($row->good_qty),
                'rejectQty'   => $this->num($row->reject_qty),
                'qcStatus'    => $row->qc_status,
                'status'      => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function last10StockMovements(array $f): array
    {
        return DB::table('work_order_stock_movements as m')
            ->join('work_orders as w', 'w.id', '=', 'm.workOrderId')
            ->leftJoin('products as p', 'p.id', '=', 'm.productId')
            ->selectRaw('m.id')
            ->selectRaw('w."workOrderNo" as work_order_no')
            ->selectRaw('COALESCE(p."productName", p."productId") as product_name')
            ->selectRaw('m.qty')
            ->selectRaw('m.direction')
            ->selectRaw('m.reason')
            ->selectRaw('m.created_at')
            ->whereNull('w.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('w.sectorId', $f['sectorIds']))
            ->orderByDesc('m.created_at')
            ->orderByDesc('m.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'          => (int) $row->id,
                'workOrderNo' => $row->work_order_no,
                'productName' => $row->product_name ?? 'N/A',
                'qty'         => $this->num($row->qty),
                'direction'   => $row->direction,
                'reason'      => $row->reason,
                'createdAt'   => $row->created_at,
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // QC status counts
    // ============================================================

    private function qcStatusCounts(array $f): array
    {
        $row = DB::table('production_outputs as o')
            ->selectRaw("COUNT(DISTINCT CASE WHEN o.\"qcStatus\" = 'passed' THEN o.id END) as passed")
            ->selectRaw("COUNT(DISTINCT CASE WHEN o.\"qcStatus\" = 'failed' THEN o.id END) as failed")
            ->selectRaw("COUNT(DISTINCT CASE WHEN o.\"qcStatus\" = 'pending' THEN o.id END) as pending")
            ->selectRaw('COUNT(DISTINCT CASE WHEN o."requiresQc" = true THEN o.id END) as requires_qc')
            ->whereBetween('o.outputDate', [$f['start'], $f['end']])
            ->whereNull('o.deleted_at')
            ->when($f['companyIds'], fn ($q) => $q->whereIn('o.companyId', $f['companyIds']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('o.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('o.productId', $f['productIds']))
            ->first();

        return [
            'passed'     => (int) ($row->passed ?? 0),
            'failed'     => (int) ($row->failed ?? 0),
            'pending'    => (int) ($row->pending ?? 0),
            'requiresQc' => (int) ($row->requires_qc ?? 0),
        ];
    }

    // ============================================================
    // Misc helpers
    // ============================================================

    private function sectorInfos(array $sectorIds): array
    {
        if (empty($sectorIds)) {
            return [];
        }

        return DB::table('sectors')
            ->whereIn('id', $sectorIds)
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn ($row) => [
                'id'   => (int) $row->id,
                'name' => $row->name,
            ])
            ->values()
            ->toArray();
    }

    private function bomInfos(array $bomIds): array
    {
        if (empty($bomIds)) {
            return [];
        }

        return DB::table('boms')
            ->whereIn('id', $bomIds)
            ->select('id', 'bomNo', 'name')
            ->orderBy('bomNo')
            ->get()
            ->map(fn ($row) => [
                'id'    => (int) $row->id,
                'bomNo' => $row->bomNo,
                'name'  => $row->name,
            ])
            ->values()
            ->toArray();
    }

    private function list($value): array
    {
        if ($value === null || $value === '') {
            return [];
        }

        // Handle array inputs cleanly before string conversion
        if (is_array($value)) {
            $value = implode(',', $value);
        }

        if ($value === '' || strtolower((string) $value) === 'all') {
            return [];
        }

        return array_values(array_filter(array_map('trim', explode(',', (string) $value))));
    }

    private function ids($value): array
    {
        if ($value === null || $value === '') {
            return [];
        }

        // Ensure array elements are extracted correctly
        if (is_array($value)) {
            return array_values(array_filter(array_map('intval', $value), fn ($id) => $id > 0));
        }

        return array_values(array_filter(
            array_map('intval', explode(',', (string) $value)),
            fn ($id) => $id > 0
        ));
    }

    private function num($value): float
    {
        return round((float) ($value ?? 0), 2);
    }
}
