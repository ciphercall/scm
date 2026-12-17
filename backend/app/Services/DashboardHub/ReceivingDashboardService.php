<?php

namespace App\Services\DashboardHub;

use App\Models\GoodsReceiveNote;
use App\Models\QcInspection;
use App\Models\SupplierInvoice;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class ReceivingDashboardService
{
  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, $user = null): array
  {
    $pendingQc = $this->scoped(QcInspection::query(), $filters)
      ->whereNotIn(DB::raw('LOWER(status)'), ['approved', 'rejected', 'cancelled'])
      ->count();

    return [
      'cards' => [
        ['key' => 'qc_pending', 'label' => 'QC pending', 'value' => $pendingQc, 'format' => 'number', 'tone' => 'amber'],
        ['key' => 'grn', 'label' => 'GRNs (range)', 'value' => $this->scoped(GoodsReceiveNote::query(), $filters)->count(), 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'invoices', 'label' => 'Supplier invoices', 'value' => $this->scoped(SupplierInvoice::query(), $filters)->count(), 'format' => 'number', 'tone' => 'indigo'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, $user = null): array
  {
    if ($chartKey === 'outcomes_chart' || $chartKey === 'inspection_chart') {
      return $this->inspectionOutcomesChart($filters);
    }

    return ['type' => 'donut', 'labels' => [], 'series' => []];
  }

  private function inspectionOutcomesChart(array $filters): array
  {
    $approved = $this->scoped(QcInspection::query(), $filters)->whereRaw('LOWER(status) = ?', ['approved'])->count();
    $pending = $this->scoped(QcInspection::query(), $filters)->whereNotIn(DB::raw('LOWER(status)'), ['approved', 'rejected', 'cancelled'])->count();
    $rejected = $this->scoped(QcInspection::query(), $filters)->whereRaw('LOWER(status) = ?', ['rejected'])->count();

    return [
      'type' => 'donut',
      'labels' => ['Approved', 'Pending', 'Rejected'],
      'series' => [$approved, $pending, $rejected],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, $user = null): array
  {
    if ($tableKey === 'backlog_table') {
      return $this->pendingQcTable($filters);
    }

    return $this->pendingQcTable($filters);
  }

  private function pendingQcTable(array $filters): array
  {
    $rows = $this->scoped(QcInspection::query(), $filters)
      ->select(['id', 'inspectionNo', 'status', 'created_at'])
      ->whereNotIn(DB::raw('LOWER(status)'), ['approved', 'rejected', 'cancelled'])
      ->latest()
      ->limit(15)
      ->get()
      ->map(fn ($row) => [
        'id' => $row->id,
        'documentNo' => $row->inspectionNo ?? "QC-{$row->id}",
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
