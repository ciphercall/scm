<?php

namespace App\Services;

use App\Models\ComplianceReport;
use App\Models\CycleCount;
use App\Models\CountAdjustment;
use App\Models\Company;
use App\Models\Stock;
use App\Models\SupplierInvoice;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ComplianceReportService
{
    protected function normalizeStatusFilter(array $params): ?array
    {
        if (!isset($params['status']) || $params['status'] === null || $params['status'] === '') {
            return null;
        }

        $statuses = collect(explode(',', (string) $params['status']))
            ->map(fn ($status) => trim((string) $status))
            ->filter()
            ->values()
            ->all();

        return count($statuses) > 0 ? $statuses : null;
    }

    protected function resolveDateRange(array $params): array
    {
        $start = isset($params['startDate']) && $params['startDate']
            ? Carbon::parse($params['startDate'])->startOfDay()
            : now()->startOfMonth();
        $end = isset($params['endDate']) && $params['endDate']
            ? Carbon::parse($params['endDate'])->endOfDay()
            : now()->endOfDay();

        return [$start, $end];
    }

    protected function cycleCountQuery(array $params)
    {
        [$start, $end] = $this->resolveDateRange($params);
        $statuses = $this->normalizeStatusFilter($params);

        return CycleCount::query()
            ->with(['plan', 'product', 'stock'])
            ->whereBetween('created_at', [$start, $end])
            ->when(isset($params['sectorId']) && $params['sectorId'], fn ($query) => $query->where('sectorId', $params['sectorId']))
            ->when(isset($params['companyId']) && $params['companyId'], function ($query) use ($params) {
                $query->whereHas('plan', fn ($planQuery) => $planQuery->where('companyId', $params['companyId']));
            })
            ->when(isset($params['productId']) && $params['productId'], fn ($query) => $query->where('productId', $params['productId']))
            ->when($statuses, fn ($query) => $query->whereIn('status', $statuses));
    }

    protected function countAdjustmentQuery(array $params)
    {
        [$start, $end] = $this->resolveDateRange($params);
        $statuses = $this->normalizeStatusFilter($params);

        return CountAdjustment::query()
            ->with(['items.product', 'company', 'sector'])
            ->whereBetween('created_at', [$start, $end])
            ->when(isset($params['sectorId']) && $params['sectorId'], fn ($query) => $query->where('sectorId', $params['sectorId']))
            ->when(isset($params['companyId']) && $params['companyId'], fn ($query) => $query->where('companyId', $params['companyId']))
            ->when(isset($params['productId']) && $params['productId'], function ($query) use ($params) {
                $query->whereHas('items', fn ($itemQuery) => $itemQuery->where('productId', $params['productId']));
            })
            ->when($statuses, fn ($query) => $query->whereIn('status', $statuses));
    }

    protected function stockQuery(array $params)
    {
        $statuses = $this->normalizeStatusFilter($params);

        return Stock::query()
            ->with(['product', 'sector', 'company'])
            ->where('quantity', '>', 0)
            ->when(isset($params['sectorId']) && $params['sectorId'], fn ($query) => $query->where('sectorId', $params['sectorId']))
            ->when(isset($params['companyId']) && $params['companyId'], fn ($query) => $query->where('companyId', $params['companyId']))
            ->when(isset($params['productId']) && $params['productId'], fn ($query) => $query->where('productId', $params['productId']))
            ->when($statuses, fn ($query) => $query->where('status', $params['status']));
    }

    public function generateReport(string $type, array $params): ComplianceReport
    {
        $company = Company::findOrFail($params['companyId']);
        
        $reportData = match ($type) {
            'inventory_accuracy' => $this->generateInventoryAccuracyReport($params),
            'variance_analysis'  => $this->generateVarianceAnalysis($params),
            default              => ['message' => 'Report logic pending'],
        };

        return ComplianceReport::create([
            'reportNo'    => $this->generateReportNo($company),
            'companyId'   => $company->id,
            'reportType'  => $type,
            'title'       => ucwords(str_replace('_', ' ', $type)),
            'reportDate'  => now(),
            'periodStart' => $params['startDate'],
            'periodEnd'   => $params['endDate'],
            'reportData'  => $reportData,
            'summary'     => $reportData['summary'] ?? [],
            'parameters'  => $params,
            'status'      => 'generated',
            'generatedBy' => auth()->id() ?? 1,
            'generatedAt' => now(),
        ]);
    }

    public function generateInventoryAccuracyReport(array $params): array
    {
        $counts = $this->cycleCountQuery($params)->get();

        $totalChecked = $counts->count();
        $accurateCounts = $counts->where('varianceQty', 0)->count();
        
        $accuracyRate = $totalChecked > 0 ? ($accurateCounts / $totalChecked) * 100 : 100;

        return [
            'details' => $counts,
            'summary' => [
                'total_items_checked' => $totalChecked,
                'accuracy_rate'       => round($accuracyRate, 2),
                'net_variance_value'  => $counts->sum('varianceValue')
            ]
        ];
    }

    public function getInventoryAccuracy(int $sectorId, array $dateRange): float
    {
        $report = $this->generateInventoryAccuracyReport([
            'sectorId' => $sectorId,
            'startDate'   => $dateRange[0],
            'endDate'     => $dateRange[1]
        ]);

        return $report['summary']['accuracy_rate'];
    }

    public function generateReportNo(Company $company): string
    {
        return "REP-" . strtoupper(substr($company->name, 0, 3)) . "-" . now()->timestamp;
    }

    public function finalizeReport(ComplianceReport $report, int $userId): ComplianceReport
    {
        $report->update([
            'status'      => 'finalized',
            'finalizedBy' => $userId,
            'finalizedAt' => now()
        ]);
        return $report;
    }

    public function generateVarianceAnalysis(array $params): array
    {
        $counts = $this->cycleCountQuery($params)
            ->where('varianceQty', '!=', 0)
            ->orderByRaw('ABS("varianceQty") DESC')
            ->get();

        return [
            'details' => $counts,
            'summary' => [
                'variance_item_count' => $counts->count(),
                'net_variance_qty' => round($counts->sum('varianceQty'), 4),
                'net_variance_value' => round($counts->sum('varianceValue'), 2),
                'largest_variance_qty' => round($counts->max(fn ($item) => abs((float) $item->varianceQty)), 4),
            ],
        ];
    }

    public function getCycleCountSummary(array $params): array
    {
        $counts = $this->cycleCountQuery($params)->get();

        return [
            'details' => $counts,
            'summary' => [
                'total_counts' => $counts->count(),
                'pending_counts' => $counts->where('status', 'pending')->count(),
                'completed_counts' => $counts->whereIn('status', ['counted', 'recounted', 'variance_approved', 'adjusted'])->count(),
                'variance_items' => $counts->where('varianceQty', '!=', 0)->count(),
                'variance_value' => round($counts->sum('varianceValue'), 2),
            ],
        ];
    }

    public function getAdjustmentSummary(array $params): array
    {
        $adjustments = $this->countAdjustmentQuery($params)->get();

        return [
            'details' => $adjustments,
            'summary' => [
                'total_adjustments' => $adjustments->count(),
                'draft_adjustments' => $adjustments->where('status', 'draft')->count(),
                'pending_approval_adjustments' => $adjustments->where('status', 'pending_approval')->count(),
                'approved_adjustments' => $adjustments->where('status', 'approved')->count(),
                'posted_adjustments' => $adjustments->where('status', 'posted')->count(),
                'net_adjustment_value' => round($adjustments->sum('netAdjustment'), 2),
            ],
        ];
    }

    public function getAuditTrail(array $params): array
    {
        $counts = $this->cycleCountQuery($params)->get()->map(function ($count) {
            return [
                'type' => 'cycle_count',
                'id' => $count->id,
                'status' => $count->status,
                'reference' => optional($count->plan)->planNo,
                'product' => optional($count->product)->productName ?? optional($count->product)->name,
                'varianceQty' => $count->varianceQty,
                'createdAt' => $count->created_at,
                'updatedAt' => $count->updated_at,
            ];
        });

        $adjustments = $this->countAdjustmentQuery($params)->get()->map(function ($adjustment) {
            return [
                'type' => 'count_adjustment',
                'id' => $adjustment->id,
                'status' => $adjustment->status,
                'reference' => $adjustment->adjustmentNo,
                'product' => null,
                'varianceQty' => null,
                'createdAt' => $adjustment->created_at,
                'updatedAt' => $adjustment->updated_at,
            ];
        });

        $reports = ComplianceReport::query()
            ->when(isset($params['companyId']) && $params['companyId'], fn ($query) => $query->where('companyId', $params['companyId']))
            ->when($this->normalizeStatusFilter($params), fn ($query, $statuses) => $query->whereIn('status', $statuses))
            ->latest()
            ->limit(25)
            ->get()
            ->map(function ($report) {
                return [
                    'type' => 'compliance_report',
                    'id' => $report->id,
                    'status' => $report->status,
                    'reference' => $report->reportNo,
                    'product' => null,
                    'varianceQty' => null,
                    'createdAt' => $report->created_at,
                    'updatedAt' => $report->updated_at,
                ];
            });

        $trail = $counts
            ->concat($adjustments)
            ->concat($reports)
            ->sortByDesc('updatedAt')
            ->values();

        return [
            'details' => $trail,
            'summary' => [
                'entries' => $trail->count(),
                'latest_event_at' => optional($trail->first())['updatedAt'] ?? null,
            ],
        ];
    }

    public function generateStockAgingReport(array $params): array
    {
        $stocks = $this->stockQuery($params)->get();

        $buckets = [
            '0_30' => 0,
            '31_60' => 0,
            '61_90' => 0,
            'over_90' => 0,
        ];

        foreach ($stocks as $stock) {
            $days = $stock->lastMovementAt ? Carbon::parse($stock->lastMovementAt)->diffInDays(now()) : 999;
            if ($days <= 30) {
                $buckets['0_30']++;
            } elseif ($days <= 60) {
                $buckets['31_60']++;
            } elseif ($days <= 90) {
                $buckets['61_90']++;
            } else {
                $buckets['over_90']++;
            }
        }

        return [
            'details' => $stocks,
            'summary' => [
                'total_stock_lines' => $stocks->count(),
                'aging_buckets' => $buckets,
                'total_stock_value' => round($stocks->sum('totalValue'), 2),
            ],
        ];
    }

    public function getSlowMovingReport(array $params): array
    {
        $thresholdDays = (int) ($params['slowMovingDays'] ?? 60);
        // Slow-moving measures issuable inventory only; in_custody rows are
        // deployed stock, not idle inventory.
        $stocks = $this->stockQuery($params)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where(function ($query) use ($thresholdDays) {
                $query->whereNull('lastMovementAt')
                    ->orWhere('lastMovementAt', '<=', now()->subDays($thresholdDays));
            })
            ->orderBy('lastMovementAt')
            ->get();

        return [
            'details' => $stocks,
            'summary' => [
                'threshold_days' => $thresholdDays,
                'slow_moving_count' => $stocks->count(),
                'slow_moving_value' => round($stocks->sum('totalValue'), 2),
            ],
        ];
    }

    public function getDeadStockReport(array $params): array
    {
        $thresholdDays = (int) ($params['deadStockDays'] ?? 120);
        // Dead stock measures issuable inventory only; in_custody rows are
        // deployed stock, not idle inventory.
        $stocks = $this->stockQuery($params)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where(function ($query) use ($thresholdDays) {
                $query->whereNull('lastMovementAt')
                    ->orWhere('lastMovementAt', '<=', now()->subDays($thresholdDays));
            })
            ->get();

        return [
            'details' => $stocks,
            'summary' => [
                'threshold_days' => $thresholdDays,
                'dead_stock_count' => $stocks->count(),
                'dead_stock_value' => round($stocks->sum('totalValue'), 2),
            ],
        ];
    }

    public function getDashboardMetrics(array $params = []): array
    {
        [$start, $end] = $this->resolveDateRange($params);
        $statuses = $this->normalizeStatusFilter($params);

        $invoices = SupplierInvoice::query()
            ->when(isset($params['companyId']) && $params['companyId'], fn ($query) => $query->where('companyId', $params['companyId']))
            ->when(isset($params['vendorId']) && $params['vendorId'], fn ($query) => $query->where('vendorId', $params['vendorId']))
            ->when(isset($params['productId']) && $params['productId'], function ($query) use ($params) {
                $query->whereHas('items', fn ($itemQuery) => $itemQuery->where('productId', $params['productId']));
            })
            ->when($statuses, fn ($query) => $query->whereIn('status', $statuses))
            ->whereBetween('invoiceDate', [$start, $end])
            ->get();

        $adjustments = $this->countAdjustmentQuery($params)->get();
        $counts = $this->cycleCountQuery($params)->get();

        return [
            'accuracy' => isset($params['sectorId']) && $params['sectorId']
                ? $this->getInventoryAccuracy((int) $params['sectorId'], [$start, $end])
                : ($counts->count() > 0 ? round(($counts->where('varianceQty', 0)->count() / $counts->count()) * 100, 2) : 100),
            'pending_counts' => $counts->where('status', 'pending')->count(),
            'total_variance_value' => round($counts->sum('varianceValue'), 2),
            'approved_adjustments' => $adjustments->where('status', 'approved')->count(),
            'posted_adjustments' => $adjustments->where('status', 'posted')->count(),
            'overdue_invoices' => $invoices->where('dueDate', '<', now()->toDateString())->where('balanceAmount', '>', 0)->count(),
            'overdue_invoice_amount' => round($invoices->filter(fn ($invoice) => $invoice->dueDate && $invoice->dueDate->isPast() && (float) $invoice->balanceAmount > 0)->sum('balanceAmount'), 2),
        ];
    }
}