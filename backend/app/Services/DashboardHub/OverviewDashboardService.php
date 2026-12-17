<?php

namespace App\Services\DashboardHub;

use App\Services\ScmReportingWorkspaceService;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Facades\DB;

class OverviewDashboardService
{
  public function __construct(private ScmReportingWorkspaceService $workspaceService)
  {
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, ?Authenticatable $user = null): array
  {
    $workspace = $this->workspaceService->buildWorkspace([
      'startDate' => $filters['start_date'],
      'endDate' => $filters['end_date'],
      'companyId' => $filters['company_id'],
      'sectorId' => $filters['sector_id'],
    ], $user);

    $dashboard = $workspace['dashboard'] ?? [];

    return [
      'cards' => [
        ['key' => 'product_requests', 'label' => 'Product requests', 'value' => $dashboard['pendingProductRequests'] ?? 0, 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'pr_approvals', 'label' => 'PR approvals pending', 'value' => $dashboard['pendingRequisitionApprovals'] ?? 0, 'format' => 'number', 'tone' => 'amber'],
        ['key' => 'active_rfqs', 'label' => 'Active RFQs', 'value' => $dashboard['activeRfqs'] ?? 0, 'format' => 'number', 'tone' => 'indigo'],
        ['key' => 'pending_qc', 'label' => 'QC pending', 'value' => $dashboard['pendingQc'] ?? 0, 'format' => 'number', 'tone' => 'rose'],
        ['key' => 'low_stock', 'label' => 'Low stock alerts', 'value' => $dashboard['lowStockAlerts'] ?? 0, 'format' => 'number', 'tone' => 'orange'],
        ['key' => 'payables', 'label' => 'Overdue payables', 'value' => $dashboard['payableOverdueAmount'] ?? 0, 'format' => 'currency', 'tone' => 'emerald'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, ?Authenticatable $user = null): array
  {
    if ($chartKey !== 'pipeline_chart') {
      return ['type' => 'bar', 'categories' => [], 'series' => []];
    }

    $workspace = $this->workspaceService->buildWorkspace([
      'startDate' => $filters['start_date'],
      'endDate' => $filters['end_date'],
      'companyId' => $filters['company_id'],
      'sectorId' => $filters['sector_id'],
    ], $user);

    $dashboard = $workspace['dashboard'] ?? [];

    return [
      'type' => 'bar',
      'categories' => ['Requests', 'PR pending', 'RFQs', 'QC', 'Work orders'],
      'series' => [
        [
          'name' => 'Pipeline',
          'data' => [
            (int) ($dashboard['pendingProductRequests'] ?? 0),
            (int) ($dashboard['pendingRequisitionApprovals'] ?? 0),
            (int) ($dashboard['activeRfqs'] ?? 0),
            (int) ($dashboard['pendingQc'] ?? 0),
            (int) ($dashboard['activeWorkOrders'] ?? 0),
          ],
        ],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, ?Authenticatable $user = null): array
  {
    $workspace = $this->workspaceService->buildWorkspace([
      'startDate' => $filters['start_date'],
      'endDate' => $filters['end_date'],
      'companyId' => $filters['company_id'],
      'sectorId' => $filters['sector_id'],
    ], $user);

    return [
      'rows' => $workspace['rows'] ?? [],
      'meta' => ['total' => count($workspace['rows'] ?? [])],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function quickLinks(array $filters): array
  {
    return [
      'links' => [
        ['label' => 'Product Requests', 'path' => '/product-requests'],
        ['label' => 'Requisitions', 'path' => '/purchase-requisitions'],
        ['label' => 'RFQs', 'path' => '/rfqs'],
        ['label' => 'Purchase Orders', 'path' => '/purchase-orders'],
        ['label' => 'Stock', 'path' => '/stocks'],
        ['label' => 'Approvals', 'path' => '/scm-approvals'],
      ],
    ];
  }

  public function alerts(array $filters, ?Authenticatable $user = null): array
  {
    $workspace = $this->workspaceService->buildWorkspace([
      'startDate' => $filters['start_date'],
      'endDate' => $filters['end_date'],
      'companyId' => $filters['company_id'],
      'sectorId' => $filters['sector_id'],
    ], $user);

    $items = [];
    $overdue = (float) ($workspace['dashboard']['payableOverdueAmount'] ?? 0);

    if ($overdue > 0) {
      $items[] = [
        'severity' => 'warning',
        'title' => 'Payables overdue',
        'message' => '৳'.number_format($overdue, 2).' in overdue supplier invoices.',
      ];
    }

    return ['items' => $items];
  }
}
