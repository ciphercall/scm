<?php

namespace App\Services\Dashboard;

class OverallSupplyChainDashboardReportService
{
    public function __construct(
        private ProcurementDashboardReportService $procurementService,
        private QcReceivingDashboardReportService $qcReceivingService,
        private InventoryStockDashboardReportService $inventoryStockService,
        private QuarantineDashboardReportService $quarantineService,
    ) {
    }

    public function index(array $request): array
    {
        $f = $this->filters($request);

        // Delegate to each domain's own dashboard service — this file never
        // re-derives their SQL, it only reshapes their existing output.
        $procurement    = $this->procurementService->index($this->toProcurementParams($f));
        $qcReceiving    = $this->qcReceivingService->index($this->toQcReceivingParams($f));
        $inventoryStock = $this->inventoryStockService->index($this->toInventoryParams($f));
        $quarantine     = $this->quarantineService->getReport($this->toQuarantineParams($f));

        return [
            'filters' => [
                'startDate'  => $f['start'],
                'endDate'    => $f['end'],
                'start_date' => $f['start'],
                'end_date'   => $f['end'],

                'companyIds'  => $f['companyIds'],
                'sectorIds'   => $f['sectorIds'],
                'vendorIds'   => $f['vendorIds'],
                'productIds'  => $f['productIds'],
                'categoryIds' => $f['categoryIds'],
            ],

            // Compact cross-domain KPI strip for the landing view of the dashboard.
            'executiveSummary' => [
                'cards' => $this->executiveCards($procurement, $qcReceiving, $inventoryStock, $quarantine),
            ],

            // The actual "whole workflow" view: Product Request -> Requisition ->
            // RFQ -> Quotation -> Purchase Order -> GRN -> QC -> Stock -> Issue/Quarantine.
            'supplyChainFunnel' => [
                'stages' => $this->funnelStages($procurement, $qcReceiving, $inventoryStock, $quarantine),
            ],

            // Cross-domain exceptions worth surfacing together: stuck PRs, overdue
            // POs, QC failures, low/expiring stock, undecided quarantine items.
            'riskAndExceptions' => [
                'cards' => $this->riskCards($procurement, $qcReceiving, $inventoryStock, $quarantine),
            ],

            // Full untouched payload from each domain dashboard, for drill-down
            // tabs on the frontend (each is exactly what that dashboard's own
            // page already renders).
            'domains' => [
                'procurement'    => $procurement,
                'qcReceiving'    => $qcReceiving,
                'inventoryStock' => $inventoryStock,
                'quarantine'     => $quarantine,
            ],
        ];
    }

    // ============================================================
    // Filters — one unified filter set, mapped to each sub-service's
    // own expected param names/shape.
    // ============================================================

    private function filters(array $r): array
    {
        $start = $r['start_date'] ?? $r['startDate'] ?? now()->subDays(29)->toDateString();
        $end   = $r['end_date'] ?? $r['endDate'] ?? now()->toDateString();

        return [
            'start' => $start,
            'end'   => $end,

            'companyIds'  => $this->ids($r['companyIds'] ?? $r['companyId'] ?? null),
            'sectorIds'   => $this->ids($r['sectorIds'] ?? $r['sectorId'] ?? null),
            'vendorIds'   => $this->ids($r['vendorIds'] ?? $r['vendorId'] ?? null),
            'productIds'  => $this->ids($r['productIds'] ?? $r['productId'] ?? null),
            'categoryIds' => $this->ids($r['categoryIds'] ?? $r['categoryId'] ?? null),
        ];
    }

    private function toProcurementParams(array $f): array
    {
        return [
            'start_date'  => $f['start'],
            'end_date'    => $f['end'],
            'companyIds'  => $f['companyIds'],
            'sectorIds'   => $f['sectorIds'],
            'vendorIds'   => $f['vendorIds'],
            'productIds'  => $f['productIds'],
            'categoryIds' => $f['categoryIds'],
        ];
    }

    private function toQcReceivingParams(array $f): array
    {
        return [
            'start_date'  => $f['start'],
            'end_date'    => $f['end'],
            'companyIds'  => $f['companyIds'],
            'sectorIds'   => $f['sectorIds'],
            'vendorIds'   => $f['vendorIds'],
            'productIds'  => $f['productIds'],
            'categoryIds' => $f['categoryIds'],
        ];
    }

    private function toInventoryParams(array $f): array
    {
        return [
            'start_date'  => $f['start'],
            'end_date'    => $f['end'],
            'companyIds'  => $f['companyIds'],
            'sectorIds'   => $f['sectorIds'],
            'productIds'  => $f['productIds'],
            'categoryIds' => $f['categoryIds'],
        ];
    }

    private function toQuarantineParams(array $f): array
    {
        return [
            'startDate'   => $f['start'],
            'endDate'     => $f['end'],
            // Quarantine's own filter calls sectors "points" — same IDs, different name.
            'pointIds'    => $f['sectorIds'],
            'productIds'  => $f['productIds'],
            'categoryIds' => $f['categoryIds'],
        ];
    }

    // ============================================================
    // Executive summary
    // ============================================================

    private function executiveCards(array $procurement, array $qcReceiving, array $inventoryStock, array $quarantine): array
    {
        $pCards  = $procurement['procurementPipeline']['cards'] ?? [];
        $qCards  = $qcReceiving['receivingQcOverview']['cards'] ?? [];
        $sCards  = $inventoryStock['stockOverview']['cards'] ?? [];
        $saCards = $inventoryStock['stockAlerts']['cards'] ?? [];
        $qtCards = $quarantine['cards'] ?? [];

        return [
            ['key' => 'purchaseOrderAmount', 'label' => 'Purchase Order Value', 'value' => $this->cardValue($pCards, 'purchaseOrderAmount')],
            ['key' => 'pendingPoValue', 'label' => 'Pending PO Value', 'value' => $this->cardValue($pCards, 'pendingPoValue')],
            ['key' => 'grnValue', 'label' => 'Goods Received Value', 'value' => $this->cardValue($qCards, 'grnValue')],
            ['key' => 'qcPassRate', 'label' => 'QC Pass Rate %', 'value' => $this->cardValue($qCards, 'qcPassRate')],
            ['key' => 'outstandingPayable', 'label' => 'Outstanding Payable', 'value' => $this->cardValue($qCards, 'outstandingPayable')],
            ['key' => 'totalStockValue', 'label' => 'Total Stock Value', 'value' => $this->cardValue($sCards, 'totalValue')],
            ['key' => 'activeStockAlerts', 'label' => 'Active Stock Alerts', 'value' => $this->cardValue($saCards, 'activeAlerts')],
            ['key' => 'quarantineQty', 'label' => 'Quarantined Qty', 'value' => $this->cardValue($qtCards, 'quarantineQty')],
            ['key' => 'quarantinePendingQty', 'label' => 'Quarantine Pending Decision', 'value' => $this->cardValue($qtCards, 'pendingQty')],
            ['key' => 'quarantineRecoveryValue', 'label' => 'Quarantine Recovery Value', 'value' => $this->cardValue($qtCards, 'totalRecoveryValue')],
        ];
    }

    // ============================================================
    // Supply chain funnel — the end-to-end workflow view
    // ============================================================

    private function funnelStages(array $procurement, array $qcReceiving, array $inventoryStock, array $quarantine): array
    {
        $pCards  = $procurement['procurementPipeline']['cards'] ?? [];
        $qCards  = $qcReceiving['receivingQcOverview']['cards'] ?? [];
        $smCards = $inventoryStock['stockMovement']['cards'] ?? [];
        $qtCards = $quarantine['cards'] ?? [];

        return [
            [
                'key'   => 'productRequest',
                'label' => 'Product Requests',
                'count' => $this->cardValue($pCards, 'productRequestCount'),
                'value' => $this->cardValue($pCards, 'productRequestAmount'),
            ],
            [
                'key'   => 'requisition',
                'label' => 'Purchase Requisitions',
                'count' => $this->cardValue($pCards, 'requisitionCount'),
                'value' => $this->cardValue($pCards, 'requisitionAmount'),
            ],
            [
                'key'   => 'rfq',
                'label' => 'RFQs Sent',
                'count' => $this->cardValue($pCards, 'rfqCount'),
                'value' => null,
            ],
            [
                'key'   => 'quotation',
                'label' => 'Quotations Received',
                'count' => $this->cardValue($pCards, 'quotationsReceived'),
                'value' => null,
            ],
            [
                'key'   => 'purchaseOrder',
                'label' => 'Purchase Orders',
                'count' => $this->cardValue($pCards, 'purchaseOrderCount'),
                'value' => $this->cardValue($pCards, 'purchaseOrderAmount'),
            ],
            [
                'key'   => 'grn',
                'label' => 'Goods Received (GRN)',
                'count' => $this->cardValue($qCards, 'grnCount'),
                'value' => $this->cardValue($qCards, 'grnValue'),
            ],
            [
                'key'   => 'qcAccepted',
                'label' => 'QC Accepted Qty',
                'count' => $this->cardValue($qCards, 'acceptedQty'),
                'value' => null,
            ],
            [
                'key'   => 'qcRejected',
                'label' => 'QC Rejected Qty',
                'count' => $this->cardValue($qCards, 'rejectedQty'),
                'value' => null,
            ],
            [
                'key'   => 'stockReceived',
                'label' => 'Stock Received',
                'count' => $this->cardValue($smCards, 'receivedQty'),
                'value' => $this->cardValue($smCards, 'receivedValue'),
            ],
            [
                'key'   => 'stockIssued',
                'label' => 'Stock Issued',
                'count' => $this->cardValue($smCards, 'issuedQty'),
                'value' => $this->cardValue($smCards, 'issuedValue'),
            ],
            [
                'key'   => 'quarantined',
                'label' => 'Quarantined Qty',
                'count' => $this->cardValue($qtCards, 'quarantineQty'),
                'value' => null,
            ],
            [
                'key'   => 'quarantineReleased',
                'label' => 'Released back to Stock',
                'count' => $this->cardValue($qtCards, 'releasedQty'),
                'value' => null,
            ],
        ];
    }

    // ============================================================
    // Risk & exceptions
    // ============================================================

    private function riskCards(array $procurement, array $qcReceiving, array $inventoryStock, array $quarantine): array
    {
        $prAgingCards       = $procurement['prAging']['cards'] ?? [];
        $outstandingPoCards = $procurement['outstandingPurchaseOrders']['cards'] ?? [];
        $qCards             = $qcReceiving['receivingQcOverview']['cards'] ?? [];
        $saCards            = $inventoryStock['stockAlerts']['cards'] ?? [];
        $qtCards            = $quarantine['cards'] ?? [];

        return [
            ['key' => 'prPending15Plus', 'label' => 'PRs Pending 15+ Days', 'value' => $this->cardValue($prAgingCards, 'bucket_15_plus')],
            ['key' => 'overduePoCount', 'label' => 'Overdue Purchase Orders', 'value' => $this->cardValue($outstandingPoCards, 'overduePoCount')],
            ['key' => 'overduePoValue', 'label' => 'Overdue PO Value', 'value' => $this->cardValue($outstandingPoCards, 'overduePoValue')],
            ['key' => 'qcFailedQty', 'label' => 'QC Failed Qty', 'value' => $this->cardValue($qCards, 'qcFailedQty')],
            ['key' => 'qcPendingQty', 'label' => 'Pending QC Qty', 'value' => $this->cardValue($qCards, 'qcPendingQty')],
            ['key' => 'outstandingPayable', 'label' => 'Outstanding Payable', 'value' => $this->cardValue($qCards, 'outstandingPayable')],
            ['key' => 'lowStock', 'label' => 'Low Stock Items', 'value' => $this->cardValue($saCards, 'lowStock')],
            ['key' => 'expiringSoon', 'label' => 'Expiring Soon', 'value' => $this->cardValue($saCards, 'expiringSoon')],
            ['key' => 'quarantinePendingQty', 'label' => 'Quarantine Pending Decision', 'value' => $this->cardValue($qtCards, 'pendingQty')],
        ];
    }

    // ============================================================
    // Helpers
    // ============================================================

    private function cardValue(array $cards, string $key, $default = 0)
    {
        foreach ($cards as $card) {
            if (($card['key'] ?? null) === $key) {
                return $card['value'] ?? $default;
            }
        }

        return $default;
    }

    private function ids($value): array
    {
        if ($value === null || $value === '') {
            return [];
        }

        if (is_array($value)) {
            return array_values(array_filter(array_map('intval', $value)));
        }

        return array_values(array_filter(array_map('intval', explode(',', (string) $value))));
    }

    private function list($value): array
    {
        if ($value === null || $value === '') {
            return [];
        }
        if (is_array($value)) {
            $value = implode(',', $value);
        }
        if ($value === '' || strtolower((string) $value) === 'all') {
            return [];
        }
        return array_values(array_filter(array_map('trim', explode(',', (string) $value))));
    }

}
