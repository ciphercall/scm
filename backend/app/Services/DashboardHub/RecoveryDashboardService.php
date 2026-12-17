<?php

namespace App\Services\DashboardHub;

use App\Models\QuarantineEntry;
use App\Models\RepairOrder;
use App\Models\VendorReturn;
use App\Models\Wastage;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

class RecoveryDashboardService
{
  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, $user = null): array
  {
    return [
      'cards' => [
        ['key' => 'quarantine', 'label' => 'Quarantine records', 'value' => $this->scoped(QuarantineEntry::query(), $filters)->count(), 'format' => 'number', 'tone' => 'amber'],
        ['key' => 'repair_orders', 'label' => 'Repair orders', 'value' => $this->scopedRepairOrder(RepairOrder::query(), $filters)->count(), 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'wastage', 'label' => 'Wastage events', 'value' => $this->scoped(Wastage::query(), $filters)->count(), 'format' => 'number', 'tone' => 'rose'],
        ['key' => 'vendor_returns', 'label' => 'Vendor returns', 'value' => $this->scoped(VendorReturn::query(), $filters)->count(), 'format' => 'number', 'tone' => 'indigo'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, $user = null): array
  {
    $openRepair = $this->scopedRepairOrder(RepairOrder::query(), $filters)
      ->whereNotIn('status', ['completed', 'cancelled'])
      ->count();
    $openQuarantine = $this->scoped(QuarantineEntry::query(), $filters)
      ->whereNotIn('status', ['closed', 'cancelled'])
      ->count();
    $wastage = $this->scoped(Wastage::query(), $filters)->count();

    return [
      'type' => 'donut',
      'labels' => ['Open repairs', 'Quarantine', 'Wastage'],
      'series' => [$openRepair, $openQuarantine, $wastage],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, $user = null): array
  {
    return $this->repairOrdersTable($filters);
  }

  private function repairOrdersTable(array $filters): array
  {
    $rows = $this->scopedRepairOrder(RepairOrder::query(), $filters)
      ->select(['id', 'repairNo', 'status', 'created_at'])
      ->latest()
      ->limit(15)
      ->get()
      ->map(fn ($row) => [
        'id' => $row->id,
        'documentNo' => $row->repairNo ?? "RO-{$row->id}",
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

  /**
   * @param  Builder<\Illuminate\Database\Eloquent\Model>  $query
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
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

  /**
   * @param  Builder<\App\Models\RepairOrder>  $query
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  private function scopedRepairOrder(Builder $query, array $filters): Builder
  {
    $start = Carbon::parse($filters['start_date'])->startOfDay();
    $end = Carbon::parse($filters['end_date'])->endOfDay();

    if ($filters['company_id']) {
      $query->where('companyId', $filters['company_id']);
    }

    if ($filters['sector_id']) {
      $sectorId = $filters['sector_id'];
      $query->where(function (Builder $scoped) use ($sectorId) {
        $scoped->where('returnSectorId', $sectorId)
          ->orWhereHas('quarantineEntry', fn (Builder $entry) => $entry->where('sectorId', $sectorId));
      });
    }

    return $query->whereBetween('created_at', [$start, $end]);
  }
}
