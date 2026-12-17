<?php

namespace App\Services\Dashboard;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;


class QcReceivingDashboardReportService
{
    private const GRN_ACTIVE_STATUS = [
        'received', 'pending_qc', 'qc_in_progress', 'qc_completed',
        'putaway_pending', 'putaway_in_progress', 'completed',
    ];

    private const QC_ACTIVE_STATUS = [
        'pending', 'in_progress', 'completed', 'received',
    ];

    private const INVOICE_ACTIVE_STATUS = [
        'pending_verification', 'verified', 'three_way_match_pending', 'matched',
        'mismatch', 'pending_approval', 'approved', 'scheduled_for_payment',
        'partially_paid', 'fully_paid', 'disputed',
    ];

    public function index(array $request): array
    {
        $f = $this->filters($request);

        $bucket = [];

        foreach ($this->grnRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'grn', [
                'count'         => (int) $r->count,
                'receivedQty'   => $this->num($r->received_qty),
                'acceptedQty'   => $this->num($r->accepted_qty),
                'rejectedQty'   => $this->num($r->rejected_qty),
                'pendingQcQty'  => $this->num($r->pending_qc_qty),
                'grnValue'      => $this->num($r->grn_value),
            ]);
        }

        foreach ($this->qcInspectionRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'qcInspection', [
                'count'      => (int) $r->count,
                'receivedQty' => $this->num($r->received_qty),
                'sampleQty'  => $this->num($r->sample_qty),
                'passedQty'  => $this->num($r->passed_qty),
                'failedQty'  => $this->num($r->failed_qty),
                'pendingQty' => $this->num($r->pending_qty),
            ]);
        }

        foreach ($this->qcFailedItemRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'qcFailedItems', [
                'count'        => (int) $r->count,
                'failedQty'    => $this->num($r->failed_qty),
                'returnedQty'  => $this->num($r->returned_qty),
                'failedValue'  => $this->num($r->failed_value),
            ]);
        }

        foreach ($this->supplierInvoiceRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'supplierInvoice', [
                'count'        => (int) $r->count,
                'amount'       => $this->num($r->amount),
                'paidAmount'   => $this->num($r->paid_amount),
                'balanceAmount' => $this->num($r->balance_amount),
            ]);
        }

        $dateWiseData = $this->fillDateRange($bucket, $f);
        $summary      = $this->summary($dateWiseData);

        $vendorWise      = $f['withBreakdowns'] ? $this->vendorWiseRows($f) : [];
        $productWise     = $f['withBreakdowns'] ? $this->productWiseRows($f) : [];
        $qcDepartmentWise = $f['withBreakdowns'] ? $this->qcDepartmentWiseRows($f) : [];
        $sectorWise      = $f['withBreakdowns'] ? $this->sectorWiseRows($f) : [];

        $threeWayMatch = $this->threeWayMatchRows($f);

        $topVendorsByGrnValue    = $this->topVendorsByGrnValue($vendorWise, 10);
        $topVendorsByRejectRate  = $this->topVendorsByRejectRate($vendorWise, 10);
        $worstProductsByFailRate = $this->worstProductsByFailRate($productWise, 10);

        $last10Grns            = $this->last10Grns($f);
        $last10QcInspections   = $this->last10QcInspections($f);
        $last10QcFailedItems   = $this->last10QcFailedItems($f);
        $last10SupplierInvoices = $this->last10SupplierInvoices($f);

        return [
            'filters' => [
                'startDate'  => $f['start'],
                'endDate'    => $f['end'],
                'start_date' => $f['start'],
                'end_date'   => $f['end'],

                'companyIds'     => $f['companyIds'],
                'sectorIds'      => $f['sectorIds'],
                'vendorIds'      => $f['vendorIds'],
                'productIds'     => $f['productIds'],
                'categoryIds'    => $f['categoryIds'],
                'qcDepartmentIds' => $f['qcDepartmentIds'],

                'grnStatus'     => $f['grnStatus'],
                'qcStatus'      => $f['qcStatus'],
                'invoiceStatus' => $f['invoiceStatus'],

                'groupBy'        => $f['groupBy'],
                'withBreakdowns' => $f['withBreakdowns'],
            ],

            'receivingQcOverview' => [
                'cards'            => $this->overviewCards($summary),
                'financialSummary' => $this->financialSummary($summary),
            ],

            'dateWiseReceivingQc' => [
                'chart' => $this->dateWiseChart($dateWiseData),
                'table' => $dateWiseData,
            ],

            'qcPerformance' => [
                'cards' => $this->qcPerformanceCards($summary),
                'chart' => $this->qcPerformanceChart($dateWiseData),
            ],

            'threeWayMatch' => [
                'cards' => $this->threeWayMatchCards($threeWayMatch),
                'table' => $threeWayMatch,
            ],

            'vendorQcPerformance' => [
                'chart' => $this->vendorChart($vendorWise),
                'table' => $vendorWise,
            ],

            'productQcPerformance' => [
                'chart' => $this->productChart($productWise),
                'table' => $productWise,
            ],

            'qcDepartmentPerformance' => [
                'table' => $qcDepartmentWise,
            ],

            'sectorWiseReceiving' => [
                'table' => $sectorWise,
            ],

            'topPerformers' => [
                'topVendorsByGrnValue'    => $topVendorsByGrnValue,
                'topVendorsByRejectRate'  => $topVendorsByRejectRate,
                'worstProductsByFailRate' => $worstProductsByFailRate,
            ],

            'recentActivities' => [
                'last10Grns'             => $last10Grns,
                'last10QcInspections'    => $last10QcInspections,
                'last10QcFailedItems'    => $last10QcFailedItems,
                'last10SupplierInvoices' => $last10SupplierInvoices,
            ],

            'summary' => $summary,
            'data'    => $dateWiseData,
        ];
    }

    /* ----------------------------------------------------------------
     | Cards / Financial summary
     * ---------------------------------------------------------------- */

    private function overviewCards(array $summary): array
    {
        return [
            ['key' => 'grnCount', 'label' => 'GRNs', 'value' => (int) ($summary['grnCount'] ?? 0)],
            ['key' => 'receivedQty', 'label' => 'Received Qty', 'value' => $this->num($summary['receivedQty'] ?? 0)],
            ['key' => 'acceptedQty', 'label' => 'Accepted Qty', 'value' => $this->num($summary['acceptedQty'] ?? 0)],
            ['key' => 'rejectedQty', 'label' => 'Rejected Qty', 'value' => $this->num($summary['rejectedQty'] ?? 0)],
            ['key' => 'grnValue', 'label' => 'GRN Value', 'value' => $this->num($summary['grnValue'] ?? 0)],

            ['key' => 'qcPassRate', 'label' => 'QC Pass Rate %', 'value' => $this->num($summary['qcPassRate'] ?? 0)],
            ['key' => 'qcFailedQty', 'label' => 'QC Failed Qty', 'value' => $this->num($summary['qcFailedQty'] ?? 0)],
            ['key' => 'qcPendingQty', 'label' => 'Pending QC Qty', 'value' => $this->num($summary['qcPendingQty'] ?? 0)],

            ['key' => 'invoiceCount', 'label' => 'Supplier Invoices', 'value' => (int) ($summary['invoiceCount'] ?? 0)],
            ['key' => 'invoiceAmount', 'label' => 'Invoice Value', 'value' => $this->num($summary['invoiceAmount'] ?? 0)],
            ['key' => 'outstandingPayable', 'label' => 'Outstanding Payable', 'value' => $this->num($summary['outstandingPayable'] ?? 0)],
        ];
    }

    private function financialSummary(array $summary): array
    {
        $grnValue     = $this->num($summary['grnValue'] ?? 0);
        $invoiceAmount = $this->num($summary['invoiceAmount'] ?? 0);
        $paidAmount   = $this->num($summary['paidAmount'] ?? 0);
        $outstanding  = $this->num($summary['outstandingPayable'] ?? 0);
        $failedValue  = $this->num($summary['qcFailedValue'] ?? 0);

        return [
            'grnValue'           => $grnValue,
            'invoiceAmount'      => $invoiceAmount,
            'paidAmount'         => $paidAmount,
            'outstandingPayable' => $outstanding,
            'qcFailedValue'      => $failedValue,

            'chart' => [
                ['label' => 'GRN Value', 'value' => $grnValue],
                ['label' => 'Invoice Value', 'value' => $invoiceAmount],
                ['label' => 'Paid Amount', 'value' => $paidAmount],
                ['label' => 'Outstanding Payable', 'value' => $outstanding],
                ['label' => 'QC Failed Value', 'value' => $failedValue],
            ],
        ];
    }

    private function qcPerformanceCards(array $summary): array
    {
        return [
            ['key' => 'inspectionCount', 'label' => 'Inspections', 'value' => (int) ($summary['qcInspectionCount'] ?? 0)],
            ['key' => 'passedQty', 'label' => 'Passed Qty', 'value' => $this->num($summary['qcPassedQty'] ?? 0)],
            ['key' => 'failedQty', 'label' => 'Failed Qty', 'value' => $this->num($summary['qcFailedQty'] ?? 0)],
            ['key' => 'pendingQty', 'label' => 'Pending Qty', 'value' => $this->num($summary['qcPendingQty'] ?? 0)],
            ['key' => 'passRate', 'label' => 'Pass Rate %', 'value' => $this->num($summary['qcPassRate'] ?? 0)],
        ];
    }

    private function qcPerformanceChart(array $dateWiseData): array
    {
        return collect($dateWiseData)
            ->map(fn ($row) => [
                'label'      => $row['date'],
                'passedQty'  => $this->num($row['qcInspection']['passedQty'] ?? 0),
                'failedQty'  => $this->num($row['qcInspection']['failedQty'] ?? 0),
                'pendingQty' => $this->num($row['qcInspection']['pendingQty'] ?? 0),
                'passRate'   => $this->passRate(
                    $row['qcInspection']['passedQty'] ?? 0,
                    $row['qcInspection']['failedQty'] ?? 0
                ),
            ])
            ->values()
            ->toArray();
    }

    private function threeWayMatchCards(array $threeWayMatch): array
    {
        $matched     = collect($threeWayMatch)->where('status', 'matched')->count();
        $discrepancy = collect($threeWayMatch)->where('status', 'discrepancy')->count();
        $pending     = collect($threeWayMatch)->where('status', 'pending')->count();

        return [
            ['key' => 'totalMatches', 'label' => 'Total 3-Way Matches', 'value' => count($threeWayMatch)],
            ['key' => 'matched', 'label' => 'Matched', 'value' => $matched],
            ['key' => 'discrepancy', 'label' => 'Discrepancy', 'value' => $discrepancy],
            ['key' => 'pending', 'label' => 'Pending', 'value' => $pending],
        ];
    }

    private function dateWiseChart(array $dateWiseData): array
    {
        return collect($dateWiseData)
            ->map(fn ($row) => [
                'label'         => $row['date'],
                'grnCount'      => (int) ($row['grn']['count'] ?? 0),
                'receivedQty'   => $this->num($row['grn']['receivedQty'] ?? 0),
                'rejectedQty'   => $this->num($row['grn']['rejectedQty'] ?? 0),
                'grnValue'      => $this->num($row['grn']['grnValue'] ?? 0),
                'invoiceAmount' => $this->num($row['supplierInvoice']['amount'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function vendorChart(array $vendorWise): array
    {
        return collect($vendorWise)
            ->map(fn ($row) => [
                'label'      => $row['vendorName'] ?? 'N/A',
                'grnValue'   => $this->num($row['grnValue'] ?? 0),
                'rejectRate' => $this->num($row['rejectRate'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function productChart(array $productWise): array
    {
        return collect($productWise)
            ->map(fn ($row) => [
                'label'    => $row['productName'] ?? 'N/A',
                'failedQty' => $this->num($row['failedQty'] ?? 0),
                'failRate'  => $this->num($row['failRate'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Date-wise raw row fetchers
     * ---------------------------------------------------------------- */

    private function grnRows(array $f)
    {
        // received/accepted/rejected/pending totals live on the GRN header itself,
        // so aggregate those directly and bring in per-GRN value via a pre-aggregated
        // subquery (avoids row fan-out from joining grn_items directly).
        $grnValueSub = DB::table('grn_items')
            ->select('grnId')
            ->selectRaw('SUM("totalAmount") as grn_value')
            ->groupBy('grnId');

        $q = DB::table('goods_receive_notes as grn')
            ->leftJoinSub($grnValueSub, 'gv', fn ($join) => $join->on('gv.grnId', '=', DB::raw('grn.id')))
            ->selectRaw('grn."grnDate" as report_date')
            ->selectRaw('COUNT(DISTINCT grn.id) as count')
            ->selectRaw('COALESCE(SUM(grn."totalReceivedQty"), 0) as received_qty')
            ->selectRaw('COALESCE(SUM(grn."totalAcceptedQty"), 0) as accepted_qty')
            ->selectRaw('COALESCE(SUM(grn."totalRejectedQty"), 0) as rejected_qty')
            ->selectRaw('COALESCE(SUM(grn."totalPendingQcQty"), 0) as pending_qc_qty')
            ->selectRaw('COALESCE(SUM(gv.grn_value), 0) as grn_value')
            ->whereBetween('grn.grnDate', [$f['start'], $f['end']])
            ->whereNull('grn.deleted_at')
            ->whereIn('grn.status', $f['grnStatus']);

        $this->applyHeaderFilters($q, $f, 'grn');

        if ($f['vendorIds']) {
            $q->whereIn('grn.vendorId', $f['vendorIds']);
        }
        $this->applyItemExistsFilter($q, $f, 'grn_items', 'grnId', 'grn');

        return $q->groupBy('grn.grnDate')->get();
    }

    private function qcInspectionRows(array $f)
    {
        $q = DB::table('qc_inspections as qi')
            ->selectRaw('COALESCE(qi."inspectedAt", qi.created_at)::date as report_date')
            ->selectRaw('COUNT(DISTINCT qi.id) as count')
            ->selectRaw('COALESCE(SUM(qi."receivedQty"), 0) as received_qty')
            ->selectRaw('COALESCE(SUM(qi."sampleQty"), 0) as sample_qty')
            ->selectRaw('COALESCE(SUM(qi."passedQty"), 0) as passed_qty')
            ->selectRaw('COALESCE(SUM(qi."failedQty"), 0) as failed_qty')
            ->selectRaw('COALESCE(SUM(qi."pendingQty"), 0) as pending_qty')
            ->whereBetween(DB::raw('COALESCE(qi."inspectedAt", qi.created_at)::date'), [$f['start'], $f['end']])
            ->whereNull('qi.deleted_at')
            ->whereIn('qi.status', $f['qcStatus']);

        $this->applyHeaderFilters($q, $f, 'qi');

        if ($f['productIds']) {
            $q->whereIn('qi.productId', $f['productIds']);
        }
        if ($f['qcDepartmentIds']) {
            $q->whereIn('qi.qcDepartmentId', $f['qcDepartmentIds']);
        }

        return $q->groupBy(DB::raw('COALESCE(qi."inspectedAt", qi.created_at)::date'))->get();
    }

    private function qcFailedItemRows(array $f)
    {
        $q = DB::table('qc_failed_items as qf')
            ->selectRaw('COALESCE(qf."recordedAt", qf.created_at)::date as report_date')
            ->selectRaw('COUNT(DISTINCT qf.id) as count')
            ->selectRaw('COALESCE(SUM(qf."failedQty"), 0) as failed_qty')
            ->selectRaw('COALESCE(SUM(qf."returnedQty"), 0) as returned_qty')
            ->selectRaw('COALESCE(SUM(qf."failedQty" * qf."unitCost"), 0) as failed_value')
            ->whereBetween(DB::raw('COALESCE(qf."recordedAt", qf.created_at)::date'), [$f['start'], $f['end']]);

        $this->applyHeaderFilters($q, $f, 'qf');

        if ($f['vendorIds']) {
            $q->whereIn('qf.vendorId', $f['vendorIds']);
        }
        if ($f['productIds']) {
            $q->whereIn('qf.productId', $f['productIds']);
        }

        return $q->groupBy(DB::raw('COALESCE(qf."recordedAt", qf.created_at)::date'))->get();
    }

    private function supplierInvoiceRows(array $f)
    {
        $q = DB::table('supplier_invoices as si')
            ->selectRaw('si."invoiceDate" as report_date')
            ->selectRaw('COUNT(DISTINCT si.id) as count')
            ->selectRaw('COALESCE(SUM(si."grandTotal"), 0) as amount')
            ->selectRaw('COALESCE(SUM(si."paidAmount"), 0) as paid_amount')
            ->selectRaw('COALESCE(SUM(si."balanceAmount"), 0) as balance_amount')
            ->whereBetween('si.invoiceDate', [$f['start'], $f['end']])
            ->whereNull('si.deleted_at')
            ->whereIn('si.status', $f['invoiceStatus']);

        $this->applyHeaderFilters($q, $f, 'si');

        if ($f['vendorIds']) {
            $q->whereIn('si.vendorId', $f['vendorIds']);
        }
        $this->applyItemExistsFilter($q, $f, 'supplier_invoice_items', 'invoiceId', 'si');

        return $q->groupBy('si.invoiceDate')->get();
    }

    /* ----------------------------------------------------------------
     | Breakdown rows
     * ---------------------------------------------------------------- */

    private function vendorWiseRows(array $f): array
    {
        $grnValueSub = DB::table('grn_items')
            ->select('grnId')
            ->selectRaw('SUM("totalAmount") as grn_value')
            ->groupBy('grnId');

        $q = DB::table('goods_receive_notes as grn')
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('grn."vendorId"'))
            ->leftJoinSub($grnValueSub, 'gv', fn ($join) => $join->on('gv.grnId', '=', DB::raw('grn.id')))
            ->selectRaw('grn."vendorId" as vendor_id')
            ->selectRaw('MAX(COALESCE(v.display_name, v.legal_name, v.vendor_code)) as vendor_name')
            ->selectRaw('COUNT(DISTINCT grn.id) as grn_count')
            ->selectRaw('COALESCE(SUM(grn."totalReceivedQty"), 0) as received_qty')
            ->selectRaw('COALESCE(SUM(grn."totalRejectedQty"), 0) as rejected_qty')
            ->selectRaw('COALESCE(SUM(gv.grn_value), 0) as grn_value')
            ->whereBetween('grn.grnDate', [$f['start'], $f['end']])
            ->whereNull('grn.deleted_at')
            ->whereIn('grn.status', $f['grnStatus']);

        $this->applyHeaderFilters($q, $f, 'grn');

        if ($f['vendorIds']) {
            $q->whereIn('grn.vendorId', $f['vendorIds']);
        }

        return $q->groupBy('grn.vendorId')
            ->orderByDesc(DB::raw('SUM(grn."totalReceivedQty")'))
            ->get()
            ->map(fn ($row) => [
                'vendorId'     => (int) $row->vendor_id,
                'vendorName'   => $row->vendor_name ?? 'N/A',
                'grnCount'     => (int) $row->grn_count,
                'receivedQty'  => $this->num($row->received_qty),
                'rejectedQty'  => $this->num($row->rejected_qty),
                'grnValue'     => $this->num($row->grn_value),
                'rejectRate'   => $this->passRate($row->received_qty - $row->rejected_qty, $row->rejected_qty, true),
            ])
            ->values()
            ->toArray();
    }

    private function productWiseRows(array $f): array
    {
        $q = DB::table('qc_inspections as qi')
            ->leftJoin('products_view as p', DB::raw('p.id'), '=', DB::raw('qi."productId"'))
            ->selectRaw('qi."productId" as product_id')
            ->selectRaw('MAX(p."productName") as product_name')
            ->selectRaw('COALESCE(SUM(qi."passedQty"), 0) as passed_qty')
            ->selectRaw('COALESCE(SUM(qi."failedQty"), 0) as failed_qty')
            ->whereBetween(DB::raw('COALESCE(qi."inspectedAt", qi.created_at)::date'), [$f['start'], $f['end']])
            ->whereNull('qi.deleted_at')
            ->whereIn('qi.status', $f['qcStatus']);

        $this->applyHeaderFilters($q, $f, 'qi');

        if ($f['productIds']) {
            $q->whereIn('qi.productId', $f['productIds']);
        }
        if ($f['categoryIds']) {
            $q->whereIn('p.categoryId', $f['categoryIds']);
        }

        return $q->groupBy('qi.productId')
            ->orderByDesc(DB::raw('SUM(qi."failedQty")'))
            ->get()
            ->map(fn ($row) => [
                'productId'   => (int) $row->product_id,
                'productName' => $row->product_name ?? 'N/A',
                'passedQty'   => $this->num($row->passed_qty),
                'failedQty'   => $this->num($row->failed_qty),
                'failRate'    => $this->passRate($row->passed_qty, $row->failed_qty, true),
            ])
            ->values()
            ->toArray();
    }

    private function qcDepartmentWiseRows(array $f): array
    {
        $q = DB::table('qc_inspections as qi')
            ->leftJoin('qc_departments as d', DB::raw('d.id'), '=', DB::raw('qi."qcDepartmentId"'))
            ->selectRaw('qi."qcDepartmentId" as department_id')
            ->selectRaw('MAX(d.name) as department_name')
            ->selectRaw('COUNT(DISTINCT qi.id) as inspection_count')
            ->selectRaw('COALESCE(SUM(qi."passedQty"), 0) as passed_qty')
            ->selectRaw('COALESCE(SUM(qi."failedQty"), 0) as failed_qty')
            ->whereBetween(DB::raw('COALESCE(qi."inspectedAt", qi.created_at)::date'), [$f['start'], $f['end']])
            ->whereNull('qi.deleted_at')
            ->whereIn('qi.status', $f['qcStatus'])
            ->whereNotNull('qi.qcDepartmentId');

        $this->applyHeaderFilters($q, $f, 'qi');

        if ($f['qcDepartmentIds']) {
            $q->whereIn('qi.qcDepartmentId', $f['qcDepartmentIds']);
        }

        return $q->groupBy('qi.qcDepartmentId')
            ->orderByDesc(DB::raw('COUNT(DISTINCT qi.id)'))
            ->get()
            ->map(fn ($row) => [
                'departmentId'   => (int) $row->department_id,
                'departmentName' => $row->department_name ?? 'N/A',
                'inspectionCount' => (int) $row->inspection_count,
                'passedQty'      => $this->num($row->passed_qty),
                'failedQty'      => $this->num($row->failed_qty),
                'passRate'       => $this->passRate($row->passed_qty, $row->failed_qty),
            ])
            ->values()
            ->toArray();
    }

    private function sectorWiseRows(array $f): array
    {
        $q = DB::table('goods_receive_notes as grn')
            ->leftJoin('sectors as s', DB::raw('s.id'), '=', DB::raw('grn."sectorId"'))
            ->selectRaw('grn."sectorId" as sector_id')
            ->selectRaw('MAX(s.name) as sector_name')
            ->selectRaw('COUNT(DISTINCT grn.id) as grn_count')
            ->selectRaw('COALESCE(SUM(grn."totalReceivedQty"), 0) as received_qty')
            ->whereBetween('grn.grnDate', [$f['start'], $f['end']])
            ->whereNull('grn.deleted_at')
            ->whereIn('grn.status', $f['grnStatus']);

        $this->applyHeaderFilters($q, $f, 'grn');

        return $q->groupBy('grn.sectorId')
            ->orderByDesc(DB::raw('COUNT(DISTINCT grn.id)'))
            ->get()
            ->map(fn ($row) => [
                'sectorId'    => (int) $row->sector_id,
                'sectorName'  => $row->sector_name ?? 'N/A',
                'grnCount'    => (int) $row->grn_count,
                'receivedQty' => $this->num($row->received_qty),
            ])
            ->values()
            ->toArray();
    }

    private function threeWayMatchRows(array $f): array
    {
        $q = DB::table('three_way_matches as t')
            ->leftJoin('supplier_invoices as si', DB::raw('si.id'), '=', DB::raw('t."invoiceId"'))
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('si."vendorId"'))
            ->selectRaw('t.id, t."invoiceId", si."invoiceNo", t."poId", t."grnId", t.status,
                         t."qtyMatched", t."priceMatched", t."totalMatched", t."qtyVariance", t."priceVariance",
                         t."matchedAt", COALESCE(v.display_name, v.legal_name, v.vendor_code) as vendor_name')
            ->whereBetween(DB::raw('t."matchedAt"::date'), [$f['start'], $f['end']]);

        if ($f['companyIds']) {
            $q->whereIn('si.companyId', $f['companyIds']);
        }
        if ($f['vendorIds']) {
            $q->whereIn('si.vendorId', $f['vendorIds']);
        }

        return $q->orderByDesc('t.matchedAt')
            ->limit(200)
            ->get()
            ->map(fn ($row) => [
                'id'           => (int) $row->id,
                'invoiceId'    => (int) $row->invoiceId,
                'invoiceNo'    => $row->invoiceNo,
                'vendorName'   => $row->vendor_name,
                'poId'         => (int) $row->poId,
                'grnId'        => (int) $row->grnId,
                'status'       => $row->status,
                'qtyMatched'   => (bool) $row->qtyMatched,
                'priceMatched' => (bool) $row->priceMatched,
                'totalMatched' => (bool) $row->totalMatched,
                'qtyVariance'  => $this->num($row->qtyVariance),
                'priceVariance' => $this->num($row->priceVariance),
                'matchedAt'    => $row->matchedAt,
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Top performers
     * ---------------------------------------------------------------- */

    private function topVendorsByGrnValue(array $vendorWise, int $limit): array
    {
        return collect($vendorWise)->sortByDesc('grnValue')->take($limit)->values()->toArray();
    }

    private function topVendorsByRejectRate(array $vendorWise, int $limit): array
    {
        return collect($vendorWise)
            ->filter(fn ($row) => $row['receivedQty'] > 0)
            ->sortByDesc('rejectRate')
            ->take($limit)
            ->values()
            ->toArray();
    }

    private function worstProductsByFailRate(array $productWise, int $limit): array
    {
        return collect($productWise)
            ->filter(fn ($row) => ($row['passedQty'] + $row['failedQty']) > 0)
            ->sortByDesc('failRate')
            ->take($limit)
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Recent activities
     * ---------------------------------------------------------------- */

    private function last10Grns(array $f): array
    {
        $q = DB::table('goods_receive_notes as grn')
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('grn."vendorId"'))
            ->selectRaw('grn.id, grn."grnNo", grn."grnDate", grn.status, grn."totalReceivedQty",
                         grn."totalAcceptedQty", grn."totalRejectedQty",
                         COALESCE(v.display_name, v.legal_name, v.vendor_code) as vendor_name')
            ->whereNull('grn.deleted_at');

        $this->applyHeaderFilters($q, $f, 'grn');

        if ($f['vendorIds']) {
            $q->whereIn('grn.vendorId', $f['vendorIds']);
        }

        return $q->orderByDesc('grn.grnDate')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'          => (int) $row->id,
                'grnNo'       => $row->grnNo,
                'vendorName'  => $row->vendor_name,
                'grnDate'     => $row->grnDate,
                'status'      => $row->status,
                'receivedQty' => $this->num($row->totalReceivedQty),
                'acceptedQty' => $this->num($row->totalAcceptedQty),
                'rejectedQty' => $this->num($row->totalRejectedQty),
            ])
            ->values()
            ->toArray();
    }

    private function last10QcInspections(array $f): array
    {
        $q = DB::table('qc_inspections as qi')
            ->leftJoin('products_view as p', DB::raw('p.id'), '=', DB::raw('qi."productId"'))
            ->leftJoin('qc_departments as d', DB::raw('d.id'), '=', DB::raw('qi."qcDepartmentId"'))
            ->selectRaw('qi.id, qi."inspectionNo", qi.result, qi.status, qi."passedQty", qi."failedQty",
                         qi."inspectedAt", qi.created_at, p."productName", d.name as department_name')
            ->whereNull('qi.deleted_at');

        $this->applyHeaderFilters($q, $f, 'qi');

        if ($f['productIds']) {
            $q->whereIn('qi.productId', $f['productIds']);
        }
        if ($f['qcDepartmentIds']) {
            $q->whereIn('qi.qcDepartmentId', $f['qcDepartmentIds']);
        }

        return $q->orderByDesc(DB::raw('COALESCE(qi."inspectedAt", qi.created_at)'))
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'             => (int) $row->id,
                'inspectionNo'   => $row->inspectionNo,
                'productName'    => $row->productName,
                'departmentName' => $row->department_name,
                'result'         => $row->result,
                'status'         => $row->status,
                'passedQty'      => $this->num($row->passedQty),
                'failedQty'      => $this->num($row->failedQty),
                'inspectedAt'    => $row->inspectedAt ?? $row->created_at,
            ])
            ->values()
            ->toArray();
    }

    private function last10QcFailedItems(array $f): array
    {
        $q = DB::table('qc_failed_items as qf')
            ->leftJoin('products_view as p', DB::raw('p.id'), '=', DB::raw('qf."productId"'))
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('qf."vendorId"'))
            ->selectRaw('qf.id, qf."failedQty", qf."returnedQty", qf.status, qf."unitCost",
                         qf."recordedAt", qf.created_at, p."productName",
                         COALESCE(v.display_name, v.legal_name, v.vendor_code) as vendor_name');

        $this->applyHeaderFilters($q, $f, 'qf');

        if ($f['vendorIds']) {
            $q->whereIn('qf.vendorId', $f['vendorIds']);
        }
        if ($f['productIds']) {
            $q->whereIn('qf.productId', $f['productIds']);
        }

        return $q->orderByDesc(DB::raw('COALESCE(qf."recordedAt", qf.created_at)'))
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'           => (int) $row->id,
                'productName'  => $row->productName,
                'vendorName'   => $row->vendor_name,
                'failedQty'    => $this->num($row->failedQty),
                'returnedQty'  => $this->num($row->returnedQty),
                'failedValue'  => $this->num($row->failedQty * $row->unitCost),
                'status'       => $row->status,
                'recordedAt'   => $row->recordedAt ?? $row->created_at,
            ])
            ->values()
            ->toArray();
    }

    private function last10SupplierInvoices(array $f): array
    {
        $q = DB::table('supplier_invoices as si')
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('si."vendorId"'))
            ->selectRaw('si.id, si."invoiceNo", si."grandTotal", si."paidAmount", si."balanceAmount",
                         si.status, si."invoiceDate", si."isPoMatched", si."isGrnMatched",
                         COALESCE(v.display_name, v.legal_name, v.vendor_code) as vendor_name')
            ->whereNull('si.deleted_at');

        $this->applyHeaderFilters($q, $f, 'si');

        if ($f['vendorIds']) {
            $q->whereIn('si.vendorId', $f['vendorIds']);
        }

        return $q->orderByDesc('si.invoiceDate')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'            => (int) $row->id,
                'invoiceNo'     => $row->invoiceNo,
                'vendorName'    => $row->vendor_name,
                'amount'        => $this->num($row->grandTotal),
                'paidAmount'    => $this->num($row->paidAmount),
                'balanceAmount' => $this->num($row->balanceAmount),
                'status'        => $row->status,
                'invoiceDate'   => $row->invoiceDate,
                'isPoMatched'   => (bool) $row->isPoMatched,
                'isGrnMatched'  => (bool) $row->isGrnMatched,
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Filters / shared helpers
     * ---------------------------------------------------------------- */

    private function applyHeaderFilters($query, array $f, string $alias): void
    {
        if ($f['companyIds']) {
            $query->whereIn("{$alias}.companyId", $f['companyIds']);
        }

        // supplier_invoices has no sectorId column of its own (only companyId
        // and vendorId), so skip the sector filter for that table.
        if ($f['sectorIds'] && $alias !== 'si') {
            $query->whereIn("{$alias}.sectorId", $f['sectorIds']);
        }
    }

    private function applyItemExistsFilter($query, array $f, string $itemsTable, string $fkColumn, string $headerAlias): void
    {
        if (!$f['productIds'] && !$f['categoryIds']) {
            return;
        }

        $query->whereExists(function ($sub) use ($f, $itemsTable, $fkColumn, $headerAlias) {
            $sub->select(DB::raw(1))
                ->from("{$itemsTable} as it")
                ->leftJoin('products_view as p', DB::raw('p.id'), '=', DB::raw('it."productId"'))
                ->whereColumn("it.{$fkColumn}", "{$headerAlias}.id");

            if ($f['productIds']) {
                $sub->whereIn('it.productId', $f['productIds']);
            }
            if ($f['categoryIds']) {
                $sub->whereIn('p.categoryId', $f['categoryIds']);
            }
        });
    }

    private function passRate($passed, $failed, bool $asFailRate = false): float
    {
        $passed = (float) $passed;
        $failed = (float) $failed;
        $total  = $passed + $failed;

        if ($total <= 0) {
            return 0.0;
        }

        $rate = $asFailRate ? ($failed / $total) * 100 : ($passed / $total) * 100;

        return $this->num($rate);
    }

    private function filters(array $r): array
    {
        $start = $r['startDate'] ?? $r['start_date'] ?? now()->subDays(29)->toDateString();
        $end   = $r['endDate'] ?? $r['end_date'] ?? now()->toDateString();

        return [
            'start' => $start,
            'end'   => $end,

            'companyIds'      => $this->ids($r['companyIds'] ?? $r['companyId'] ?? null),
            'sectorIds'       => $this->ids($r['sectorIds'] ?? $r['sectorId'] ?? null),
            'vendorIds'       => $this->ids($r['vendorIds'] ?? $r['vendorId'] ?? null),
            'productIds'      => $this->ids($r['productIds'] ?? $r['productId'] ?? null),
            'categoryIds'     => $this->ids($r['categoryIds'] ?? $r['categoryId'] ?? null),
            'qcDepartmentIds' => $this->ids($r['qcDepartmentIds'] ?? $r['qcDepartmentId'] ?? null),

            'grnStatus'     => $this->list($r['grnStatus'] ?? null) ?: self::GRN_ACTIVE_STATUS,
            'qcStatus'      => $this->list($r['qcStatus'] ?? null) ?: self::QC_ACTIVE_STATUS,
            'invoiceStatus' => $this->list($r['invoiceStatus'] ?? null) ?: self::INVOICE_ACTIVE_STATUS,

            'groupBy'        => strtolower((string) ($r['groupBy'] ?? 'all')),
            'withBreakdowns' => filter_var(
                $r['withBreakdowns'] ?? true,
                FILTER_VALIDATE_BOOLEAN,
                FILTER_NULL_ON_FAILURE
            ) ?? true,
        ];
    }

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

            'grn' => [
                'count'        => 0,
                'receivedQty'  => 0,
                'acceptedQty'  => 0,
                'rejectedQty'  => 0,
                'pendingQcQty' => 0,
                'grnValue'     => 0,
            ],

            'qcInspection' => [
                'count'       => 0,
                'receivedQty' => 0,
                'sampleQty'   => 0,
                'passedQty'   => 0,
                'failedQty'   => 0,
                'pendingQty'  => 0,
            ],

            'qcFailedItems' => [
                'count'       => 0,
                'failedQty'   => 0,
                'returnedQty' => 0,
                'failedValue' => 0,
            ],

            'supplierInvoice' => [
                'count'         => 0,
                'amount'        => 0,
                'paidAmount'    => 0,
                'balanceAmount' => 0,
            ],
        ];
    }

    private function summary(array $data): array
    {
        $s = [
            'grnCount'     => 0,
            'receivedQty'  => 0,
            'acceptedQty'  => 0,
            'rejectedQty'  => 0,
            'qcPendingQty' => 0,
            'grnValue'     => 0,

            'qcInspectionCount' => 0,
            'qcPassedQty'       => 0,
            'qcFailedQty'       => 0,

            'qcFailedItemCount' => 0,
            'qcFailedValue'     => 0,

            'invoiceCount'  => 0,
            'invoiceAmount' => 0,
            'paidAmount'    => 0,
            'balanceAmount' => 0,
        ];

        foreach ($data as $row) {
            $s['grnCount']     += $row['grn']['count'];
            $s['receivedQty']  += $row['grn']['receivedQty'];
            $s['acceptedQty']  += $row['grn']['acceptedQty'];
            $s['rejectedQty']  += $row['grn']['rejectedQty'];
            $s['qcPendingQty'] += $row['grn']['pendingQcQty'];
            $s['grnValue']     += $row['grn']['grnValue'];

            $s['qcInspectionCount'] += $row['qcInspection']['count'];
            $s['qcPassedQty']       += $row['qcInspection']['passedQty'];
            $s['qcFailedQty']       += $row['qcInspection']['failedQty'];

            $s['qcFailedItemCount'] += $row['qcFailedItems']['count'];
            $s['qcFailedValue']     += $row['qcFailedItems']['failedValue'];

            $s['invoiceCount']  += $row['supplierInvoice']['count'];
            $s['invoiceAmount'] += $row['supplierInvoice']['amount'];
            $s['paidAmount']    += $row['supplierInvoice']['paidAmount'];
            $s['balanceAmount'] += $row['supplierInvoice']['balanceAmount'];
        }

        $s['qcPassRate']         = $this->passRate($s['qcPassedQty'], $s['qcFailedQty']);
        $s['outstandingPayable'] = $s['balanceAmount'];

        return array_map(fn ($v) => $this->num($v), $s);
    }

    private function list($value): array
    {
        if ($value === null || $value === '') {
            return [];
        }

        // Normalize arrays to a comma string BEFORE any (string) cast below —
        // casting an array directly throws "Array to string conversion".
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
        return array_values(array_filter(
            array_map('intval', $this->list($value)),
            fn ($id) => $id > 0
        ));
    }

    private function num($value): float
    {
        return round((float) ($value ?? 0), 2);
    }
}