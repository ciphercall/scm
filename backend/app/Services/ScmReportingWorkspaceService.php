<?php

namespace App\Services;

use App\Models\ProductRequest;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\Putaway;
use App\Models\QcInspection;
use App\Models\Rfq;
use App\Models\SupplierInvoice;
use App\Models\VendorKpiMonthly;
use App\Models\VendorQuotation;
use App\Models\VendorReturn;
use App\Models\VendorScorecard;
use App\Models\Wastage;
use App\Models\WorkOrder;
use Carbon\Carbon;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class ScmReportingWorkspaceService
{
    public function __construct(
        private ComplianceReportService $complianceReportService,
        private StockAlertService $stockAlertService,
    ) {
    }

    public function buildWorkspace(array $filters = [], ?Authenticatable $user = null): array
    {
        $normalized = $this->normalizeFilters($filters);
        $cacheKey = 'scm_reporting_workspace:' . md5(json_encode([
            'filters' => $normalized,
            'userId' => $user?->getAuthIdentifier(),
            'companyId' => $user?->companyId ?? null,
        ]));

        return Cache::remember($cacheKey, now()->addSeconds(30), function () use ($normalized, $user) {
            return $this->computeWorkspace($normalized, $user);
        });
    }

    private function computeWorkspace(array $filters, ?Authenticatable $user): array
    {
        $productRequestCount = $this->productRequestQuery($filters)->count();
        $pendingRequisitionApprovals = $this->purchaseRequisitionQuery($filters)
            ->whereNotIn(DB::raw('LOWER(status)'), ['approved', 'rejected', 'cancelled'])
            ->count();
        $activeRfqs = $this->rfqQuery($filters)
            ->whereNotIn(DB::raw('LOWER(status)'), ['closed', 'cancelled'])
            ->count();
        $quotationCount = $this->quotationQuery($filters)->count();
        $purchaseOrderCount = $this->purchaseOrderQuery($filters)->count();
        $pendingQcCount = $this->pendingQcQuery($filters)->count();
        $pendingPutawayQty = (float) $this->pendingPutawayQuery($filters)->sum('totalQty');

        $stockSummaryRows = $this->getStockSummaryRows($filters);
        $stockValue = round(collect($stockSummaryRows)->sum('totalValue'), 2);
        $lowStockItems = $this->getLowStockRecommendations($filters, $user);

        $supplierInvoiceItems = $this->getSupplierInvoiceItems($filters);
        $overdueInvoices = array_values(array_filter($supplierInvoiceItems, function (array $invoice): bool {
            return ($invoice['balanceAmount'] ?? 0) > 0 && ($invoice['dueInDays'] ?? 0) < 0;
        }));
        $overdueAmount = round(collect($overdueInvoices)->sum('balanceAmount'), 2);
        $agingSummary = $this->buildAgingSummary($supplierInvoiceItems);

        $vendorKpiItems = $this->getVendorKpiItems($filters);
        $vendorSnapshot = count($vendorKpiItems) > 0
            ? $this->pickVendorName($vendorKpiItems[0]) . ' leads current KPI list'
            : 'No vendor KPI snapshot available';

        $vendorScorecardItems = $this->getVendorScorecardItems($filters);
        $latestVendorScorecards = $this->latestVendorScorecards($vendorScorecardItems);
        usort($latestVendorScorecards, fn (array $left, array $right) => ($right['totalScore'] <=> $left['totalScore']));
        $topVendorScorecard = $latestVendorScorecards[0] ?? null;
        $lowestVendorScorecard = $latestVendorScorecards[count($latestVendorScorecards) - 1] ?? null;

        $vendorReturnCount = $this->vendorReturnQuery($filters)->count();
        $wastageCount = $this->wastageQuery($filters)->count();
        $activeWorkOrders = $this->workOrderQuery($filters)->count();

        $complianceMetrics = $this->complianceReportService->getDashboardMetrics($filters);
        $cycleSummary = $this->complianceReportService->getCycleCountSummary($filters)['summary'] ?? [];
        $varianceSummary = $this->complianceReportService->generateVarianceAnalysis($filters)['summary'] ?? [];
        $adjustmentSummary = $this->complianceReportService->getAdjustmentSummary($filters)['summary'] ?? [];

        $dashboard = [
            'pendingProductRequests' => $productRequestCount,
            'pendingRequisitionApprovals' => $pendingRequisitionApprovals,
            'activeRfqs' => $activeRfqs,
            'pendingQc' => $pendingQcCount,
            'pendingPutawayQty' => $pendingPutawayQty,
            'lowStockAlerts' => count($lowStockItems),
            'payableOverdueAmount' => $overdueAmount,
            'vendorPerformanceSnapshot' => $vendorSnapshot,
            'vendorScorecards' => count($latestVendorScorecards),
            'topVendorScore' => (float) ($topVendorScorecard['totalScore'] ?? 0),
            'inventoryAccuracy' => $this->toNumber($complianceMetrics['accuracy'] ?? 100, 100),
            'pendingCycleCounts' => (int) ($complianceMetrics['pending_counts'] ?? ($cycleSummary['pending_counts'] ?? 0)),
            'approvedAdjustments' => (int) ($adjustmentSummary['approved_adjustments'] ?? ($complianceMetrics['approved_adjustments'] ?? 0)),
            'activeWorkOrders' => $activeWorkOrders,
            'stockValue' => $stockValue,
        ];

        $cards = [
            [
                'id' => 'procurement',
                'title' => 'Procurement Pipeline',
                'description' => 'Demand, requisition, RFQ, quotation, and PO motion from live transactional modules.',
                'metric' => sprintf('%d requests • %d RFQs', $dashboard['pendingProductRequests'], $dashboard['activeRfqs']),
            ],
            [
                'id' => 'receiving',
                'title' => 'Receiving and QC',
                'description' => 'Pending inspection and putaway load using current backend receiving queues.',
                'metric' => sprintf('%d QC pending • %s qty to place', $dashboard['pendingQc'], $this->formatNumber($dashboard['pendingPutawayQty'])),
            ],
            [
                'id' => 'inventory',
                'title' => 'Inventory and Accuracy',
                'description' => 'Stock value, low-stock pressure, and cycle-count accuracy read from live inventory and compliance endpoints.',
                'metric' => sprintf('%d low-stock • %s%% accuracy', $dashboard['lowStockAlerts'], $this->formatNumber($dashboard['inventoryAccuracy'])),
            ],
            [
                'id' => 'vendor',
                'title' => 'Vendor Performance',
                'description' => 'Vendor KPI and product-specific sourcing posture based on current backend vendor reporting and scorecard data.',
                'metric' => count($latestVendorScorecards) > 0
                    ? sprintf('%d scorecards • top %s', count($latestVendorScorecards), $this->formatNumber($dashboard['topVendorScore']))
                    : $dashboard['vendorPerformanceSnapshot'],
            ],
            [
                'id' => 'financial',
                'title' => 'Payable Aging',
                'description' => 'Overdue supplier exposure and aging visibility from supplier invoice reports.',
                'metric' => '৳' . $this->formatNumber($dashboard['payableOverdueAmount']) . ' overdue',
            ],
            [
                'id' => 'recovery',
                'title' => 'Wastage and Recovery',
                'description' => 'Loss, wastage, and vendor-return visibility from live exception-flow modules.',
                'metric' => sprintf('%d wastages • %d returns', $wastageCount, $vendorReturnCount),
            ],
            [
                'id' => 'production',
                'title' => 'Production and Compliance',
                'description' => 'Active work orders, cycle counts, and approved adjustment readiness across operations.',
                'metric' => sprintf('%d work orders • %d approved adjustments', $dashboard['activeWorkOrders'], $dashboard['approvedAdjustments']),
            ],
        ];

        $rows = [
            ['family' => 'procurement', 'title' => 'Pending product requests', 'value' => $dashboard['pendingProductRequests'], 'context' => 'Live request records awaiting downstream processing'],
            ['family' => 'procurement', 'title' => 'Pending requisition approvals', 'value' => $dashboard['pendingRequisitionApprovals'], 'context' => 'Requisitions not yet approved, rejected, or cancelled'],
            ['family' => 'procurement', 'title' => 'Active RFQs', 'value' => $dashboard['activeRfqs'], 'context' => 'RFQs still open for response or evaluation'],
            ['family' => 'procurement', 'title' => 'Quotations received', 'value' => $quotationCount, 'context' => 'Vendor commercial responses captured in the sourcing module'],
            ['family' => 'procurement', 'title' => 'Purchase orders', 'value' => $purchaseOrderCount, 'context' => 'Live purchase-order records in the current filtered scope'],
            ['family' => 'receiving', 'title' => 'Pending QC inspections', 'value' => $dashboard['pendingQc'], 'context' => 'Inspection queue still awaiting completion'],
            ['family' => 'receiving', 'title' => 'Pending putaway quantity', 'value' => $this->formatNumber($dashboard['pendingPutawayQty']), 'context' => 'Approved receiving stock still awaiting placement'],
            ['family' => 'inventory', 'title' => 'Stock valuation', 'value' => '৳' . $this->formatNumber($dashboard['stockValue']), 'context' => 'Total live stock value from summary report rows'],
            ['family' => 'inventory', 'title' => 'Low stock alerts', 'value' => $dashboard['lowStockAlerts'], 'context' => 'Products below reorder thresholds'],
            ['family' => 'inventory', 'title' => 'Inventory accuracy', 'value' => $this->formatNumber($dashboard['inventoryAccuracy']) . '%', 'context' => 'Cycle-count accuracy reported for the filtered period'],
            ['family' => 'financial', 'title' => 'Overdue invoices', 'value' => count($overdueInvoices), 'context' => 'Supplier invoices with due dates already passed'],
            ['family' => 'financial', 'title' => 'Overdue amount', 'value' => '৳' . $this->formatNumber($dashboard['payableOverdueAmount']), 'context' => 'Outstanding overdue payable exposure'],
            ['family' => 'financial', 'title' => 'Aging buckets', 'value' => count($agingSummary), 'context' => 'Supplier-invoice aging summary buckets returned by backend'],
            ['family' => 'vendor', 'title' => 'Vendor KPI rows', 'value' => count($vendorKpiItems), 'context' => $dashboard['vendorPerformanceSnapshot']],
            ['family' => 'vendor', 'title' => 'Vendor product scorecards', 'value' => count($latestVendorScorecards), 'context' => count($latestVendorScorecards) > 0 ? 'Live product-aware scorecards available for sourcing review' : 'Select a product or vendor filter to load live scorecards'],
            ['family' => 'vendor', 'title' => 'Top vendor-product score', 'value' => $topVendorScorecard['totalScore'] ?? '-', 'context' => $topVendorScorecard ? $topVendorScorecard['vendorName'] . ' on ' . $topVendorScorecard['productName'] : 'No scorecard in scope'],
            ['family' => 'vendor', 'title' => 'Lowest vendor-product score', 'value' => $lowestVendorScorecard['totalScore'] ?? '-', 'context' => $lowestVendorScorecard ? $lowestVendorScorecard['vendorName'] . ' on ' . $lowestVendorScorecard['productName'] : 'No scorecard in scope'],
            ['family' => 'recovery', 'title' => 'Vendor returns', 'value' => $vendorReturnCount, 'context' => 'Active and historic RTV records in scope'],
            ['family' => 'recovery', 'title' => 'Wastage events', 'value' => $wastageCount, 'context' => 'Wastage and disposal precursor records in scope'],
            ['family' => 'production', 'title' => 'Active work orders', 'value' => $dashboard['activeWorkOrders'], 'context' => 'Work orders currently in progress'],
            ['family' => 'production', 'title' => 'Pending cycle counts', 'value' => $dashboard['pendingCycleCounts'], 'context' => 'Count lines still pending in the current period'],
            ['family' => 'production', 'title' => 'Approved adjustments', 'value' => $dashboard['approvedAdjustments'], 'context' => 'Count adjustments approved but not necessarily posted'],
            ['family' => 'production', 'title' => 'Variance value', 'value' => '৳' . $this->formatNumber($varianceSummary['net_variance_value'] ?? 0), 'context' => 'Net variance from compliance variance analysis'],
        ];

        return [
            'filters' => $filters,
            'dashboard' => $dashboard,
            'cards' => $cards,
            'rows' => $rows,
            'details' => [
                'vendorScorecards' => $vendorScorecardItems,
                'latestVendorScorecards' => $latestVendorScorecards,
                'supplierInvoices' => $supplierInvoiceItems,
                'overdueInvoices' => $overdueInvoices,
                'agingSummary' => $agingSummary,
            ],
        ];
    }

    private function normalizeFilters(array $filters): array
    {
        $startDate = $filters['startDate'] ?? $filters['start_date'] ?? Carbon::now()->startOfMonth()->format('Y-m-d');
        $endDate = $filters['endDate'] ?? $filters['end_date'] ?? Carbon::now()->format('Y-m-d');

        return [
            'companyId' => $this->normalizeId($filters['companyId'] ?? $filters['company_id'] ?? null),
            'sectorId' => $this->normalizeId($filters['sectorId'] ?? $filters['sector_id'] ?? null),
            'vendorId' => $this->normalizeId($filters['vendorId'] ?? null),
            'productId' => $this->normalizeId($filters['productId'] ?? null),
            'status' => $this->normalizeStatus($filters['status'] ?? null),
            'startDate' => $this->formatDate($startDate) ?? Carbon::now()->startOfMonth()->format('Y-m-d'),
            'endDate' => $this->formatDate($endDate) ?? Carbon::now()->format('Y-m-d'),
        ];
    }

    private function applyDateRangeFilter(Builder $query, array $filters, string $column = 'created_at'): void
    {
        if (!empty($filters['startDate'])) {
            $query->whereDate($column, '>=', $filters['startDate']);
        }

        if (!empty($filters['endDate'])) {
            $query->whereDate($column, '<=', $filters['endDate']);
        }
    }

    private function productRequestQuery(array $filters): Builder
    {
        $query = ProductRequest::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function purchaseRequisitionQuery(array $filters): Builder
    {
        $query = PurchaseRequisition::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function rfqQuery(array $filters): Builder
    {
        $query = Rfq::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function quotationQuery(array $filters): Builder
    {
        $query = VendorQuotation::query();

        if ($filters['companyId'] || $filters['sectorId']) {
            $query->whereHas('rfq', function (Builder $rfqQuery) use ($filters) {
                if ($filters['companyId']) {
                    $rfqQuery->where('companyId', $filters['companyId']);
                }

                if ($filters['sectorId']) {
                    $rfqQuery->where('sectorId', $filters['sectorId']);
                }
            });
        }

        if ($filters['vendorId']) {
            $query->where('vendorId', $filters['vendorId']);
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function purchaseOrderQuery(array $filters): Builder
    {
        $query = PurchaseOrder::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->where('vendorId', $filters['vendorId']);
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function pendingQcQuery(array $filters): Builder
    {
        $query = QcInspection::query()->where('status', 'pending');

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->where('productId', $filters['productId']);
        }

        if ($filters['status'] && $filters['status'] !== 'pending') {
            $query->whereRaw('1 = 0');
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function pendingPutawayQuery(array $filters): Builder
    {
        $query = Putaway::query()->where('status', 'pending');

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status'] && $filters['status'] !== 'pending') {
            $query->whereRaw('1 = 0');
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function vendorReturnQuery(array $filters): Builder
    {
        $query = VendorReturn::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->where('vendorId', $filters['vendorId']);
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function wastageQuery(array $filters): Builder
    {
        $query = Wastage::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->whereHas('items', fn (Builder $itemQuery) => $itemQuery->where('productId', $filters['productId']));
        }

        if ($filters['status']) {
            $this->applyStatusFilter($query, $filters['status']);
        }

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function workOrderQuery(array $filters): Builder
    {
        $query = WorkOrder::query();

        $this->applyCompanySectorFilters($query, $filters);

        if ($filters['vendorId']) {
            $query->whereRaw('1 = 0');
        }

        if ($filters['productId']) {
            $query->where('productId', $filters['productId']);
        }

        $status = $filters['status'] ?: 'in_progress';
        $this->applyStatusFilter($query, $status);

        $this->applyDateRangeFilter($query, $filters);

        return $query;
    }

    private function getStockSummaryRows(array $filters): array
    {
        if ($filters['vendorId'] || $filters['status']) {
            return [];
        }

        return DB::table('view_scm_stock_sector_summary')
            ->when($filters['companyId'], fn ($query) => $query->where('companyId', $filters['companyId']))
            ->when($filters['sectorId'], fn ($query) => $query->where('sectorId', $filters['sectorId']))
            ->when($filters['productId'], fn ($query) => $query->where('productId', $filters['productId']))
            ->orderByDesc('totalValue')
            ->get()
            ->map(function (object $row): array {
                return [
                    'productId' => (int) $row->productId,
                    'productName' => (string) $row->productName,
                    'sku' => (string) $row->sku,
                    'sectorId' => (int) $row->sectorId,
                    'sectorName' => (string) $row->sectorName,
                    'totalQty' => (float) $row->totalQty,
                    'totalReserved' => (float) $row->totalReserved,
                    'totalAvailable' => (float) $row->totalAvailable,
                    'totalValue' => (float) $row->totalValue,
                ];
            })
            ->values()
            ->all();
    }

    private function getLowStockRecommendations(array $filters, ?Authenticatable $user): array
    {
        if ($filters['vendorId'] || $filters['status']) {
            return [];
        }

        $companyId = $filters['companyId'] ?? ($user?->companyId ?? null);
        $recommendations = $this->stockAlertService->getReorderRecommendations($companyId);

        return array_values(array_filter($recommendations, function (array $row) use ($filters): bool {
            if ($filters['sectorId'] && (int) ($row['sectorId'] ?? 0) !== $filters['sectorId']) {
                return false;
            }

            if ($filters['productId'] && (int) ($row['productId'] ?? 0) !== $filters['productId']) {
                return false;
            }

            return true;
        }));
    }

    private function getSupplierInvoiceItems(array $filters): array
    {
        $rows = DB::table('view_scm_supplier_invoice_snapshot')
            ->when($filters['companyId'], fn ($query) => $query->where('companyId', $filters['companyId']))
            ->when($filters['vendorId'], fn ($query) => $query->where('vendorId', $filters['vendorId']))
            ->when($filters['status'], fn ($query) => $query->whereRaw('LOWER(status) = ?', [$filters['status']]))
            ->when($filters['productId'], function ($query) use ($filters) {
                $query->whereExists(function ($matchQuery) use ($filters) {
                    $matchQuery->selectRaw('1')
                        ->from('view_scm_supplier_invoice_match_snapshot')
                        ->whereColumn('view_scm_supplier_invoice_match_snapshot.invoiceId', 'view_scm_supplier_invoice_snapshot.invoiceId')
                        ->where('productId', $filters['productId']);
                });
            })
            ->orderByDesc('invoiceDate')
            ->get();

        return $rows->map(function (object $row): array {
            $dueDate = $row->dueDate ? Carbon::parse($row->dueDate) : null;
            $dueInDays = $dueDate ? Carbon::now()->startOfDay()->diffInDays($dueDate->startOfDay(), false) : null;

            return [
                'id' => (int) $row->invoiceId,
                'invoiceNo' => (string) $row->invoiceNo,
                'vendorInvoiceNo' => (string) ($row->vendorInvoiceNo ?? ''),
                'vendorId' => $row->vendorId !== null ? (int) $row->vendorId : null,
                'vendorName' => (string) ($row->vendorName ?? ''),
                'companyId' => $row->companyId !== null ? (int) $row->companyId : null,
                'poId' => $row->poId !== null ? (int) $row->poId : null,
                'grnId' => $row->grnId !== null ? (int) $row->grnId : null,
                'status' => (string) $row->status,
                'invoiceDate' => $this->formatDate($row->invoiceDate),
                'dueDate' => $this->formatDate($row->dueDate),
                'receivedDate' => $this->formatDate($row->receivedDate),
                'grandTotal' => (float) $row->grandTotal,
                'totalAmount' => (float) $row->grandTotal,
                'balanceAmount' => (float) $row->balanceAmount,
                'dueInDays' => $dueInDays,
            ];
        })->values()->all();
    }

    private function getVendorKpiItems(array $filters): array
    {
        if ($filters['productId'] || $filters['status']) {
            return [];
        }

        $query = VendorKpiMonthly::query()->with('vendor:id,display_name,legal_name,vendor_code,name');

        if ($filters['vendorId']) {
            $query->where('vendor_id', $filters['vendorId']);
        } else {
            $query->where('year', now()->year)->where('month', now()->month);

            if ($filters['companyId']) {
                $query->where('company_id', $filters['companyId']);
            }
        }

        return $query->orderByDesc('year')
            ->orderByDesc('month')
            ->orderByDesc('id')
            ->get()
            ->map(function (VendorKpiMonthly $row): array {
                return [
                    'id' => $row->id,
                    'vendorId' => $row->vendor_id,
                    'vendorName' => $row->vendor?->display_name ?: ($row->vendor?->legal_name ?: ($row->vendor?->vendor_code ?: ($row->vendor?->name ?: 'Vendor ' . $row->vendor_id))),
                    'period' => [
                        'year' => $row->year,
                        'month' => $row->month,
                    ],
                    'volume' => [
                        'poCount' => $row->po_count,
                        'grnCount' => $row->grn_count,
                        'totalSpend' => (float) $row->total_spend,
                    ],
                    'performance' => [
                        'onTimeRate' => $this->formatNumber($row->ontime_delivery_rate) . '%',
                        'avgLeadDays' => (float) $row->avg_lead_days,
                        'qcPassRate' => $this->formatNumber($row->qc_pass_rate) . '%',
                        'defectRate' => $this->formatNumber($row->defect_rate) . '%',
                    ],
                    'updatedAt' => $this->formatDate($row->updated_at),
                ];
            })
            ->values()
            ->all();
    }

    private function getVendorScorecardItems(array $filters): array
    {
        if (!$filters['productId'] && !$filters['vendorId']) {
            return [];
        }

        $query = VendorScorecard::query()
            ->with(['vendor:id,display_name,legal_name,vendor_code,name', 'product:id,productName,productId,name'])
            ->when($filters['companyId'], fn ($builder) => $builder->where('companyId', $filters['companyId']))
            ->when($filters['vendorId'], fn ($builder) => $builder->where('vendorId', $filters['vendorId']))
            ->when($filters['productId'], fn ($builder) => $builder->where('productId', $filters['productId']))
            ->when($filters['status'], fn ($builder) => $builder->whereRaw('LOWER(status) = ?', [$filters['status']]));

        return $query->orderByDesc('scoreDate')
            ->orderByDesc('id')
            ->get()
            ->map(function (VendorScorecard $row): array {
                return [
                    'id' => $row->id,
                    'vendorId' => $row->vendorId,
                    'vendorName' => $row->vendor?->display_name ?: ($row->vendor?->legal_name ?: ($row->vendor?->vendor_code ?: ($row->vendor?->name ?: 'Vendor ' . $row->vendorId))),
                    'productId' => $row->productId,
                    'productName' => $row->product?->productName ?: ($row->product?->name ?: ($row->product?->productId ?: 'Product ' . $row->productId)),
                    'totalScore' => (float) $row->totalScore,
                    'scoreDate' => $this->formatDate($row->scoreDate),
                    'status' => (string) ($row->status ?? 'unknown'),
                    'factors' => [],
                ];
            })
            ->values()
            ->all();
    }

    private function latestVendorScorecards(array $records): array
    {
        $latest = [];

        foreach ($records as $record) {
            $key = ($record['vendorId'] ?? 'na') . '-' . ($record['productId'] ?? 'na');
            $current = $latest[$key] ?? null;
            $currentStamp = ($current['scoreDate'] ?? '') . '-' . ($current['id'] ?? 0);
            $nextStamp = ($record['scoreDate'] ?? '') . '-' . ($record['id'] ?? 0);

            if ($current === null || strcmp($nextStamp, $currentStamp) > 0) {
                $latest[$key] = $record;
            }
        }

        return array_values($latest);
    }

    private function buildAgingSummary(array $invoices): array
    {
        $buckets = [
            'current' => 0.0,
            'overdue_1_30' => 0.0,
            'overdue_31_60' => 0.0,
            'overdue_61_90' => 0.0,
            'overdue_over_90' => 0.0,
        ];

        foreach ($invoices as $invoice) {
            $balance = (float) ($invoice['balanceAmount'] ?? 0);
            $dueInDays = $invoice['dueInDays'] ?? null;

            if ($balance <= 0 || $dueInDays === null) {
                continue;
            }

            if ($dueInDays >= 0) {
                $buckets['current'] += $balance;
                continue;
            }

            $overdueDays = abs((int) $dueInDays);

            if ($overdueDays <= 30) {
                $buckets['overdue_1_30'] += $balance;
            } elseif ($overdueDays <= 60) {
                $buckets['overdue_31_60'] += $balance;
            } elseif ($overdueDays <= 90) {
                $buckets['overdue_61_90'] += $balance;
            } else {
                $buckets['overdue_over_90'] += $balance;
            }
        }

        return array_map(fn (float $value): float => round($value, 2), $buckets);
    }

    private function applyCompanySectorFilters(Builder $query, array $filters): void
    {
        if ($filters['companyId']) {
            $query->where('companyId', $filters['companyId']);
        }

        if ($filters['sectorId']) {
            $query->where('sectorId', $filters['sectorId']);
        }
    }

    private function applyStatusFilter(Builder $query, string $status): void
    {
        $query->whereRaw('LOWER(status) = ?', [$status]);
    }

    private function pickVendorName(array $record): string
    {
        return (string) ($record['vendorName'] ?? $record['vendor_name'] ?? $record['name'] ?? 'No vendor KPI snapshot');
    }

    private function normalizeId(mixed $value): ?int
    {
        $resolved = filter_var($value, FILTER_VALIDATE_INT);

        return $resolved && $resolved > 0 ? (int) $resolved : null;
    }

    private function normalizeStatus(mixed $value): string
    {
        return $value ? strtolower(trim((string) $value)) : '';
    }

    private function toNumber(mixed $value, float $fallback = 0): float
    {
        return is_numeric($value) ? (float) $value : $fallback;
    }

    private function formatDate(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return Carbon::parse($value)->format('Y-m-d');
    }

    private function formatNumber(mixed $value): string
    {
        $formatted = number_format($this->toNumber($value), 2, '.', ',');

        return rtrim(rtrim($formatted, '0'), '.');
    }
}