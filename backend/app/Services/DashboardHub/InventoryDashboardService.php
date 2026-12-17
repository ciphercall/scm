<?php

namespace App\Services\DashboardHub;

use App\Models\StockLedger;
use App\Models\StockReservation;
use App\Models\StockValuation;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class InventoryDashboardService
{
  public function buildPayload(
    ?int $companyId,
    int $expiringDays = 30,
    ?int $sectorId = null,
    ?string $search = null,
    int $summaryLimit = 100
  ): array {
    $summaryQuery = DB::table('view_scm_stock_sector_summary')
      ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
      ->when($sectorId !== null, fn ($query) => $query->where('sectorId', $sectorId))
      ->when($search !== null, function ($query) use ($search) {
        $query->where(function ($searchQuery) use ($search) {
          $searchQuery->where('productName', 'ilike', "%{$search}%")
            ->orWhere('sku', 'ilike', "%{$search}%")
            ->orWhere('sectorName', 'ilike', "%{$search}%");
        });
      });

    $summaryTotal = (clone $summaryQuery)->count();

    // view_scm_stock_sector_summary.totalAvailable is pool-aware: it sums
    // only the issuable (available-pool) quantity, so in_custody stock never
    // counts as available. totalQty/totalValue stay physical on-hand.
    $summary = $summaryQuery
      ->orderByDesc('totalValue')
      ->orderBy('productName')
      ->limit($summaryLimit)
      ->get()
      ->map(fn ($row) => $this->serializeSummaryRow($row))
      ->values()
      ->all();

    $sectors = DB::table('view_scm_stock_sector_summary')
      ->select(['sectorId', 'sectorName'])
      ->distinct()
      ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
      ->orderBy('sectorName')
      ->get()
      ->map(fn ($row) => [
        'id' => (int) $row->sectorId,
        'name' => (string) $row->sectorName,
      ])
      ->values()
      ->all();

    $pressure = $this->aggregatePressure(
      DB::table('view_scm_stock_pressure_points')
        ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId))
        ->get()
    );

    // The expiring list only shows issuable (available-pool) stock —
    // in-custody and quarantined stock is not issuable inventory.
    $expiring = DB::table('view_scm_expiring_stock as v')
      ->where('v.stockPool', 'available')
      ->when($companyId !== null, fn ($query) => $query->where('v.companyId', $companyId))
      ->when($sectorId !== null, fn ($query) => $query->where('v.sectorId', $sectorId))
      ->when($search !== null, function ($query) use ($search) {
        $query->where(function ($searchQuery) use ($search) {
          $searchQuery->where('v.productName', 'ilike', "%{$search}%")
            ->orWhere('v.sku', 'ilike', "%{$search}%")
            ->orWhere('v.sectorName', 'ilike', "%{$search}%");
        });
      })
      ->whereBetween('v.daysToExpiry', [0, $expiringDays])
      ->orderBy('v.daysToExpiry')
      ->orderBy('v.expiryDate')
      ->orderBy('v.stockId')
      ->limit(10)
      ->get()
      ->map(fn ($row) => $this->serializeExpiringRow($row))
      ->values()
      ->all();

    return [
      'summary' => $summary,
      'summaryMeta' => [
        'limit' => $summaryLimit,
        'total' => $summaryTotal,
        'returned' => count($summary),
      ],
      'sectors' => $sectors,
      'pressure' => $pressure,
      'expiring' => $expiring,
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, $user = null): array
  {
    $payload = $this->buildPayload($filters['company_id'], 30, $filters['sector_id'], null, 250);
    $totalValue = round(collect($payload['summary'])->sum('totalValue'), 2);
    $pressure = $payload['pressure'];

    return [
      'cards' => [
        ['key' => 'stock_value', 'label' => 'Stock value', 'value' => $totalValue, 'format' => 'currency', 'tone' => 'emerald'],
        ['key' => 'skus', 'label' => 'SKU lines', 'value' => $payload['summaryMeta']['total'] ?? 0, 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'low_stock', 'label' => 'Low stock alerts', 'value' => $pressure['lowStockCount'] ?? 0, 'format' => 'number', 'tone' => 'amber'],
        ['key' => 'expiring', 'label' => 'Expiring lots', 'value' => $pressure['expiringCount'] ?? 0, 'format' => 'number', 'tone' => 'rose'],
        ['key' => 'reservations', 'label' => 'Active reservations', 'value' => $pressure['activeReservationCount'] ?? 0, 'format' => 'number', 'tone' => 'indigo'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, $user = null): array
  {
    if ($chartKey === 'value_chart' || $chartKey === 'stock_value_chart') {
      $rows = DB::table('view_scm_stock_sector_summary')
        ->select(['sectorName', DB::raw('SUM("totalValue") as total_value')])
        ->when($filters['company_id'] !== null, fn ($q) => $q->where('companyId', $filters['company_id']))
        ->when($filters['sector_id'] !== null, fn ($q) => $q->where('sectorId', $filters['sector_id']))
        ->groupBy('sectorName')
        ->orderByDesc('total_value')
        ->limit(12)
        ->get();

      return [
        'type' => 'bar',
        'categories' => $rows->pluck('sectorName')->all(),
        'series' => [
          ['name' => 'Stock value', 'data' => $rows->pluck('total_value')->map(fn ($v) => round((float) $v, 2))->all()],
        ],
      ];
    }

    return ['type' => 'bar', 'categories' => [], 'series' => []];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, $user = null): array
  {
    $payload = $this->buildPayload($filters['company_id'], 30, $filters['sector_id'], null, 100);

    if ($tableKey === 'expiring_table') {
      return ['rows' => $payload['expiring'], 'meta' => ['total' => count($payload['expiring'])]];
    }

    return [
      'rows' => $payload['summary'],
      'meta' => $payload['summaryMeta'],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function alerts(array $filters, $user = null): array
  {
    $pressure = $this->buildPayload($filters['company_id'], 30, $filters['sector_id'])['pressure'];
    $items = [];

    if (($pressure['lowStockCount'] ?? 0) > 0) {
      $items[] = [
        'severity' => 'warning',
        'title' => 'Low stock',
        'message' => sprintf('%d items below threshold%s', $pressure['lowStockCount'], $pressure['lowStockProductName'] ? " (e.g. {$pressure['lowStockProductName']})" : ''),
      ];
    }

    if (($pressure['expiringCount'] ?? 0) > 0) {
      $items[] = [
        'severity' => 'danger',
        'title' => 'Expiring stock',
        'message' => sprintf('%d lots expiring soon%s', $pressure['expiringCount'], $pressure['expiringProductName'] ? " (e.g. {$pressure['expiringProductName']})" : ''),
      ];
    }

    return ['items' => $items];
  }

  private function aggregatePressure($rows): array
  {
    $pressure = [
      'activeAlertCount' => 0,
      'lowStockCount' => 0,
      'lowStockProductName' => '',
      'expiringCount' => 0,
      'expiringProductName' => '',
      'activeReservationCount' => 0,
      'reservedQty' => 0.0,
      'remainingQty' => 0.0,
      'reservationDocumentNo' => '',
    ];

    foreach ($rows as $row) {
      $pressure['activeAlertCount'] += (int) ($row->activeAlertCount ?? 0);
      $pressure['lowStockCount'] += (int) ($row->lowStockCount ?? 0);
      $pressure['expiringCount'] += (int) ($row->expiringCount ?? 0);
      $pressure['activeReservationCount'] += (int) ($row->activeReservationCount ?? 0);
      $pressure['reservedQty'] += (float) ($row->reservedQty ?? 0);
      $pressure['remainingQty'] += (float) ($row->remainingQty ?? 0);

      if ($pressure['lowStockProductName'] === '' && !empty($row->lowStockProductName)) {
        $pressure['lowStockProductName'] = (string) $row->lowStockProductName;
      }

      if ($pressure['expiringProductName'] === '' && !empty($row->expiringProductName)) {
        $pressure['expiringProductName'] = (string) $row->expiringProductName;
      }
    }

    return $pressure;
  }

  private function serializeSummaryRow(object $row): array
  {
    return [
      'productId' => (int) $row->productId,
      'productName' => (string) $row->productName,
      'sku' => (string) $row->sku,
      'sectorId' => (int) $row->sectorId,
      'sectorName' => (string) $row->sectorName,
      'totalQty' => (float) $row->totalQty,
      'totalReserved' => (float) $row->totalReserved,
      'totalAvailable' => (float) $row->totalAvailable,
      'inCustodyQty' => (float) ($row->inCustodyQty ?? 0),
      'totalValue' => (float) $row->totalValue,
    ];
  }

  private function serializeExpiringRow(object $row): array
  {
    return [
      'stockId' => (int) $row->stockId,
      'productName' => (string) $row->productName,
      'sectorName' => (string) $row->sectorName,
      'qty' => (float) $row->quantity,
      'daysToExpiry' => (int) $row->daysToExpiry,
      'totalValue' => (float) $row->totalValue,
    ];
  }

  private function formatDate(mixed $value): ?string
  {
    if (!$value) {
      return null;
    }

    return Carbon::parse($value)->format('Y-m-d');
  }
}
