<?php

namespace App\Services\Dashboard;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;


class ProcurementDashboardReportService
{
    private const PR_ACTIVE_STATUS = [
        'submitted', 'pending_sector_approval', 'pending_procurement_approval',
        'pending_finance_approval', 'approved', 'acknowledged', 'transfer',
        'partially_fulfilled', 'fulfilled',
    ];

    private const REQUISITION_ACTIVE_STATUS = [
        'submitted', 'pending_approval', 'approved', 'rfq_created', 'po_created',
        'partially_ordered', 'fully_ordered', 'closed', 'transfer',
    ];

    private const RFQ_ACTIVE_STATUS = [
        'sent', 'quotations_received', 'under_evaluation', 'evaluated', 'po_created', 'closed',
    ];

    private const QUOTATION_ACTIVE_STATUS = [
        'submitted', 'under_review', 'shortlisted', 'selected', 'approved', 'pending_approval',
    ];

    private const PO_ACTIVE_STATUS = [
        'submitted', 'approved', 'sent', 'acknowledged', 'partially_received',
        'fully_received', 'closed',
    ];

    public function index(array $request): array
    {
        $f = $this->filters($request);

        $bucket = [];

        foreach ($this->productRequestRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'productRequests', [
                'count'  => (int) $r->count,
                'amount' => $this->num($r->amount),
            ]);
        }

        foreach ($this->requisitionRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'requisitions', [
                'count'  => (int) $r->count,
                'amount' => $this->num($r->amount),
            ]);
        }

        foreach ($this->rfqRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'rfqs', [
                'count'              => (int) $r->count,
                'vendorsInvited'     => (int) $r->vendors_invited,
                'quotationsReceived' => (int) $r->quotations_received,
                'estimatedValue'     => $this->num($r->estimated_value),
            ]);
        }

        foreach ($this->quotationRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'quotations', [
                'count'  => (int) $r->count,
                'amount' => $this->num($r->amount),
            ]);
        }

        foreach ($this->purchaseOrderRows($f) as $r) {
            $this->put($bucket, $r->report_date, 'purchaseOrders', [
                'count'         => (int) $r->count,
                'amount'        => $this->num($r->amount),
                'receivedValue' => $this->num($r->received_value),
                'vendorCount'   => (int) $r->vendor_count,
            ]);
        }

        $dateWiseData = $this->fillDateRange($bucket, $f);
        $summary      = $this->summary($dateWiseData);

        $vendorWise  = $f['withBreakdowns'] ? $this->vendorWiseRows($f) : [];
        $productWise = $f['withBreakdowns'] ? $this->productWiseRows($f) : [];
        $sectorWise  = $f['withBreakdowns'] ? $this->sectorWiseRows($f) : [];

        $prAging            = $this->prAgingRows($f);
        $prPoCycle          = $this->prPoCycleRows($f);
        $outstandingPos     = $this->outstandingPoRows($f);
        $quotationComparison = $this->quotationComparisonRows($f);

        $topVendorsByPoValue    = $this->topVendorsByPoValue($vendorWise, 10);
        $topProductsByPurchase  = $this->topProductsByPurchaseValue($productWise, 10);
        $slowestRfqVendors      = $this->slowestRespondingVendors($f, 10);

        $last10ProductRequests = $this->last10ProductRequests($f);
        $last10Requisitions    = $this->last10Requisitions($f);
        $last10PurchaseOrders  = $this->last10PurchaseOrders($f);
        $last10Rfqs            = $this->last10Rfqs($f);

        return [
            'filters' => [
                'startDate'   => $f['start'],
                'endDate'     => $f['end'],
                'start_date'  => $f['start'],
                'end_date'    => $f['end'],

                'companyIds'  => $f['companyIds'],
                'sectorIds'   => $f['sectorIds'],
                'vendorIds'   => $f['vendorIds'],
                'productIds'  => $f['productIds'],
                'categoryIds' => $f['categoryIds'],

                'prStatus'           => $f['prStatus'],
                'requisitionStatus'  => $f['requisitionStatus'],
                'rfqStatus'          => $f['rfqStatus'],
                'quotationStatus'    => $f['quotationStatus'],
                'poStatus'           => $f['poStatus'],

                'groupBy'        => $f['groupBy'],
                'withBreakdowns' => $f['withBreakdowns'],
            ],

            'procurementPipeline' => [
                'cards'            => $this->pipelineCards($summary),
                'financialSummary' => $this->pipelineFinancialSummary($summary),
            ],

            'dateWiseProcurement' => [
                'chart' => $this->dateWiseChart($dateWiseData),
                'table' => $dateWiseData,
            ],

            'prAging' => [
                'cards' => $this->prAgingCards($prAging),
                'chart' => $this->prAgingChart($prAging),
                'table' => $prAging,
            ],

            'prToPoCycle' => [
                'table' => $prPoCycle,
            ],

            'outstandingPurchaseOrders' => [
                'cards' => $this->outstandingPoCards($outstandingPos),
                'table' => $outstandingPos,
            ],

            'quotationComparison' => [
                'table' => $quotationComparison,
            ],

            'vendorPerformance' => [
                'chart' => $this->vendorChart($vendorWise),
                'table' => $vendorWise,
            ],

            'productWiseProcurement' => [
                'chart' => $this->productChart($productWise),
                'table' => $productWise,
            ],

            'sectorWiseProcurement' => [
                'table' => $sectorWise,
            ],

            'topPerformers' => [
                'topVendorsByPoValue'   => $topVendorsByPoValue,
                'topProductsByPurchase' => $topProductsByPurchase,
                'slowestRespondingVendors' => $slowestRfqVendors,
            ],

            'recentActivities' => [
                'last10ProductRequests' => $last10ProductRequests,
                'last10Requisitions'    => $last10Requisitions,
                'last10PurchaseOrders'  => $last10PurchaseOrders,
                'last10Rfqs'            => $last10Rfqs,
            ],

            'summary' => $summary,
            'data'    => $dateWiseData,
        ];
    }

    /* ----------------------------------------------------------------
     | Cards / Financial summary
     * ---------------------------------------------------------------- */

    private function pipelineCards(array $summary): array
    {
        return [
            ['key' => 'productRequestCount', 'label' => 'Product Requests', 'value' => (int) ($summary['productRequestCount'] ?? 0)],
            ['key' => 'productRequestAmount', 'label' => 'Product Request Value', 'value' => $this->num($summary['productRequestAmount'] ?? 0)],

            ['key' => 'requisitionCount', 'label' => 'Purchase Requisitions', 'value' => (int) ($summary['requisitionCount'] ?? 0)],
            ['key' => 'requisitionAmount', 'label' => 'Requisition Value', 'value' => $this->num($summary['requisitionAmount'] ?? 0)],

            ['key' => 'rfqCount', 'label' => 'RFQs Sent', 'value' => (int) ($summary['rfqCount'] ?? 0)],
            ['key' => 'quotationsReceived', 'label' => 'Quotations Received', 'value' => (int) ($summary['quotationsReceived'] ?? 0)],

            ['key' => 'purchaseOrderCount', 'label' => 'Purchase Orders', 'value' => (int) ($summary['purchaseOrderCount'] ?? 0)],
            ['key' => 'purchaseOrderAmount', 'label' => 'PO Value', 'value' => $this->num($summary['purchaseOrderAmount'] ?? 0)],

            ['key' => 'receivedValue', 'label' => 'Received Value (against POs)', 'value' => $this->num($summary['receivedValue'] ?? 0)],
            ['key' => 'pendingPoValue', 'label' => 'Pending PO Value', 'value' => $this->num($summary['pendingPoValue'] ?? 0)],
        ];
    }

    private function pipelineFinancialSummary(array $summary): array
    {
        $requisitionAmount = $this->num($summary['requisitionAmount'] ?? 0);
        $quotationAmount   = $this->num($summary['quotationAmount'] ?? 0);
        $poAmount          = $this->num($summary['purchaseOrderAmount'] ?? 0);
        $receivedValue     = $this->num($summary['receivedValue'] ?? 0);
        $pendingPoValue    = $this->num($poAmount - $receivedValue);

        return [
            'requisitionAmount' => $requisitionAmount,
            'quotationAmount'   => $quotationAmount,
            'purchaseOrderAmount' => $poAmount,
            'receivedValue'     => $receivedValue,
            'pendingPoValue'    => $pendingPoValue,

            'chart' => [
                ['label' => 'Requisition Value', 'value' => $requisitionAmount],
                ['label' => 'Quotation Value', 'value' => $quotationAmount],
                ['label' => 'PO Value', 'value' => $poAmount],
                ['label' => 'Received Value', 'value' => $receivedValue],
                ['label' => 'Pending PO Value', 'value' => $pendingPoValue],
            ],
        ];
    }

    private function dateWiseChart(array $dateWiseData): array
    {
        return collect($dateWiseData)
            ->map(fn ($row) => [
                'label'               => $row['date'],
                'productRequestCount' => (int) ($row['productRequests']['count'] ?? 0),
                'requisitionAmount'   => $this->num($row['requisitions']['amount'] ?? 0),
                'rfqCount'            => (int) ($row['rfqs']['count'] ?? 0),
                'quotationCount'      => (int) ($row['quotations']['count'] ?? 0),
                'poCount'             => (int) ($row['purchaseOrders']['count'] ?? 0),
                'poAmount'            => $this->num($row['purchaseOrders']['amount'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function prAgingCards(array $prAging): array
    {
        $buckets = collect($prAging)->countBy('ageBucket');

        return [
            ['key' => 'totalPending', 'label' => 'Pending PRs', 'value' => count($prAging)],
            ['key' => 'bucket_0_2', 'label' => '0-2 Days', 'value' => (int) ($buckets['0-2 Days'] ?? 0)],
            ['key' => 'bucket_3_7', 'label' => '3-7 Days', 'value' => (int) ($buckets['3-7 Days'] ?? 0)],
            ['key' => 'bucket_8_15', 'label' => '8-15 Days', 'value' => (int) ($buckets['8-15 Days'] ?? 0)],
            ['key' => 'bucket_15_plus', 'label' => '15+ Days', 'value' => (int) ($buckets['15+ Days'] ?? 0)],
        ];
    }

    private function prAgingChart(array $prAging): array
    {
        $buckets = collect($prAging)->countBy('ageBucket');

        return collect(['0-2 Days', '3-7 Days', '8-15 Days', '15+ Days'])
            ->map(fn ($label) => ['label' => $label, 'value' => (int) ($buckets[$label] ?? 0)])
            ->values()
            ->toArray();
    }

    private function outstandingPoCards(array $outstandingPos): array
    {
        $totalValue  = collect($outstandingPos)->sum('orderedValue');
        $overdue     = collect($outstandingPos)->filter(fn ($r) => ($r['overdueDays'] ?? 0) > 0);

        return [
            ['key' => 'outstandingPoCount', 'label' => 'Outstanding POs', 'value' => count($outstandingPos)],
            ['key' => 'outstandingPoValue', 'label' => 'Outstanding PO Value', 'value' => $this->num($totalValue)],
            ['key' => 'overduePoCount', 'label' => 'Overdue POs', 'value' => $overdue->count()],
            ['key' => 'overduePoValue', 'label' => 'Overdue PO Value', 'value' => $this->num($overdue->sum('orderedValue'))],
        ];
    }

    private function vendorChart(array $vendorWise): array
    {
        return collect($vendorWise)
            ->map(fn ($row) => [
                'label'  => $row['vendorName'] ?? 'N/A',
                'poAmount' => $this->num($row['poAmount'] ?? 0),
                'poCount'  => (int) ($row['poCount'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    private function productChart(array $productWise): array
    {
        return collect($productWise)
            ->map(fn ($row) => [
                'label'  => $row['productName'] ?? 'N/A',
                'purchaseAmount' => $this->num($row['purchaseAmount'] ?? 0),
                'purchaseQty'    => $this->num($row['purchaseQty'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Date-wise raw row fetchers
     * ---------------------------------------------------------------- */

    private function productRequestRows(array $f)
    {
        $q = DB::table('product_requests as preq')
            ->selectRaw('preq.created_at::date as report_date')
            ->selectRaw('COUNT(DISTINCT preq.id) as count')
            ->selectRaw('COALESCE(SUM(preq."totalAmount"), 0) as amount')
            ->whereBetween(DB::raw('preq.created_at::date'), [$f['start'], $f['end']])
            ->whereNull('preq.deleted_at')
            ->whereIn('preq.status', $f['prStatus']);

        $this->applyHeaderFilters($q, $f, 'preq');
        $this->applyItemExistsFilter($q, $f, 'product_request_items', 'requestId', 'preq');

        return $q->groupBy(DB::raw('preq.created_at::date'))->get();
    }

    private function requisitionRows(array $f)
    {
        $q = DB::table('purchase_requisitions as req')
            ->selectRaw('req."prDate" as report_date')
            ->selectRaw('COUNT(DISTINCT req.id) as count')
            ->selectRaw('COALESCE(SUM(req."grandTotal"), 0) as amount')
            ->whereBetween('req.prDate', [$f['start'], $f['end']])
            ->whereNull('req.deleted_at')
            ->whereIn('req.status', $f['requisitionStatus']);

        $this->applyHeaderFilters($q, $f, 'req');
        $this->applyItemExistsFilter($q, $f, 'purchase_requisition_items', 'prId', 'req');

        return $q->groupBy('req.prDate')->get();
    }

    private function rfqRows(array $f)
    {
        $q = DB::table('rfqs as rfq')
            ->selectRaw('rfq."issueDate" as report_date')
            ->selectRaw('COUNT(DISTINCT rfq.id) as count')
            ->selectRaw('COALESCE(SUM(rfq."vendorsInvited"), 0) as vendors_invited')
            ->selectRaw('COALESCE(SUM(rfq."quotationsReceived"), 0) as quotations_received')
            ->selectRaw('COALESCE(SUM(rfq."estimatedTotal"), 0) as estimated_value')
            ->whereBetween('rfq.issueDate', [$f['start'], $f['end']])
            ->whereNull('rfq.deleted_at')
            ->whereIn('rfq.status', $f['rfqStatus']);

        $this->applyHeaderFilters($q, $f, 'rfq');

        return $q->groupBy('rfq.issueDate')->get();
    }

    private function quotationRows(array $f)
    {
        $q = DB::table('vendor_quotations as vq')
            ->selectRaw('vq."quotationDate" as report_date')
            ->selectRaw('COUNT(DISTINCT vq.id) as count')
            ->selectRaw('COALESCE(SUM(vq."grandTotal"), 0) as amount')
            ->whereBetween('vq.quotationDate', [$f['start'], $f['end']])
            ->whereNull('vq.deleted_at')
            ->whereIn('vq.status', $f['quotationStatus']);

        $this->applyHeaderFilters($q, $f, 'vq');

        if ($f['vendorIds']) {
            $q->whereIn('vq.vendorId', $f['vendorIds']);
        }

        return $q->groupBy('vq.quotationDate')->get();
    }

    private function purchaseOrderRows(array $f)
    {
        $q = DB::table('purchase_orders as po')
            ->selectRaw('po."poDate" as report_date')
            ->selectRaw('COUNT(DISTINCT po.id) as count')
            ->selectRaw('COALESCE(SUM(po."grandTotal"), 0) as amount')
            ->selectRaw('COALESCE(SUM(po."grandTotal" * po."receivedPercentage" / 100.0), 0) as received_value')
            ->selectRaw('COUNT(DISTINCT po."vendorId") as vendor_count')
            ->whereBetween('po.poDate', [$f['start'], $f['end']])
            ->whereNull('po.deleted_at')
            ->whereIn('po.status', $f['poStatus']);

        $this->applyHeaderFilters($q, $f, 'po');

        if ($f['vendorIds']) {
            $q->whereIn('po.vendorId', $f['vendorIds']);
        }

        return $q->groupBy('po.poDate')->get();
    }

    /* ----------------------------------------------------------------
     | Breakdown rows
     * ---------------------------------------------------------------- */

    private function vendorWiseRows(array $f): array
    {
        $q = DB::table('purchase_orders as po')
            ->leftJoin('vendors as v', 'v.id', '=', DB::raw('po."vendorId"'))
            ->selectRaw('po."vendorId" as vendor_id')
            ->selectRaw('MAX(COALESCE(v.display_name, v.legal_name, v.vendor_code)) as vendor_name')
            ->selectRaw('COUNT(DISTINCT po.id) as po_count')
            ->selectRaw('COALESCE(SUM(po."grandTotal"), 0) as po_amount')
            ->selectRaw('COALESCE(SUM(po."grandTotal" * po."receivedPercentage" / 100.0), 0) as received_value')
            ->selectRaw('COALESCE(AVG(po."receivedPercentage"), 0) as avg_received_pct')
            ->whereBetween('po.poDate', [$f['start'], $f['end']])
            ->whereNull('po.deleted_at')
            ->whereIn('po.status', $f['poStatus']);

        $this->applyHeaderFilters($q, $f, 'po');

        if ($f['vendorIds']) {
            $q->whereIn('po.vendorId', $f['vendorIds']);
        }

        return $q->groupBy('po.vendorId')
            ->orderByDesc(DB::raw('SUM(po."grandTotal")'))
            ->get()
            ->map(fn ($row) => [
                'vendorId'        => (int) $row->vendor_id,
                'vendorName'      => $row->vendor_name ?? 'N/A',
                'poCount'         => (int) $row->po_count,
                'poAmount'        => $this->num($row->po_amount),
                'receivedValue'   => $this->num($row->received_value),
                'avgReceivedPct'  => $this->num($row->avg_received_pct),
            ])
            ->values()
            ->toArray();
    }

    private function productWiseRows(array $f): array
    {
        $q = DB::table('purchase_order_items as poi')
            ->join('purchase_orders as po', DB::raw('po.id'), '=', DB::raw('poi."poId"'))
            ->leftJoin('products_view as p', DB::raw('p.id'), '=', DB::raw('poi."productId"'))
            ->selectRaw('poi."productId" as product_id')
            ->selectRaw('MAX(p."productName") as product_name')
            ->selectRaw('COALESCE(SUM(poi.quantity), 0) as purchase_qty')
            ->selectRaw('COALESCE(SUM(poi."totalAmount"), 0) as purchase_amount')
            ->selectRaw('COALESCE(SUM(poi."receivedQty"), 0) as received_qty')
            ->whereBetween('po.poDate', [$f['start'], $f['end']])
            ->whereNull('po.deleted_at')
            ->whereIn('po.status', $f['poStatus']);

        $this->applyHeaderFilters($q, $f, 'po');

        if ($f['vendorIds']) {
            $q->whereIn('po.vendorId', $f['vendorIds']);
        }
        if ($f['productIds']) {
            $q->whereIn('poi.productId', $f['productIds']);
        }
        if ($f['categoryIds']) {
            $q->whereIn('p.categoryId', $f['categoryIds']);
        }

        return $q->groupBy('poi.productId')
            ->orderByDesc(DB::raw('SUM(poi."totalAmount")'))
            ->get()
            ->map(fn ($row) => [
                'productId'     => (int) $row->product_id,
                'productName'   => $row->product_name ?? 'N/A',
                'purchaseQty'   => $this->num($row->purchase_qty),
                'purchaseAmount' => $this->num($row->purchase_amount),
                'receivedQty'   => $this->num($row->received_qty),
            ])
            ->values()
            ->toArray();
    }

    private function sectorWiseRows(array $f): array
    {
        $q = DB::table('purchase_orders as po')
            ->leftJoin('sectors as s', DB::raw('s.id'), '=', DB::raw('po."sectorId"'))
            ->selectRaw('po."sectorId" as sector_id')
            ->selectRaw('MAX(s.name) as sector_name')
            ->selectRaw('COUNT(DISTINCT po.id) as po_count')
            ->selectRaw('COALESCE(SUM(po."grandTotal"), 0) as po_amount')
            ->whereBetween('po.poDate', [$f['start'], $f['end']])
            ->whereNull('po.deleted_at')
            ->whereIn('po.status', $f['poStatus']);

        $this->applyHeaderFilters($q, $f, 'po');

        return $q->groupBy('po.sectorId')
            ->orderByDesc(DB::raw('SUM(po."grandTotal")'))
            ->get()
            ->map(fn ($row) => [
                'sectorId'   => (int) $row->sector_id,
                'sectorName' => $row->sector_name ?? 'N/A',
                'poCount'    => (int) $row->po_count,
                'poAmount'   => $this->num($row->po_amount),
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Purpose-built views
     * ---------------------------------------------------------------- */

    private function prAgingRows(array $f): array
    {
        $q = DB::table('procurement_pr_aging_view as a')
            ->whereNull('a.deleted_at');

        if ($f['companyIds']) {
            $q->whereIn('a.companyId', $f['companyIds']);
        }
        if ($f['sectorIds']) {
            $q->whereIn('a.sectorId', $f['sectorIds']);
        }

        return $q->orderByDesc('a.pendingDays')
            ->limit(200)
            ->get()
            ->map(fn ($row) => [
                'prId'           => (int) $row->prId,
                'prNo'           => $row->prNo,
                'departmentName' => $row->departmentName,
                'createdAt'      => $row->createdAt,
                'pendingDays'    => (int) $row->pendingDays,
                'status'         => $row->status,
                'currentHandler' => $row->currentHandler,
                'ageBucket'      => $row->ageBucket,
            ])
            ->values()
            ->toArray();
    }

    private function prPoCycleRows(array $f): array
    {
        $q = DB::table('procurement_pr_po_cycle_view as c')
            ->whereNull('c.deleted_at')
            ->whereBetween(DB::raw('c.created_at::date'), [$f['start'], $f['end']]);

        if ($f['companyIds']) {
            $q->whereIn('c.companyId', $f['companyIds']);
        }
        if ($f['sectorIds']) {
            $q->whereIn('c.sectorId', $f['sectorIds']);
        }

        return $q->orderByDesc('c.created_at')
            ->limit(200)
            ->get()
            ->map(fn ($row) => [
                'prId'            => (int) $row->prId,
                'prNo'            => $row->prNo,
                'poId'            => $row->poId ? (int) $row->poId : null,
                'poNo'            => $row->poNo,
                'departmentName'  => $row->departmentName,
                'requesterName'   => $row->requesterName,
                'requisitionDate' => $row->requisitionDate,
                'poAmount'        => $this->num($row->poAmount),
                'prStatus'        => $row->prStatus,
                'poStatus'        => $row->poStatus,
                'status'          => $row->status,
            ])
            ->values()
            ->toArray();
    }

    private function outstandingPoRows(array $f): array
    {
        $q = DB::table('procurement_outstanding_po_view as o')
            ->whereNull('o.deleted_at');

        if ($f['companyIds']) {
            $q->whereIn('o.companyId', $f['companyIds']);
        }
        if ($f['sectorIds']) {
            $q->whereIn('o.sectorId', $f['sectorIds']);
        }
        if ($f['vendorIds']) {
            $q->whereIn('o.vendorId', $f['vendorIds']);
        }

        return $q->orderByDesc('o.overdueDays')
            ->limit(200)
            ->get()
            ->map(fn ($row) => [
                'poId'            => (int) $row->poId,
                'poNo'            => $row->poNo,
                'vendorName'      => $row->vendorName,
                'orderDate'       => $row->orderDate,
                'deliveryDueDate' => $row->deliveryDueDate,
                'orderedValue'    => $this->num($row->orderedValue),
                'status'          => $row->status,
                'receivedPercentage' => $this->num($row->receivedPercentage),
                'overdueDays'     => (int) $row->overdueDays,
            ])
            ->values()
            ->toArray();
    }

    private function quotationComparisonRows(array $f): array
    {
        $q = DB::table('procurement_quotation_comparison_view as q')
            ->whereNull('q.deleted_at')
            ->whereBetween(DB::raw('q.created_at::date'), [$f['start'], $f['end']]);

        if ($f['companyIds']) {
            $q->whereIn('q.companyId', $f['companyIds']);
        }
        if ($f['sectorIds']) {
            $q->whereIn('q.sectorId', $f['sectorIds']);
        }
        if ($f['vendorIds']) {
            $q->whereIn('q.vendorId', $f['vendorIds']);
        }

        return $q->orderByDesc('q.created_at')
            ->limit(200)
            ->get()
            ->map(fn ($row) => [
                'quotationId'      => (int) $row->quotationId,
                'quotationNo'      => $row->quotationNo,
                'rfqId'            => $row->rfqId ? (int) $row->rfqId : null,
                'prNo'             => $row->prNo,
                'vendorName'       => $row->vendorName,
                'totalItems'       => (int) $row->totalItems,
                'quotedValue'      => $this->num($row->quotedValue),
                'evaluationStatus' => $row->evaluationStatus,
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Top performers
     * ---------------------------------------------------------------- */

    private function topVendorsByPoValue(array $vendorWise, int $limit): array
    {
        return collect($vendorWise)
            ->sortByDesc('poAmount')
            ->take($limit)
            ->values()
            ->toArray();
    }

    private function topProductsByPurchaseValue(array $productWise, int $limit): array
    {
        return collect($productWise)
            ->sortByDesc('purchaseAmount')
            ->take($limit)
            ->values()
            ->toArray();
    }

    private function slowestRespondingVendors(array $f, int $limit): array
    {
        $q = DB::table('rfq_vendors as rv')
            ->join('rfqs as rfq', DB::raw('rfq.id'), '=', DB::raw('rv."rfqId"'))
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('rv."vendorId"'))
            ->selectRaw('rv."vendorId" as vendor_id')
            ->selectRaw('MAX(COALESCE(v.display_name, v.legal_name, v.vendor_code)) as vendor_name')
            ->selectRaw('COUNT(DISTINCT rv.id) as invitations')
            ->selectRaw("COUNT(DISTINCT rv.id) FILTER (WHERE rv.status = 'no_response') as no_response_count")
            ->selectRaw('COALESCE(AVG(EXTRACT(EPOCH FROM (rv."respondedAt" - rv."sentAt")) / 3600.0), 0) as avg_response_hours')
            ->whereBetween('rfq.issueDate', [$f['start'], $f['end']])
            ->whereNull('rfq.deleted_at');

        if ($f['companyIds']) {
            $q->whereIn('rfq.companyId', $f['companyIds']);
        }
        if ($f['sectorIds']) {
            $q->whereIn('rfq.sectorId', $f['sectorIds']);
        }

        return $q->groupBy('rv.vendorId')
            ->havingRaw('COUNT(DISTINCT rv.id) > 0')
            ->orderByDesc('no_response_count')
            ->orderByDesc('avg_response_hours')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'vendorId'         => (int) $row->vendor_id,
                'vendorName'       => $row->vendor_name ?? 'N/A',
                'invitations'      => (int) $row->invitations,
                'noResponseCount'  => (int) $row->no_response_count,
                'avgResponseHours' => $this->num($row->avg_response_hours),
            ])
            ->values()
            ->toArray();
    }

    /* ----------------------------------------------------------------
     | Recent activities
     * ---------------------------------------------------------------- */

    private function last10ProductRequests(array $f): array
    {
        $q = DB::table('product_requests as preq')
            ->leftJoin('sectors as s', DB::raw('s.id'), '=', DB::raw('preq."sectorId"'))
            ->selectRaw('preq.id, preq."requestNo", preq."requestType", preq."totalAmount", preq.status, preq.priority, preq.created_at, s.name as sector_name')
            ->whereNull('preq.deleted_at');

        $this->applyHeaderFilters($q, $f, 'preq');

        return $q->orderByDesc('preq.created_at')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'         => (int) $row->id,
                'requestNo'  => $row->requestNo,
                'requestType' => $row->requestType,
                'amount'     => $this->num($row->totalAmount),
                'status'     => $row->status,
                'priority'   => $row->priority,
                'sectorName' => $row->sector_name,
                'createdAt'  => $row->created_at,
            ])
            ->values()
            ->toArray();
    }

    private function last10Requisitions(array $f): array
    {
        $q = DB::table('purchase_requisitions as req')
            ->leftJoin('sectors as s', DB::raw('s.id'), '=', DB::raw('req."sectorId"'))
            ->selectRaw('req.id, req."prNo", req.title, req."grandTotal", req.status, req.priority, req.created_at, s.name as sector_name')
            ->whereNull('req.deleted_at');

        $this->applyHeaderFilters($q, $f, 'req');

        return $q->orderByDesc('req.created_at')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'         => (int) $row->id,
                'prNo'       => $row->prNo,
                'title'      => $row->title,
                'amount'     => $this->num($row->grandTotal),
                'status'     => $row->status,
                'priority'   => $row->priority,
                'sectorName' => $row->sector_name,
                'createdAt'  => $row->created_at,
            ])
            ->values()
            ->toArray();
    }

    private function last10PurchaseOrders(array $f): array
    {
        $q = DB::table('purchase_orders as po')
            ->leftJoin('vendors as v', DB::raw('v.id'), '=', DB::raw('po."vendorId"'))
            ->selectRaw('po.id, po."poNo", po."grandTotal", po.status, po."receivedPercentage", po."poDate", v.display_name, v.legal_name, v.vendor_code')
            ->whereNull('po.deleted_at');

        $this->applyHeaderFilters($q, $f, 'po');

        return $q->orderByDesc('po.poDate')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'         => (int) $row->id,
                'poNo'       => $row->poNo,
                'vendorName' => $row->display_name ?? $row->legal_name ?? $row->vendor_code,
                'amount'     => $this->num($row->grandTotal),
                'status'     => $row->status,
                'receivedPercentage' => $this->num($row->receivedPercentage),
                'poDate'     => $row->poDate,
            ])
            ->values()
            ->toArray();
    }

    private function last10Rfqs(array $f): array
    {
        $q = DB::table('rfqs as rfq')
            ->selectRaw('rfq.id, rfq."rfqNo", rfq.title, rfq.status, rfq."vendorsInvited", rfq."quotationsReceived", rfq."estimatedTotal", rfq."issueDate"')
            ->whereNull('rfq.deleted_at');

        $this->applyHeaderFilters($q, $f, 'rfq');

        return $q->orderByDesc('rfq.issueDate')
            ->limit(10)
            ->get()
            ->map(fn ($row) => [
                'id'                 => (int) $row->id,
                'rfqNo'              => $row->rfqNo,
                'title'              => $row->title,
                'status'             => $row->status,
                'vendorsInvited'     => (int) $row->vendorsInvited,
                'quotationsReceived' => (int) $row->quotationsReceived,
                'estimatedValue'     => $this->num($row->estimatedTotal),
                'issueDate'          => $row->issueDate,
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
        if ($f['sectorIds']) {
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

    private function filters(array $r): array
    {
        $start = $r['startDate'] ?? $r['start_date'] ?? now()->subDays(29)->toDateString();
        $end   = $r['endDate'] ?? $r['end_date'] ?? now()->toDateString();

        return [
            'start' => $start,
            'end'   => $end,

            'companyIds'  => $this->ids($r['companyIds'] ?? $r['companyId'] ?? null),
            'sectorIds'   => $this->ids($r['sectorIds'] ?? $r['sectorId'] ?? null),
            'vendorIds'   => $this->ids($r['vendorIds'] ?? $r['vendorId'] ?? null),
            'productIds'  => $this->ids($r['productIds'] ?? $r['productId'] ?? null),
            'categoryIds' => $this->ids($r['categoryIds'] ?? $r['categoryId'] ?? null),

            'prStatus'          => $this->list($r['prStatus'] ?? null) ?: self::PR_ACTIVE_STATUS,
            'requisitionStatus' => $this->list($r['requisitionStatus'] ?? null) ?: self::REQUISITION_ACTIVE_STATUS,
            'rfqStatus'         => $this->list($r['rfqStatus'] ?? null) ?: self::RFQ_ACTIVE_STATUS,
            'quotationStatus'   => $this->list($r['quotationStatus'] ?? null) ?: self::QUOTATION_ACTIVE_STATUS,
            'poStatus'          => $this->list($r['poStatus'] ?? null) ?: self::PO_ACTIVE_STATUS,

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

            'productRequests' => [
                'count'  => 0,
                'amount' => 0,
            ],

            'requisitions' => [
                'count'  => 0,
                'amount' => 0,
            ],

            'rfqs' => [
                'count'              => 0,
                'vendorsInvited'     => 0,
                'quotationsReceived' => 0,
                'estimatedValue'     => 0,
            ],

            'quotations' => [
                'count'  => 0,
                'amount' => 0,
            ],

            'purchaseOrders' => [
                'count'         => 0,
                'amount'        => 0,
                'receivedValue' => 0,
                'vendorCount'   => 0,
            ],
        ];
    }

    private function summary(array $data): array
    {
        $s = [
            'productRequestCount'  => 0,
            'productRequestAmount' => 0,

            'requisitionCount'  => 0,
            'requisitionAmount' => 0,

            'rfqCount'            => 0,
            'vendorsInvited'      => 0,
            'quotationsReceived'  => 0,
            'rfqEstimatedValue'   => 0,

            'quotationCount'  => 0,
            'quotationAmount' => 0,

            'purchaseOrderCount'  => 0,
            'purchaseOrderAmount' => 0,
            'receivedValue'       => 0,
        ];

        foreach ($data as $row) {
            $s['productRequestCount']  += $row['productRequests']['count'];
            $s['productRequestAmount'] += $row['productRequests']['amount'];

            $s['requisitionCount']  += $row['requisitions']['count'];
            $s['requisitionAmount'] += $row['requisitions']['amount'];

            $s['rfqCount']           += $row['rfqs']['count'];
            $s['vendorsInvited']     += $row['rfqs']['vendorsInvited'];
            $s['quotationsReceived'] += $row['rfqs']['quotationsReceived'];
            $s['rfqEstimatedValue']  += $row['rfqs']['estimatedValue'];

            $s['quotationCount']  += $row['quotations']['count'];
            $s['quotationAmount'] += $row['quotations']['amount'];

            $s['purchaseOrderCount']  += $row['purchaseOrders']['count'];
            $s['purchaseOrderAmount'] += $row['purchaseOrders']['amount'];
            $s['receivedValue']       += $row['purchaseOrders']['receivedValue'];
        }

        $s['pendingPoValue'] = $s['purchaseOrderAmount'] - $s['receivedValue'];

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
