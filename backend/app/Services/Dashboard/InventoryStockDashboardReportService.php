<?php

namespace App\Services\Dashboard;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class InventoryStockDashboardReportService
{
    public function index(array $request): array
    {
        $f = $this->filters($request);

        $sectorInfos = $this->sectorInfos($f['sectorIds']);

        $bucket = [];

        foreach ($this->receiveRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'receive', [
                'count'        => (int) $r->count,
                'trQty'        => $this->num($r->tr_qty),
                'rQty'         => $this->num($r->r_qty),
                'deviationQty' => $this->num($r->deviation_qty),
                'value'        => $this->num($r->value),
            ]);
        }

        foreach ($this->transferRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'transfer', [
                'count' => (int) $r->count,
                'qty'   => $this->num($r->qty),
                'value' => $this->num($r->value),
            ]);
        }

        foreach ($this->issueRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'issue', [
                'count'        => (int) $r->count,
                'requestedQty' => $this->num($r->requested_qty),
                'issuedQty'    => $this->num($r->issued_qty),
                'value'        => $this->num($r->value),
            ]);
        }

        foreach ($this->returnRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'return', [
                'count'       => (int) $r->count,
                'returnedQty' => $this->num($r->returned_qty),
                'acceptedQty' => $this->num($r->accepted_qty),
                'value'       => $this->num($r->value),
            ]);
        }

        foreach ($this->ledgerRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'ledger', [
                'count'        => (int) $r->count,
                'inQty'        => $this->num($r->in_qty),
                'outQty'       => $this->num($r->out_qty),
                'netQty'       => $this->num($r->in_qty - $r->out_qty),
                'totalCost'    => $this->num($r->total_cost),
                'balanceValue' => $this->num($r->balance_value),
            ]);
        }

        foreach ($this->reservationRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'reservation', [
                'count'       => (int) $r->count,
                'reservedQty' => $this->num($r->reserved_qty),
                'pendingQty'  => $this->num($r->pending_qty),
            ]);
        }

        foreach ($this->alertRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'alert', [
                'count'         => (int) $r->count,
                'criticalCount' => (int) $r->critical_count,
            ]);
        }

        $dateWiseData = $this->fillDateRange($bucket, $f);
        $summary      = $this->summary($dateWiseData);

        $productWise = $this->productWiseRows($f);
        $sectorWise  = $this->sectorWiseRows($f);
        $custodyWise = $this->custodyWiseRows($f);

        $stockConditionWise = $this->stockConditionWiseRows($f);
        $stockPoolWise      = $this->stockPoolWiseRows($f);
        $valuationWise      = $this->valuationRows($f);

        $topStockByValue      = $this->topStockByValue($f, 10);
        $topMovingProducts    = $this->topMovingProducts($productWise, 10);
        $lowStockAlerts       = $this->lowStockAlerts($f, 10);
        $expiringSoonStock    = $this->expiringSoonStock($f, 10);
        $highestValueSectors  = $this->highestValueSectors($sectorWise, 10);

        $vehicleStock = $this->vehicleStockRows($f, 20);
        $userStock    = $this->userStockRows($f, 20);

        $last10Transfers = $this->last10Transfers($f);
        $last10Receives  = $this->last10Receives($f);
        $last10Issues    = $this->last10Issues($f);
        $last10Returns   = $this->last10Returns($f);

        $alertStatusCounts = $this->alertStatusCounts($f);

        return [
            'filters' => [
                'startDate'  => $f['start'],
                'endDate'    => $f['end'],
                'start_date' => $f['start'],
                'end_date'   => $f['end'],

                'sectorIds'   => $f['sectorIds'],
                'sectors'     => $sectorInfos,
                'sectorNames' => collect($sectorInfos)->pluck('name')->implode(', '),

                'productIds' => $f['productIds'],
                'companyIds' => $f['companyIds'],
                'vehicleIds' => $f['vehicleIds'],
                'userIds'    => $f['userIds'],

                'stockCondition' => $f['stockCondition'],
                'stockPool'      => $f['stockPool'],

                'transferStatus' => $f['transferStatus'],
                'receiveStatus'  => $f['receiveStatus'],
                'issueStatus'    => $f['issueStatus'],
                'returnStatus'   => $f['returnStatus'],
                'alertStatus'    => $f['alertStatus'],

                'expiryWithinDays' => $f['expiryWithinDays'],
            ],

            'stockOverview' => [
                'cards'               => $this->stockOverviewCards($f),
                'stockPoolChart'      => $this->stockPoolChart($stockPoolWise),
                'stockConditionChart' => $this->stockConditionChart($stockConditionWise),
            ],

            'stockMovement' => [
                'cards' => $this->stockMovementCards($summary),
                'chart' => $this->stockMovementChart($dateWiseData),
                'table' => $dateWiseData,
            ],

            'stockValuation' => [
                'cards' => $this->stockValuationCards($valuationWise),
                'table' => $valuationWise,
            ],

            'stockAlerts' => [
                'cards'             => $this->stockAlertCards($alertStatusCounts, $summary),
                'statusCounts'      => $alertStatusCounts,
                'lowStockAlerts'    => $lowStockAlerts,
                'expiringSoonStock' => $expiringSoonStock,
            ],

            'productWiseSummary' => [
                'chart' => $this->productStockChart($productWise),
                'table' => $productWise,
            ],

            'sectorWiseSummary' => [
                'chart' => $this->sectorStockChart($sectorWise),
                'table' => $sectorWise,
            ],

            'custodyWiseSummary' => [
                'table'        => $custodyWise,
                'vehicleStock' => $vehicleStock,
                'userStock'    => $userStock,
            ],

            'topPerformers' => [
                'topStockByValue'     => $topStockByValue,
                'topMovingProducts'   => $topMovingProducts,
                'lowStockAlerts'      => $lowStockAlerts,
                'expiringSoonStock'   => $expiringSoonStock,
                'highestValueSectors' => $highestValueSectors,
            ],

            'recentActivities' => [
                'last10Transfers' => $last10Transfers,
                'last10Receives'  => $last10Receives,
                'last10Issues'    => $last10Issues,
                'last10Returns'   => $last10Returns,
            ],

            'breakdowns' => [
                'productWise'        => $productWise,
                'sectorWise'         => $sectorWise,
                'custodyWise'        => $custodyWise,
                'stockConditionWise' => $stockConditionWise,
                'stockPoolWise'      => $stockPoolWise,
                'valuationWise'      => $valuationWise,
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

            'companyIds' => $this->ids(
                $r['companyIds']
                ?? $r['companyId']
                ?? $r['company_ids']
                ?? $r['company_id']
                ?? null
            ),

            'vehicleIds' => $this->ids(
                $r['vehicleIds']
                ?? $r['vehicleId']
                ?? $r['vehicle_ids']
                ?? $r['vehicle_id']
                ?? null
            ),

            'userIds' => $this->ids(
                $r['userIds']
                ?? $r['userId']
                ?? $r['user_ids']
                ?? $r['user_id']
                ?? null
            ),

            'stockCondition' => $this->list($r['stockCondition'] ?? $r['stock_condition'] ?? null),
            'stockPool'      => $this->list($r['stockPool'] ?? $r['stock_pool'] ?? null),

            'transferStatus' => $this->list($r['transferStatus'] ?? $r['transfer_status'] ?? null)
                ?: ['received', 'completed'],

            'receiveStatus' => $this->list($r['receiveStatus'] ?? $r['receive_status'] ?? null)
                ?: ['received'],

            'issueStatus' => $this->list($r['issueStatus'] ?? $r['issue_status'] ?? null)
                ?: ['issued', 'completed'],

            'returnStatus' => $this->list($r['returnStatus'] ?? $r['return_status'] ?? null)
                ?: ['accepted', 'completed'],

            'alertStatus' => $this->list($r['alertStatus'] ?? $r['alert_status'] ?? null)
                ?: ['active', 'acknowledged'],

            'alertSeverity' => $this->list($r['alertSeverity'] ?? $r['alert_severity'] ?? null),

            'expiryWithinDays' => (int) ($r['expiryWithinDays'] ?? $r['expiry_within_days'] ?? 30),

            'groupBy' => $r['groupBy'] ?? 'day',
        ];
    }

    // ============================================================
    // Date-wise row fetchers
    // ============================================================

    private function receiveRows(array $f)
    {
        return DB::table('stock_receive_details as d')
            ->join('stock_receives as r', 'r.id', '=', 'd.receiveId')
            ->selectRaw('COALESCE(r."invoiceDate", r.created_at::date) as report_date')
            ->selectRaw('COUNT(DISTINCT r.id) as count')
            ->selectRaw('COALESCE(SUM(d."transferQty"), 0) as tr_qty')
            ->selectRaw('COALESCE(SUM(d."receiveQty"), 0) as r_qty')
            ->selectRaw('COALESCE(SUM(d."deviationQty"), 0) as deviation_qty')
            ->selectRaw('COALESCE(SUM(d."totalCost"), 0) as value')
            ->whereBetween(DB::raw('COALESCE(r."invoiceDate", r.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('r.deleted_at')
            ->whereIn('r.status', $f['receiveStatus'])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('r.receiveStore', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('d.productId', $f['productIds']))
            ->groupBy(DB::raw('COALESCE(r."invoiceDate", r.created_at::date)'))
            ->get();
    }

    private function transferRows(array $f)
    {
        $query = DB::table('stock_transfers as t')
            ->selectRaw('t."transferDate" as report_date')
            ->selectRaw('COUNT(DISTINCT t.id) as count')
            ->selectRaw('COALESCE(SUM(t."totalQty"), 0) as qty')
            ->selectRaw('COALESCE(SUM(t."totalValue"), 0) as value')
            ->whereBetween('t.transferDate', [$f['start'], $f['end']])
            ->whereNull('t.deleted_at')
            ->whereIn('t.status', $f['transferStatus'])
            ->when($f['companyIds'], fn ($q) => $q->whereIn('t.companyId', $f['companyIds']))
            ->when($f['sectorIds'], function ($q) use ($f) {
                $q->where(function ($qq) use ($f) {
                    $qq->whereIn('t.fromSectorId', $f['sectorIds'])
                       ->orWhereIn('t.toSectorId', $f['sectorIds']);
                });
            });

        if ($f['productIds']) {
            $query->whereIn('t.id', function ($sub) use ($f) {
                $sub->select('transferId')
                    ->from('stock_transfer_items')
                    ->whereIn('productId', $f['productIds']);
            });
        }

        return $query->groupBy('t.transferDate')->get();
    }

    private function issueRows(array $f)
    {
        return DB::table('material_issue_items as i')
            ->join('material_issues as m', 'm.id', '=', 'i.issueId')
            ->selectRaw('m."issueDate" as report_date')
            ->selectRaw('COUNT(DISTINCT m.id) as count')
            ->selectRaw('COALESCE(SUM(i."requestedQty"), 0) as requested_qty')
            ->selectRaw('COALESCE(SUM(i."issuedQty"), 0) as issued_qty')
            ->selectRaw('COALESCE(SUM(i."totalCost"), 0) as value')
            ->whereBetween('m.issueDate', [$f['start'], $f['end']])
            ->whereNull('m.deleted_at')
            ->whereIn('m.status', $f['issueStatus'])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('m.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('i.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('m.companyId', $f['companyIds']))
            ->groupBy('m.issueDate')
            ->get();
    }

    private function returnRows(array $f)
    {
        return DB::table('material_return_items as i')
            ->join('material_returns as m', 'm.id', '=', 'i.returnId')
            ->selectRaw('m."returnDate" as report_date')
            ->selectRaw('COUNT(DISTINCT m.id) as count')
            ->selectRaw('COALESCE(SUM(i."returnedQty"), 0) as returned_qty')
            ->selectRaw('COALESCE(SUM(i."acceptedQty"), 0) as accepted_qty')
            ->selectRaw('COALESCE(SUM(i."totalCost"), 0) as value')
            ->whereBetween('m.returnDate', [$f['start'], $f['end']])
            ->whereNull('m.deleted_at')
            ->whereIn('m.status', $f['returnStatus'])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('m.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('i.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('m.companyId', $f['companyIds']))
            ->groupBy('m.returnDate')
            ->get();
    }

    private function ledgerRows(array $f)
    {
        return DB::table('stock_ledgers as l')
            ->selectRaw('l."transactionDate" as report_date')
            ->selectRaw('COUNT(DISTINCT l.id) as count')
            ->selectRaw('COALESCE(SUM(l."inQty"), 0) as in_qty')
            ->selectRaw('COALESCE(SUM(l."outQty"), 0) as out_qty')
            ->selectRaw('COALESCE(SUM(l."totalCost"), 0) as total_cost')
            ->selectRaw('COALESCE(MAX(l."balanceValue"), 0) as balance_value')
            ->whereBetween('l.transactionDate', [$f['start'], $f['end']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('l.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('l.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('l.companyId', $f['companyIds']))
            ->groupBy('l.transactionDate')
            ->get();
    }

    private function reservationRows(array $f)
    {
        return DB::table('stock_reservations as r')
            ->selectRaw('r.created_at::date as report_date')
            ->selectRaw('COUNT(DISTINCT r.id) as count')
            ->selectRaw('COALESCE(SUM(r."reservedQty"), 0) as reserved_qty')
            ->selectRaw('COALESCE(SUM(r."pendingQty"), 0) as pending_qty')
            ->whereBetween(DB::raw('r.created_at::date'), [$f['start'], $f['end']])
            ->whereNull('r.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('r.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('r.productId', $f['productIds']))
            ->groupBy(DB::raw('r.created_at::date'))
            ->get();
    }

    private function alertRows(array $f)
    {
        return DB::table('stock_alerts as a')
            ->selectRaw('a.created_at::date as report_date')
            ->selectRaw('COUNT(DISTINCT a.id) as count')
            ->selectRaw("COUNT(DISTINCT CASE WHEN a.severity = 'critical' THEN a.id END) as critical_count")
            ->whereBetween(DB::raw('a.created_at::date'), [$f['start'], $f['end']])
            ->when($f['companyIds'], fn ($q) => $q->whereIn('a.companyId', $f['companyIds']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('a.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('a.productId', $f['productIds']))
            ->groupBy(DB::raw('a.created_at::date'))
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

    private function put(array &$bucket, string $date, string $section, array $value): void
    {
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

            'receive' => [
                'count'        => 0,
                'trQty'        => 0,
                'rQty'         => 0,
                'deviationQty' => 0,
                'value'        => 0,
            ],

            'transfer' => [
                'count' => 0,
                'qty'   => 0,
                'value' => 0,
            ],

            'issue' => [
                'count'        => 0,
                'requestedQty' => 0,
                'issuedQty'    => 0,
                'value'        => 0,
            ],

            'return' => [
                'count'       => 0,
                'returnedQty' => 0,
                'acceptedQty' => 0,
                'value'       => 0,
            ],

            'ledger' => [
                'count'        => 0,
                'inQty'        => 0,
                'outQty'       => 0,
                'netQty'       => 0,
                'totalCost'    => 0,
                'balanceValue' => 0,
            ],

            'reservation' => [
                'count'       => 0,
                'reservedQty' => 0,
                'pendingQty'  => 0,
            ],

            'alert' => [
                'count'         => 0,
                'criticalCount' => 0,
            ],
        ];
    }

    private function summary(array $data): array
    {
        $s = [
            'receivedQty'        => 0,
            'receivedValue'      => 0,
            'transferredQty'     => 0,
            'transferredValue'   => 0,
            'issuedQty'          => 0,
            'issuedValue'        => 0,
            'returnedQty'        => 0,
            'returnedValue'      => 0,
            'ledgerInQty'        => 0,
            'ledgerOutQty'       => 0,
            'reservedQty'        => 0,
            'pendingReservedQty' => 0,
            'alertCount'         => 0,
            'criticalAlertCount' => 0,
        ];

        foreach ($data as $row) {
            $s['receivedQty']        += $row['receive']['rQty'];
            $s['receivedValue']      += $row['receive']['value'];
            $s['transferredQty']     += $row['transfer']['qty'];
            $s['transferredValue']   += $row['transfer']['value'];
            $s['issuedQty']          += $row['issue']['issuedQty'];
            $s['issuedValue']        += $row['issue']['value'];
            $s['returnedQty']        += $row['return']['returnedQty'];
            $s['returnedValue']      += $row['return']['value'];
            $s['ledgerInQty']        += $row['ledger']['inQty'];
            $s['ledgerOutQty']       += $row['ledger']['outQty'];
            $s['reservedQty']        += $row['reservation']['reservedQty'];
            $s['pendingReservedQty'] += $row['reservation']['pendingQty'];
            $s['alertCount']         += $row['alert']['count'];
            $s['criticalAlertCount'] += $row['alert']['criticalCount'];
        }

        $s['netMovementQty'] = $s['receivedQty'] - $s['issuedQty'];

        return array_map(fn ($v) => $this->num($v), $s);
    }

    // ============================================================
    // Cards / charts
    // ============================================================

    private function stockOverviewCards(array $f): array
    {
        // total_qty is the physical on-hand figure and intentionally includes
        // custody (in_custody) rows; available_qty is issuable stock only.
        $row = DB::table('stocks as s')
            ->selectRaw('COALESCE(SUM(s.quantity), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(CASE WHEN s."stockPool" = \'available\' THEN s."availableQty" ELSE 0 END), 0) as available_qty')
            ->selectRaw('COALESCE(SUM(s."reservedQty"), 0) as reserved_qty')
            ->selectRaw('COALESCE(SUM(s."inTransitQty"), 0) as in_transit_qty')
            ->selectRaw('COALESCE(SUM(s."onOrderQty"), 0) as on_order_qty')
            ->selectRaw('COALESCE(SUM(s."totalValue"), 0) as total_value')
            ->selectRaw('COALESCE(SUM(COALESCE(s."bookValue", s."totalValue")), 0) as book_value')
            ->selectRaw('COUNT(DISTINCT s."productId") as product_count')
            ->selectRaw('COUNT(DISTINCT s."sectorId") as sector_count')
            ->whereNull('s.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('s.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('s.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('s.companyId', $f['companyIds']))
            ->when($f['stockCondition'], fn ($q) => $q->whereIn('s.stockCondition', $f['stockCondition']))
            ->when($f['stockPool'], fn ($q) => $q->whereIn('s.stockPool', $f['stockPool']))
            ->first();

        return [
            ['key' => 'totalQty', 'label' => 'Total Stock Qty', 'value' => $this->num($row->total_qty ?? 0)],
            ['key' => 'availableQty', 'label' => 'Available Qty', 'value' => $this->num($row->available_qty ?? 0)],
            ['key' => 'reservedQty', 'label' => 'Reserved Qty', 'value' => $this->num($row->reserved_qty ?? 0)],
            ['key' => 'inTransitQty', 'label' => 'In Transit Qty', 'value' => $this->num($row->in_transit_qty ?? 0)],
            ['key' => 'onOrderQty', 'label' => 'On Order Qty', 'value' => $this->num($row->on_order_qty ?? 0)],
            ['key' => 'totalValue', 'label' => 'Total Stock Value', 'value' => $this->num($row->total_value ?? 0)],
            ['key' => 'bookValue', 'label' => 'Book Value', 'value' => $this->num($row->book_value ?? 0)],
            ['key' => 'productCount', 'label' => 'Products in Stock', 'value' => (int) ($row->product_count ?? 0)],
        ];
    }

    private function stockMovementCards(array $summary): array
    {
        return [
            ['key' => 'receivedQty', 'label' => 'Received Qty', 'value' => $this->num($summary['receivedQty'] ?? 0)],
            ['key' => 'issuedQty', 'label' => 'Issued Qty', 'value' => $this->num($summary['issuedQty'] ?? 0)],
            ['key' => 'transferredQty', 'label' => 'Transferred Qty', 'value' => $this->num($summary['transferredQty'] ?? 0)],
            ['key' => 'returnedQty', 'label' => 'Returned Qty', 'value' => $this->num($summary['returnedQty'] ?? 0)],
            ['key' => 'netMovementQty', 'label' => 'Net Movement Qty', 'value' => $this->num($summary['netMovementQty'] ?? 0)],
            ['key' => 'receivedValue', 'label' => 'Received Value', 'value' => $this->num($summary['receivedValue'] ?? 0)],
            ['key' => 'issuedValue', 'label' => 'Issued Value', 'value' => $this->num($summary['issuedValue'] ?? 0)],
        ];
    }

    private function stockMovementChart(array $dateWiseData): array
    {
        return collect($dateWiseData)
            ->map(fn ($row) => [
                'label'          => $row['date'],
                'receivedQty'    => $this->num($row['receive']['rQty'] ?? 0),
                'issuedQty'      => $this->num($row['issue']['issuedQty'] ?? 0),
                'transferredQty' => $this->num($row['transfer']['qty'] ?? 0),
                'returnedQty'    => $this->num($row['return']['returnedQty'] ?? 0),
                'balanceValue'   => $this->num($row['ledger']['balanceValue'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function stockValuationCards(array $valuationWise): array
    {
        $qty   = collect($valuationWise)->sum('quantity');
        $value = collect($valuationWise)->sum('totalValue');

        return [
            ['key' => 'valuedQty', 'label' => 'Valued Qty', 'value' => $this->num($qty)],
            ['key' => 'valuedAmount', 'label' => 'Valued Amount', 'value' => $this->num($value)],
        ];
    }

    private function stockAlertCards(array $alertStatusCounts, array $summary): array
    {
        return [
            ['key' => 'activeAlerts', 'label' => 'Active Alerts', 'value' => (int) ($alertStatusCounts['active'] ?? 0)],
            ['key' => 'lowStock', 'label' => 'Low Stock', 'value' => (int) ($alertStatusCounts['lowStock'] ?? 0)],
            ['key' => 'outOfStock', 'label' => 'Out of Stock', 'value' => (int) ($alertStatusCounts['outOfStock'] ?? 0)],
            ['key' => 'expiringSoon', 'label' => 'Expiring Soon', 'value' => (int) ($alertStatusCounts['expiringSoon'] ?? 0)],
            ['key' => 'criticalAlerts', 'label' => 'Critical Alerts', 'value' => (int) ($alertStatusCounts['critical'] ?? 0)],
            ['key' => 'newAlertsInPeriod', 'label' => 'New Alerts (Period)', 'value' => $this->num($summary['alertCount'] ?? 0)],
        ];
    }

    private function stockPoolChart(array $stockPoolWise): array
    {
        return collect($stockPoolWise)
            ->map(fn ($row) => [
                'label' => $row['stockPool'] ?? 'N/A',
                'qty'   => $this->num($row['totalQty'] ?? 0),
                'value' => $this->num($row['totalValue'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function stockConditionChart(array $stockConditionWise): array
    {
        return collect($stockConditionWise)
            ->map(fn ($row) => [
                'label' => $row['stockCondition'] ?? 'N/A',
                'qty'   => $this->num($row['totalQty'] ?? 0),
                'value' => $this->num($row['totalValue'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function productStockChart(array $productWise): array
    {
        return collect($productWise)
            ->sortByDesc(fn ($row) => $row['totalValue'] ?? 0)
            ->take(15)
            ->map(fn ($row) => [
                'label' => $row['productName'] ?? 'N/A',
                'qty'   => $this->num($row['totalQty'] ?? 0),
                'value' => $this->num($row['totalValue'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function sectorStockChart(array $sectorWise): array
    {
        return collect($sectorWise)
            ->map(fn ($row) => [
                'label' => $row['sectorName'] ?? 'N/A',
                'qty'   => $this->num($row['totalQty'] ?? 0),
                'value' => $this->num($row['totalValue'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Breakdown rows
    // ============================================================

    private function productWiseRows(array $f): array
    {
        $stock = DB::table('stocks as s')
            ->leftJoin('products as p', 'p.id', '=', 's.productId')
            ->selectRaw('s."productId" as product_id')
            ->selectRaw('MAX(p."productName") as product_name')
            // total_qty is physical on-hand (includes in_custody); available_qty is issuable pool only
            ->selectRaw('COALESCE(SUM(s.quantity), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(CASE WHEN s."stockPool" = \'available\' THEN s."availableQty" ELSE 0 END), 0) as available_qty')
            ->selectRaw('COALESCE(SUM(s."reservedQty"), 0) as reserved_qty')
            ->selectRaw('COALESCE(SUM(s."totalValue"), 0) as total_value')
            ->whereNull('s.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('s.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('s.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('s.companyId', $f['companyIds']))
            ->groupBy('s.productId')
            ->get()
            ->keyBy('product_id');

        $issued = DB::table('material_issue_items as i')
            ->join('material_issues as m', 'm.id', '=', 'i.issueId')
            ->selectRaw('i."productId" as product_id')
            ->selectRaw('COALESCE(SUM(i."issuedQty"), 0) as issued_qty')
            ->whereBetween('m.issueDate', [$f['start'], $f['end']])
            ->whereNull('m.deleted_at')
            ->whereIn('m.status', $f['issueStatus'])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('m.sectorId', $f['sectorIds']))
            ->groupBy('i.productId')
            ->get()
            ->keyBy('product_id');

        $received = DB::table('stock_receive_details as d')
            ->join('stock_receives as r', 'r.id', '=', 'd.receiveId')
            ->selectRaw('d."productId" as product_id')
            ->selectRaw('COALESCE(SUM(d."receiveQty"), 0) as received_qty')
            ->whereBetween(DB::raw('COALESCE(r."invoiceDate", r.created_at::date)'), [$f['start'], $f['end']])
            ->whereNull('r.deleted_at')
            ->whereIn('r.status', $f['receiveStatus'])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('r.receiveStore', $f['sectorIds']))
            ->groupBy('d.productId')
            ->get()
            ->keyBy('product_id');

        return $stock->map(function ($row, $productId) use ($issued, $received) {
            return [
                'productId'    => (int) $productId,
                'productName'  => $row->product_name ?? 'N/A',
                'totalQty'     => $this->num($row->total_qty),
                'availableQty' => $this->num($row->available_qty),
                'reservedQty'  => $this->num($row->reserved_qty),
                'totalValue'   => $this->num($row->total_value),
                'issuedQty'    => $this->num($issued[$productId]->issued_qty ?? 0),
                'receivedQty'  => $this->num($received[$productId]->received_qty ?? 0),
            ];
        })->values()->toArray();
    }

    private function sectorWiseRows(array $f): array
    {
        return DB::table('stocks as s')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->selectRaw('s."sectorId" as sector_id')
            ->selectRaw('MAX(sec.name) as sector_name')
            // total_qty is physical on-hand (includes in_custody); available_qty is issuable pool only
            ->selectRaw('COALESCE(SUM(s.quantity), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(CASE WHEN s."stockPool" = \'available\' THEN s."availableQty" ELSE 0 END), 0) as available_qty')
            ->selectRaw('COALESCE(SUM(s."reservedQty"), 0) as reserved_qty')
            ->selectRaw('COALESCE(SUM(s."inTransitQty"), 0) as in_transit_qty')
            ->selectRaw('COALESCE(SUM(s."totalValue"), 0) as total_value')
            ->selectRaw('COUNT(DISTINCT s."productId") as product_count')
            ->whereNull('s.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('s.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('s.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('s.companyId', $f['companyIds']))
            ->groupBy('s.sectorId')
            ->get()
            ->map(fn ($row) => [
                'sectorId'     => (int) $row->sector_id,
                'sectorName'   => $row->sector_name ?? 'N/A',
                'totalQty'     => $this->num($row->total_qty),
                'availableQty' => $this->num($row->available_qty),
                'reservedQty'  => $this->num($row->reserved_qty),
                'inTransitQty' => $this->num($row->in_transit_qty),
                'totalValue'   => $this->num($row->total_value),
                'productCount' => (int) $row->product_count,
            ])
            ->values()
            ->toArray();
    }

    private function custodyWiseRows(array $f): array
    {
        return DB::table('stock_custody_assignments as c')
            ->selectRaw('c."custodyType" as custody_type')
            ->selectRaw('COUNT(DISTINCT c.id) as count')
            ->selectRaw('COALESCE(SUM(c."assignedQty"), 0) as assigned_qty')
            ->selectRaw('COALESCE(SUM(c."returnedQty"), 0) as returned_qty')
            ->selectRaw('COALESCE(SUM(c."assignedQty" - c."returnedQty"), 0) as outstanding_qty')
            ->selectRaw('COALESCE(SUM(COALESCE(c."bookValue", c."unitCost" * c."assignedQty")), 0) as total_value')
            ->whereNull('c.deleted_at')
            ->where('c.status', 'active')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('c.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('c.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('c.companyId', $f['companyIds']))
            ->groupBy('c.custodyType')
            ->get()
            ->map(fn ($row) => [
                'custodyType'    => $row->custody_type,
                'count'          => (int) $row->count,
                'assignedQty'    => $this->num($row->assigned_qty),
                'returnedQty'    => $this->num($row->returned_qty),
                'outstandingQty' => $this->num($row->outstanding_qty),
                'totalValue'     => $this->num($row->total_value),
            ])
            ->values()
            ->toArray();
    }

    private function stockConditionWiseRows(array $f): array
    {
        return DB::table('stocks as s')
            ->selectRaw('s."stockCondition" as stock_condition')
            ->selectRaw('COALESCE(SUM(s.quantity), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(s."totalValue"), 0) as total_value')
            ->whereNull('s.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('s.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('s.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('s.companyId', $f['companyIds']))
            ->groupBy('s.stockCondition')
            ->get()
            ->map(fn ($row) => [
                'stockCondition' => $row->stock_condition,
                'totalQty'       => $this->num($row->total_qty),
                'totalValue'     => $this->num($row->total_value),
            ])
            ->values()
            ->toArray();
    }

    private function stockPoolWiseRows(array $f): array
    {
        $rows = DB::table('stocks as s')
            ->selectRaw('s."stockPool" as stock_pool')
            ->selectRaw('COALESCE(SUM(s.quantity), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(s."totalValue"), 0) as total_value')
            ->whereNull('s.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('s.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('s.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('s.companyId', $f['companyIds']))
            ->groupBy('s.stockPool')
            ->get()
            ->map(fn ($row) => [
                'stockPool'  => $row->stock_pool,
                'totalQty'   => $this->num($row->total_qty),
                'totalValue' => $this->num($row->total_value),
            ])
            ->values();

        // Always surface the in_custody bucket so custody-backed stock is
        // visible as its own pool slice even when no rows currently exist.
        if ($rows->where('stockPool', 'in_custody')->isEmpty()) {
            $rows->push([
                'stockPool'  => 'in_custody',
                'totalQty'   => 0.0,
                'totalValue' => 0.0,
            ]);
        }

        return $rows->toArray();
    }

    private function valuationRows(array $f): array
    {
        return DB::table('stock_valuations as v')
            ->leftJoin('products as p', 'p.id', '=', 'v.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'v.sectorId')
            ->selectRaw('v."productId" as product_id')
            ->selectRaw('MAX(p."productName") as product_name')
            ->selectRaw('v."sectorId" as sector_id')
            ->selectRaw('MAX(sec.name) as sector_name')
            ->selectRaw('MAX(v.method) as method')
            ->selectRaw('COALESCE(SUM(v.quantity), 0) as quantity')
            ->selectRaw('COALESCE(SUM(v."totalValue"), 0) as total_value')
            ->selectRaw('COALESCE(AVG(v."unitCost"), 0) as avg_unit_cost')
            ->whereBetween('v.valuationDate', [$f['start'], $f['end']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('v.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('v.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('v.companyId', $f['companyIds']))
            ->groupBy('v.productId', 'v.sectorId')
            ->get()
            ->map(fn ($row) => [
                'productId'   => (int) $row->product_id,
                'productName' => $row->product_name ?? 'N/A',
                'sectorId'    => (int) $row->sector_id,
                'sectorName'  => $row->sector_name ?? 'N/A',
                'method'      => $row->method,
                'quantity'    => $this->num($row->quantity),
                'totalValue'  => $this->num($row->total_value),
                'avgUnitCost' => $this->num($row->avg_unit_cost),
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Vehicle / User stock (custody)
    // ============================================================

    private function vehicleStockRows(array $f, int $limit = 20): array
    {
        return DB::table('stock_custody_assignments as c')
            ->join('vehicles as v', function ($join) {
                // Vehicle custody may be keyed by the local vehicles.id or
                // the external transport id — join on either form.
                $join->on('v.id', '=', 'c.custodyHolderId')
                    ->orOn('v.externalTransportId', '=', 'c.custodyHolderId');
            })
            ->leftJoin('products as p', 'p.id', '=', 'c.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'c.sectorId')
            ->selectRaw('v.id as vehicle_id')
            ->selectRaw('v."vehicleNo" as vehicle_no')
            ->selectRaw('c."productId" as product_id')
            ->selectRaw('p."productName" as product_name')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('c."assignedQty" as assigned_qty')
            ->selectRaw('c."returnedQty" as returned_qty')
            ->selectRaw('(c."assignedQty" - c."returnedQty") as outstanding_qty')
            ->selectRaw('COALESCE(c."bookValue", c."unitCost" * c."assignedQty") as total_value')
            ->selectRaw('c."stockCondition" as stock_condition')
            ->selectRaw('c.status')
            ->selectRaw('c."assignedAt" as assigned_at')
            ->where('c.custodyType', 'vehicle')
            ->whereNull('c.deleted_at')
            ->where('c.status', 'active')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('c.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('c.productId', $f['productIds']))
            ->when($f['vehicleIds'], function ($q) use ($f) {
                // Expand each requested vehicle id into both id spaces
                // (local vehicles.id and external transport id).
                $holderIds = collect($f['vehicleIds'])
                    ->flatMap(fn ($id) => app(\App\Services\Integration\TransportVehicleEnsureService::class)
                        ->custodyHolderIds((int) $id))
                    ->unique()
                    ->values()
                    ->all();

                $q->whereIn('c.custodyHolderId', $holderIds);
            })
            ->orderByDesc(DB::raw('(c."assignedQty" - c."returnedQty")'))
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'vehicleId'      => (int) $row->vehicle_id,
                'vehicleNo'      => $row->vehicle_no,
                'productId'      => (int) $row->product_id,
                'productName'    => $row->product_name ?? 'N/A',
                'sectorName'     => $row->sector_name ?? 'N/A',
                'assignedQty'    => $this->num($row->assigned_qty),
                'returnedQty'    => $this->num($row->returned_qty),
                'outstandingQty' => $this->num($row->outstanding_qty),
                'totalValue'     => $this->num($row->total_value),
                'stockCondition' => $row->stock_condition,
                'status'         => $row->status,
                'assignedAt'     => $row->assigned_at,
            ])
            ->values()
            ->toArray();
    }

    private function userStockRows(array $f, int $limit = 20): array
    {
        return DB::table('stock_custody_assignments as c')
            ->join('users as u', 'u.id', '=', 'c.custodyHolderId')
            ->leftJoin('products as p', 'p.id', '=', 'c.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'c.sectorId')
            ->selectRaw('u.id as user_id')
            ->selectRaw('u.name as user_name')
            ->selectRaw('c."productId" as product_id')
            ->selectRaw('p."productName" as product_name')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('c."assignedQty" as assigned_qty')
            ->selectRaw('c."returnedQty" as returned_qty')
            ->selectRaw('(c."assignedQty" - c."returnedQty") as outstanding_qty')
            ->selectRaw('COALESCE(c."bookValue", c."unitCost" * c."assignedQty") as total_value')
            ->selectRaw('c."stockCondition" as stock_condition')
            ->selectRaw('c.status')
            ->selectRaw('c."assignedAt" as assigned_at')
            ->where('c.custodyType', 'user')
            ->whereNull('c.deleted_at')
            ->where('c.status', 'active')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('c.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('c.productId', $f['productIds']))
            ->when($f['userIds'], fn ($q) => $q->whereIn('c.custodyHolderId', $f['userIds']))
            ->orderByDesc(DB::raw('(c."assignedQty" - c."returnedQty")'))
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'userId'         => (int) $row->user_id,
                'userName'       => $row->user_name,
                'productId'      => (int) $row->product_id,
                'productName'    => $row->product_name ?? 'N/A',
                'sectorName'     => $row->sector_name ?? 'N/A',
                'assignedQty'    => $this->num($row->assigned_qty),
                'returnedQty'    => $this->num($row->returned_qty),
                'outstandingQty' => $this->num($row->outstanding_qty),
                'totalValue'     => $this->num($row->total_value),
                'stockCondition' => $row->stock_condition,
                'status'         => $row->status,
                'assignedAt'     => $row->assigned_at,
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Top performers
    // ============================================================

    private function topStockByValue(array $f, int $limit = 10): array
    {
        return DB::table('stocks as s')
            ->leftJoin('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->selectRaw('s."productId" as product_id')
            ->selectRaw('MAX(p."productName") as product_name')
            ->selectRaw('MAX(sec.name) as sector_name')
            ->selectRaw('COALESCE(SUM(s.quantity), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(s."totalValue"), 0) as total_value')
            ->whereNull('s.deleted_at')
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('s.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('s.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('s.companyId', $f['companyIds']))
            ->groupBy('s.productId')
            ->orderByDesc(DB::raw('COALESCE(SUM(s."totalValue"), 0)'))
            ->limit($limit)
            ->get()
            ->map(fn ($row, $index) => [
                'rank'        => $index + 1,
                'productId'   => (int) $row->product_id,
                'productName' => $row->product_name ?? 'N/A',
                'sectorName'  => $row->sector_name ?? 'N/A',
                'totalQty'    => $this->num($row->total_qty),
                'totalValue'  => $this->num($row->total_value),
            ])
            ->values()
            ->toArray();
    }

    private function topMovingProducts(array $productWise, int $limit = 10): array
    {
        return collect($productWise)
            ->filter(fn ($row) => (float) ($row['issuedQty'] ?? 0) > 0)
            ->sortByDesc(fn ($row) => (float) ($row['issuedQty'] ?? 0))
            ->take($limit)
            ->values()
            ->map(fn ($row, $index) => [
                'rank'        => $index + 1,
                'productId'   => $row['productId'] ?? null,
                'productName' => $row['productName'] ?? 'N/A',
                'issuedQty'   => $this->num($row['issuedQty'] ?? 0),
                'receivedQty' => $this->num($row['receivedQty'] ?? 0),
                'totalQty'    => $this->num($row['totalQty'] ?? 0),
            ])
            ->toArray();
    }

    private function lowStockAlerts(array $f, int $limit = 10): array
    {
        return DB::table('stock_alerts as a')
            ->leftJoin('products as p', 'p.id', '=', 'a.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'a.sectorId')
            ->selectRaw('a.id')
            ->selectRaw('a."productId" as product_id')
            ->selectRaw('p."productName" as product_name')
            ->selectRaw('a."sectorId" as sector_id')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('a."alertType" as alert_type')
            ->selectRaw('a."currentQty" as current_qty')
            ->selectRaw('a."thresholdQty" as threshold_qty')
            ->selectRaw('a."reorderQty" as reorder_qty')
            ->selectRaw('a.severity')
            ->selectRaw('a.status')
            ->selectRaw('a.created_at')
            ->whereIn('a.alertType', ['low_stock', 'out_of_stock'])
            ->whereIn('a.status', $f['alertStatus'])
            ->when($f['alertSeverity'], fn ($q) => $q->whereIn('a.severity', $f['alertSeverity']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('a.companyId', $f['companyIds']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('a.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('a.productId', $f['productIds']))
            ->orderBy('a.currentQty')
            ->limit($limit)
            ->get()
            ->map(fn ($row, $index) => [
                'rank'         => $index + 1,
                'productId'    => (int) $row->product_id,
                'productName'  => $row->product_name ?? 'N/A',
                'sectorName'   => $row->sector_name ?? 'N/A',
                'alertType'    => $row->alert_type,
                'currentQty'   => $this->num($row->current_qty),
                'thresholdQty' => $this->num($row->threshold_qty),
                'reorderQty'   => $this->num($row->reorder_qty),
                'severity'     => $row->severity,
                'status'       => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function expiringSoonStock(array $f, int $limit = 10): array
    {
        // Keep this an issuable-stock figure: the view exposes stockPool so
        // in-custody / quarantined rows are excluded without a join.
        return DB::table('view_scm_expiring_stock as v')
            ->where('v.stockPool', 'available')
            ->selectRaw('v."stockId"')
            ->selectRaw('v."productId"')
            ->selectRaw('v."productName"')
            ->selectRaw('v.sku')
            ->selectRaw('v."sectorName"')
            ->selectRaw('v.quantity')
            ->selectRaw('v."availableQty"')
            ->selectRaw('v."batchNo"')
            ->selectRaw('v."lotNo"')
            ->selectRaw('v."expiryDate"')
            ->selectRaw('v."daysToExpiry"')
            ->selectRaw('v."totalValue"')
            ->whereBetween('v.daysToExpiry', [0, $f['expiryWithinDays']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('v.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('v.productId', $f['productIds']))
            ->when($f['companyIds'], fn ($q) => $q->whereIn('v.companyId', $f['companyIds']))
            ->orderBy('v.daysToExpiry')
            ->limit($limit)
            ->get()
            ->map(fn ($row, $index) => [
                'rank'         => $index + 1,
                'stockId'      => (int) $row->stockId,
                'productId'    => (int) $row->productId,
                'productName'  => $row->productName ?? 'N/A',
                'sku'          => $row->sku,
                'sectorName'   => $row->sectorName ?? 'N/A',
                'quantity'     => $this->num($row->quantity),
                'availableQty' => $this->num($row->availableQty),
                'batchNo'      => $row->batchNo,
                'lotNo'        => $row->lotNo,
                'expiryDate'   => $row->expiryDate,
                'daysToExpiry' => (int) $row->daysToExpiry,
                'totalValue'   => $this->num($row->totalValue),
            ])
            ->values()
            ->toArray();
    }

    private function highestValueSectors(array $sectorWise, int $limit = 10): array
    {
        return collect($sectorWise)
            ->filter(fn ($row) => (float) ($row['totalValue'] ?? 0) > 0)
            ->sortByDesc(fn ($row) => (float) ($row['totalValue'] ?? 0))
            ->take($limit)
            ->values()
            ->map(fn ($row, $index) => [
                'rank'         => $index + 1,
                'sectorId'     => $row['sectorId'] ?? null,
                'sectorName'   => $row['sectorName'] ?? 'N/A',
                'totalQty'     => $this->num($row['totalQty'] ?? 0),
                'totalValue'   => $this->num($row['totalValue'] ?? 0),
                'productCount' => (int) ($row['productCount'] ?? 0),
            ])
            ->toArray();
    }

    // ============================================================
    // Recent activities (last 10)
    // ============================================================

    private function last10Transfers(array $f): array
    {
        return DB::table('stock_transfers as t')
            ->leftJoin('sectors as fs', 'fs.id', '=', 't.fromSectorId')
            ->leftJoin('sectors as ts', 'ts.id', '=', 't.toSectorId')
            ->selectRaw('t.id')
            ->selectRaw('t."transferNo" as transfer_no')
            ->selectRaw('t."transferDate" as transfer_date')
            ->selectRaw('fs.name as from_sector')
            ->selectRaw('ts.name as to_sector')
            ->selectRaw('t."totalItems" as total_items')
            ->selectRaw('t."totalQty" as total_qty')
            ->selectRaw('t."totalValue" as total_value')
            ->selectRaw('t.status')
            ->whereNull('t.deleted_at')
            ->whereBetween('t.transferDate', [$f['start'], $f['end']])
            ->when($f['sectorIds'], function ($q) use ($f) {
                $q->where(function ($qq) use ($f) {
                    $qq->whereIn('t.fromSectorId', $f['sectorIds'])
                       ->orWhereIn('t.toSectorId', $f['sectorIds']);
                });
            })
            ->orderByDesc('t.transferDate')
            ->orderByDesc('t.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'           => (int) $row->id,
                'transferNo'   => $row->transfer_no,
                'transferDate' => $row->transfer_date,
                'fromSector'   => $row->from_sector ?? 'N/A',
                'toSector'     => $row->to_sector ?? 'N/A',
                'totalItems'   => (int) $row->total_items,
                'totalQty'     => $this->num($row->total_qty),
                'totalValue'   => $this->num($row->total_value),
                'status'       => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function last10Receives(array $f): array
    {
        return DB::table('stock_receives as r')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'r.receiveStore')
            ->selectRaw('r.id')
            ->selectRaw('r."invoiceNo" as invoice_no')
            ->selectRaw('COALESCE(r."invoiceDate", r.created_at::date) as receive_date')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('r.status')
            ->whereNull('r.deleted_at')
            ->whereBetween(DB::raw('COALESCE(r."invoiceDate", r.created_at::date)'), [$f['start'], $f['end']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('r.receiveStore', $f['sectorIds']))
            ->orderByDesc(DB::raw('COALESCE(r."invoiceDate", r.created_at::date)'))
            ->orderByDesc('r.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'          => (int) $row->id,
                'invoiceNo'   => $row->invoice_no,
                'receiveDate' => $row->receive_date,
                'sectorName'  => $row->sector_name ?? 'N/A',
                'status'      => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function last10Issues(array $f): array
    {
        return DB::table('material_issues as m')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'm.sectorId')
            ->selectRaw('m.id')
            ->selectRaw('m."issueNo" as issue_no')
            ->selectRaw('m."issueDate" as issue_date')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('m."totalItems" as total_items')
            ->selectRaw('m."totalQty" as total_qty')
            ->selectRaw('m."totalValue" as total_value')
            ->selectRaw('m.status')
            ->whereNull('m.deleted_at')
            ->whereBetween('m.issueDate', [$f['start'], $f['end']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('m.sectorId', $f['sectorIds']))
            ->orderByDesc('m.issueDate')
            ->orderByDesc('m.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'         => (int) $row->id,
                'issueNo'    => $row->issue_no,
                'issueDate'  => $row->issue_date,
                'sectorName' => $row->sector_name ?? 'N/A',
                'totalItems' => (int) $row->total_items,
                'totalQty'   => $this->num($row->total_qty),
                'totalValue' => $this->num($row->total_value),
                'status'     => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function last10Returns(array $f): array
    {
        return DB::table('material_returns as m')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'm.sectorId')
            ->selectRaw('m.id')
            ->selectRaw('m."returnNo" as return_no')
            ->selectRaw('m."returnDate" as return_date')
            ->selectRaw('sec.name as sector_name')
            ->selectRaw('m."totalItems" as total_items')
            ->selectRaw('m."totalQty" as total_qty')
            ->selectRaw('m."totalValue" as total_value')
            ->selectRaw('m.status')
            ->whereNull('m.deleted_at')
            ->whereBetween('m.returnDate', [$f['start'], $f['end']])
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('m.sectorId', $f['sectorIds']))
            ->orderByDesc('m.returnDate')
            ->orderByDesc('m.id')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'         => (int) $row->id,
                'returnNo'   => $row->return_no,
                'returnDate' => $row->return_date,
                'sectorName' => $row->sector_name ?? 'N/A',
                'totalItems' => (int) $row->total_items,
                'totalQty'   => $this->num($row->total_qty),
                'totalValue' => $this->num($row->total_value),
                'status'     => $row->status,
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Alert status counts
    // ============================================================

    private function alertStatusCounts(array $f): array
    {
        $row = DB::table('stock_alerts as a')
            ->selectRaw("COUNT(DISTINCT CASE WHEN a.status = 'active' THEN a.id END) as active")
            ->selectRaw("COUNT(DISTINCT CASE WHEN a.\"alertType\" = 'low_stock' AND a.status = 'active' THEN a.id END) as low_stock")
            ->selectRaw("COUNT(DISTINCT CASE WHEN a.\"alertType\" = 'out_of_stock' AND a.status = 'active' THEN a.id END) as out_of_stock")
            ->selectRaw("COUNT(DISTINCT CASE WHEN a.\"alertType\" = 'expiring_soon' AND a.status = 'active' THEN a.id END) as expiring_soon")
            ->selectRaw("COUNT(DISTINCT CASE WHEN a.severity = 'critical' AND a.status = 'active' THEN a.id END) as critical")
            ->when($f['companyIds'], fn ($q) => $q->whereIn('a.companyId', $f['companyIds']))
            ->when($f['sectorIds'], fn ($q) => $q->whereIn('a.sectorId', $f['sectorIds']))
            ->when($f['productIds'], fn ($q) => $q->whereIn('a.productId', $f['productIds']))
            ->first();

        return [
            'active'       => (int) ($row->active ?? 0),
            'lowStock'     => (int) ($row->low_stock ?? 0),
            'outOfStock'   => (int) ($row->out_of_stock ?? 0),
            'expiringSoon' => (int) ($row->expiring_soon ?? 0),
            'critical'     => (int) ($row->critical ?? 0),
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
