<?php

namespace App\Services\DashboardHub;

use App\Models\Bom;
use App\Models\ProductionOutput;
use App\Models\WorkOrder;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class ProductionDashboardService
{
  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, $user = null): array
  {
    $activeWorkOrders = $this->scoped(WorkOrder::query(), $filters)
      ->whereNotIn(DB::raw('LOWER(status)'), ['completed', 'cancelled', 'closed'])
      ->count();

    return [
      'cards' => [
        ['key' => 'work_orders', 'label' => 'Work orders (range)', 'value' => $this->scoped(WorkOrder::query(), $filters)->count(), 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'active_work_orders', 'label' => 'Active work orders', 'value' => $activeWorkOrders, 'format' => 'number', 'tone' => 'amber'],
        ['key' => 'boms', 'label' => 'Active BOMs', 'value' => $this->scoped(Bom::query(), $filters)->where('status', 1)->count(), 'format' => 'number', 'tone' => 'indigo'],
        ['key' => 'output', 'label' => 'Production outputs', 'value' => $this->scoped(ProductionOutput::query(), $filters)->count(), 'format' => 'number', 'tone' => 'emerald'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, $user = null): array
  {
    $rows = $this->scoped(ProductionOutput::query(), $filters)
      ->select([DB::raw('DATE(created_at) as day'), DB::raw('SUM(COALESCE(quantity, 0)) as total_qty')])
      ->groupBy(DB::raw('DATE(created_at)'))
      ->orderBy('day')
      ->get();

    return [
      'type' => 'line',
      'categories' => $rows->pluck('day')->all(),
      'series' => [
        ['name' => 'Output qty', 'data' => $rows->pluck('total_qty')->map(fn ($v) => round((float) $v, 2))->all()],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, $user = null): array
  {
    $rows = $this->scoped(WorkOrder::query(), $filters)
      ->select(['id', 'workOrderNo', 'status', 'created_at'])
      ->whereNotIn(DB::raw('LOWER(status)'), ['completed', 'cancelled', 'closed'])
      ->latest()
      ->limit(15)
      ->get()
      ->map(fn ($row) => [
        'id' => $row->id,
        'documentNo' => $row->workOrderNo ?? "WO-{$row->id}",
        'status' => $row->status,
        'createdAt' => $row->created_at?->format('Y-m-d'),
      ])
      ->all();

    return ['rows' => $rows, 'meta' => ['total' => count($rows)]];
  }

  public function alerts(array $filters, $user = null): array
  {
    return ['items' => []];
  }

  private function scoped(Builder $query, array $filters): Builder
  {
    $start = Carbon::parse($filters['start_date'])->startOfDay();
    $end = Carbon::parse($filters['end_date'])->endOfDay();

    if ($filters['company_id']) {
      $query->where('companyId', $filters['company_id']);
    }

    if ($filters['sector_id']) {
      $query->where('sectorId', $filters['sector_id']);
    }

    return $query->whereBetween('created_at', [$start, $end]);
  }
}
