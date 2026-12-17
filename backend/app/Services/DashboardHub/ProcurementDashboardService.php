<?php

namespace App\Services\DashboardHub;

use App\Models\ProductRequest;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\Rfq;
use App\Models\VendorQuotation;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;

class ProcurementDashboardService
{
  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, $user = null): array
  {
    return [
      'cards' => [
        ['key' => 'product_requests', 'label' => 'Product requests', 'value' => $this->scoped(ProductRequest::query(), $filters)->count(), 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'requisitions', 'label' => 'Requisitions', 'value' => $this->scoped(PurchaseRequisition::query(), $filters)->count(), 'format' => 'number', 'tone' => 'emerald'],
        ['key' => 'rfqs', 'label' => 'RFQs', 'value' => $this->scoped(Rfq::query(), $filters)->count(), 'format' => 'number', 'tone' => 'amber'],
        ['key' => 'quotations', 'label' => 'Quotations', 'value' => $this->scoped(VendorQuotation::query(), $filters)->count(), 'format' => 'number', 'tone' => 'indigo'],
        ['key' => 'purchase_orders', 'label' => 'Purchase orders', 'value' => $this->scoped(PurchaseOrder::query(), $filters)->count(), 'format' => 'number', 'tone' => 'rose'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, $user = null): array
  {
    return [
      'type' => 'bar',
      'categories' => ['Requests', 'Requisitions', 'RFQs', 'Quotations', 'POs'],
      'series' => [
        [
          'name' => 'Documents',
          'data' => [
            $this->scoped(ProductRequest::query(), $filters)->count(),
            $this->scoped(PurchaseRequisition::query(), $filters)->count(),
            $this->scoped(Rfq::query(), $filters)->count(),
            $this->scoped(VendorQuotation::query(), $filters)->count(),
            $this->scoped(PurchaseOrder::query(), $filters)->count(),
          ],
        ],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, $user = null): array
  {
    $rows = $this->scoped(PurchaseRequisition::query(), $filters)
      ->select(['id', 'prNo', 'status', 'created_at'])
      ->whereNotIn('status', ['approved', 'rejected', 'cancelled'])
      ->latest()
      ->limit(15)
      ->get()
      ->map(fn ($row) => [
        'id' => $row->id,
        'documentNo' => $row->prNo,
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
}
