<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DashboardHub\AccountsDashboardService;
use App\Services\DashboardHub\Concerns\ResolvesDashboardHubFilters;
use App\Services\DashboardHub\DashboardHubMetaService;
use App\Services\DashboardHub\InventoryDashboardService;
use App\Services\DashboardHub\OverviewDashboardService;
use App\Services\DashboardHub\ProcurementDashboardService;
use App\Services\DashboardHub\ProductionDashboardService;
use App\Services\DashboardHub\ReceivingDashboardService;
use App\Services\DashboardHub\RecoveryDashboardService;
use App\Services\DashboardHub\ReportsDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use InvalidArgumentException;

class DashboardHubController extends Controller
{
  use ResolvesDashboardHubFilters;

  public function __construct(
    private DashboardHubMetaService $metaService,
    private OverviewDashboardService $overviewService,
    private ProcurementDashboardService $procurementService,
    private ReceivingDashboardService $receivingService,
    private InventoryDashboardService $inventoryService,
    private ProductionDashboardService $productionService,
    private RecoveryDashboardService $recoveryService,
    private AccountsDashboardService $accountsService,
    private ReportsDashboardService $reportsService,
  ) {
  }

  public function meta(Request $request): JsonResponse
  {
    return response()->json([
      'success' => true,
      'data' => $this->metaService->buildMeta($request->user()),
    ]);
  }

  public function summaryCards(Request $request, string $tab): JsonResponse
  {
    $filters = $this->resolveHubFilters($request);

    return $this->respondSection($tab, 'summary_cards', $filters, function () use ($tab, $filters, $request) {
      return $this->resolveTabService($tab)->summaryCards($filters, $request->user());
    });
  }

  public function chart(Request $request, string $tab, string $chartKey): JsonResponse
  {
    $filters = $this->resolveHubFilters($request);

    return $this->respondSection($tab, $chartKey, $filters, function () use ($tab, $chartKey, $filters, $request) {
      return $this->resolveTabService($tab)->chart($chartKey, $filters, $request->user());
    });
  }

  public function table(Request $request, string $tab, string $tableKey): JsonResponse
  {
    $filters = $this->resolveHubFilters($request);

    return $this->respondSection($tab, $tableKey, $filters, function () use ($tab, $tableKey, $filters, $request) {
      $service = $this->resolveTabService($tab);

      if ($tab === 'overview' && $tableKey === 'quick_links') {
        return $service->quickLinks($filters);
      }

      if ($tab === 'reports' && $tableKey === 'report_links') {
        return $service->reportLinks();
      }

      if ($tab === 'accounts' && $tableKey === 'bank_summary') {
        return $service->bankSummary($filters);
      }

      return $service->table($tableKey, $filters, $request->user());
    });
  }

  public function alerts(Request $request, string $tab): JsonResponse
  {
    $filters = $this->resolveHubFilters($request);

    return $this->respondSection($tab, 'alerts', $filters, function () use ($tab, $filters, $request) {
      return $this->resolveTabService($tab)->alerts($filters, $request->user());
    });
  }

  /**
   * @param  callable(): array<string,mixed>  $resolver
   */
  private function respondSection(string $tab, string $sectionKey, array $filters, callable $resolver): JsonResponse
  {
    if (!array_key_exists($tab, config('dashboard_hub.tabs', []))) {
      throw new InvalidArgumentException("Unknown dashboard tab [{$tab}].");
    }

    $ttl = (int) (config("dashboard_hub.tabs.{$tab}.sections.{$sectionKey}.cache_ttl")
      ?? config('dashboard_hub.cache_ttl_default', 60));

    $cacheKey = sprintf(
      'dashboard_hub:%s:%s:%s',
      $tab,
      $sectionKey,
      md5(json_encode($filters))
    );

    $payload = Cache::remember($cacheKey, $ttl, $resolver);

    return response()->json([
      'success' => true,
      'data' => $payload,
    ]);
  }

  private function resolveTabService(string $tab): object
  {
    return match ($tab) {
      'overview' => $this->overviewService,
      'procurement' => $this->procurementService,
      'receiving' => $this->receivingService,
      'inventory' => $this->inventoryService,
      'production' => $this->productionService,
      'recovery' => $this->recoveryService,
      'accounts' => $this->accountsService,
      'reports' => $this->reportsService,
      default => throw new InvalidArgumentException("Unknown dashboard tab [{$tab}]."),
    };
  }
}
