<?php

namespace App\Services\DashboardHub;

use App\Services\ComplianceReportService;
use App\Services\DashboardHub\Concerns\BuildsDashboardFilters;
use App\Services\ScmReportingWorkspaceService;
use Illuminate\Contracts\Auth\Authenticatable;

class ReportsDashboardService
{
    use BuildsDashboardFilters;

    public function __construct(
        private ScmReportingWorkspaceService $workspaceService,
        private ComplianceReportService $complianceReportService,
    ) {
    }

    public function summaryCards(array $filters, ?Authenticatable $user = null): array
    {
        $workspaceFilters = $this->toWorkspaceFilters($filters);
        $metrics = $this->complianceReportService->getDashboardMetrics($workspaceFilters);
        $workspace = $this->workspaceService->buildWorkspace($workspaceFilters, $user);
        $dashboard = $workspace['dashboard'] ?? [];

        return [
            'cards' => [
                ['key' => 'accuracy', 'label' => 'Inventory accuracy', 'value' => $metrics['accuracy'] ?? $dashboard['inventoryAccuracy'] ?? 100, 'format' => 'percent', 'tone' => 'emerald'],
                ['key' => 'cycle_counts', 'label' => 'Pending cycle counts', 'value' => $metrics['pending_counts'] ?? $dashboard['pendingCycleCounts'] ?? 0, 'format' => 'number', 'tone' => 'cyan'],
                ['key' => 'adjustments', 'label' => 'Approved adjustments', 'value' => $metrics['approved_adjustments'] ?? $dashboard['approvedAdjustments'] ?? 0, 'format' => 'number', 'tone' => 'indigo'],
                ['key' => 'vendor_scorecards', 'label' => 'Vendor scorecards', 'value' => $dashboard['vendorScorecards'] ?? 0, 'format' => 'number', 'tone' => 'amber'],
                ['key' => 'overdue_payables', 'label' => 'Overdue payables', 'value' => $dashboard['payableOverdueAmount'] ?? 0, 'format' => 'currency', 'tone' => 'rose'],
            ],
        ];
    }

    public function chart(string $chartKey, array $filters, ?Authenticatable $user = null): array
    {
        if ($chartKey === 'compliance_chart') {
            $metrics = $this->complianceReportService->getDashboardMetrics($this->toWorkspaceFilters($filters));

            return [
                'type' => 'bar',
                'categories' => ['Accuracy', 'Pending counts', 'Adjustments', 'Variances'],
                'series' => [[
                    'name' => 'Compliance',
                    'data' => [
                        (float) ($metrics['accuracy'] ?? 0),
                        (float) ($metrics['pending_counts'] ?? 0),
                        (float) ($metrics['approved_adjustments'] ?? 0),
                        (float) ($metrics['open_variances'] ?? 0),
                    ],
                ]],
            ];
        }

        return ['type' => 'bar', 'categories' => [], 'series' => []];
    }

    public function table(string $tableKey, array $filters, ?Authenticatable $user = null): array
    {
        $workspace = $this->workspaceService->buildWorkspace($this->toWorkspaceFilters($filters), $user);

        if ($tableKey === 'summary_table') {
            return [
                'rows' => collect($workspace['rows'] ?? [])->take(30)->values()->all(),
                'meta' => ['total' => count($workspace['rows'] ?? [])],
            ];
        }

        return [
            'rows' => $workspace['cards'] ?? [],
            'meta' => ['total' => count($workspace['cards'] ?? [])],
        ];
    }

    public function reportLinks(): array
    {
        return [
            'links' => [
                ['label' => 'Compliance reports', 'path' => '/compliance-reports'],
                ['label' => 'Vendor scorecards', 'path' => '/vendor-scorecards'],
                ['label' => 'Cycle counts', 'path' => '/cycle-counts'],
                ['label' => 'SCM operations guide', 'path' => '/scm-operations-guide'],
            ],
        ];
    }

    public function alerts(array $filters, ?Authenticatable $user = null): array
    {
        return ['items' => []];
    }
}
