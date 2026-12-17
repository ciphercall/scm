<?php

namespace App\Services\DashboardHub;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class AccountsDashboardService
{
  /**
   * @return array<string,mixed>
   */
  public function buildSummary(?string $startDate = null, ?string $endDate = null): array
  {
    $start = $startDate ? Carbon::parse($startDate)->startOfDay() : Carbon::today()->startOfMonth();
    $end = $endDate ? Carbon::parse($endDate)->endOfDay() : Carbon::today()->endOfDay();
    $tomorrow = Carbon::parse($endDate ?? Carbon::today())->addDay()->startOfDay()->toDateString();
    $rangeStart = $start->toDateString();
    $rangeEnd = $end->toDateString();
    $today = Carbon::today()->toDateString();

    $base = DB::table('view_payment_receive_infos')->where('status', 1);

    $rangeTotal = (clone $base)->whereBetween('recDate', [$rangeStart, $tomorrow])->sum('amount');
    $rangeCount = (clone $base)->whereBetween('recDate', [$rangeStart, $tomorrow])->count();
    $todaySum = (clone $base)->whereBetween('recDate', [$today, Carbon::today()->addDay()->toDateString()])->sum('amount');
    $allTime = (clone $base)->sum('amount');

    $byCategory = (clone $base)
      ->select('paymentforname as category', DB::raw('SUM(amount) as total'), DB::raw('COUNT(*) as count'))
      ->whereBetween('recDate', [$rangeStart, $tomorrow])
      ->groupBy('paymentforname')
      ->orderByDesc('total')
      ->get();

    $byBank = (clone $base)
      ->select('bankname', DB::raw('SUM(amount) as total'), DB::raw('COUNT(*) as count'))
      ->whereBetween('recDate', [$rangeStart, $tomorrow])
      ->groupBy('bankname')
      ->orderByDesc('total')
      ->limit(10)
      ->get();

    $dailyTrend = (clone $base)
      ->select(DB::raw('DATE("recDate") as day'), DB::raw('SUM(amount) as total'))
      ->whereBetween('recDate', [$rangeStart, $tomorrow])
      ->groupBy(DB::raw('DATE("recDate")'))
      ->orderBy('day')
      ->get();

    return [
      'totals' => [
        'rangeTotal' => round((float) $rangeTotal, 2),
        'rangeCount' => (int) $rangeCount,
        'today' => round((float) $todaySum, 2),
        'allTime' => round((float) $allTime, 2),
        'startDate' => $rangeStart,
        'endDate' => $rangeEnd,
      ],
      'byCategory' => $byCategory,
      'byBank' => $byBank,
      'dailyTrend' => $dailyTrend,
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function summaryCards(array $filters, $user = null): array
  {
    $summary = $this->buildSummary($filters['start_date'], $filters['end_date']);
    $totals = $summary['totals'];

    return [
      'cards' => [
        ['key' => 'range_collection', 'label' => 'Collections (range)', 'value' => $totals['rangeTotal'], 'format' => 'currency', 'tone' => 'emerald'],
        ['key' => 'range_count', 'label' => 'Receipts (range)', 'value' => $totals['rangeCount'], 'format' => 'number', 'tone' => 'cyan'],
        ['key' => 'today', 'label' => "Today's collection", 'value' => $totals['today'], 'format' => 'currency', 'tone' => 'indigo'],
        ['key' => 'all_time', 'label' => 'All-time received', 'value' => $totals['allTime'], 'format' => 'currency', 'tone' => 'amber'],
      ],
    ];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function chart(string $chartKey, array $filters, $user = null): array
  {
    $summary = $this->buildSummary($filters['start_date'], $filters['end_date']);

    if ($chartKey === 'bank_flow_chart' || $chartKey === 'monthly_trend_chart') {
      return [
        'type' => 'area',
        'categories' => collect($summary['dailyTrend'])->pluck('day')->all(),
        'series' => [
          ['name' => 'Collections', 'data' => collect($summary['dailyTrend'])->pluck('total')->map(fn ($v) => round((float) $v, 2))->all()],
        ],
      ];
    }

    return ['type' => 'area', 'categories' => [], 'series' => []];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function table(string $tableKey, array $filters, $user = null): array
  {
    $summary = $this->buildSummary($filters['start_date'], $filters['end_date']);

    if ($tableKey === 'dealer_balance_table' || $tableKey === 'category_table') {
      return ['rows' => $summary['byCategory'], 'meta' => ['total' => $summary['byCategory']->count()]];
    }

    return ['rows' => $summary['byBank'], 'meta' => ['total' => $summary['byBank']->count()]];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function alerts(array $filters, $user = null): array
  {
    return ['items' => []];
  }

  /**
   * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
   */
  public function bankSummary(array $filters): array
  {
    $summary = $this->buildSummary($filters['start_date'], $filters['end_date']);

    return [
      'banks' => $summary['byBank'],
      'trend' => $summary['dailyTrend'],
    ];
  }
}
