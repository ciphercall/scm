<?php

namespace App\Services\Dashboard;

use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Support\Facades\DB;

class QuarantineDashboardReportService
{
    public function getReport(array $request): array
    {
        $filters = $this->parseFilters($request);

        $buckets = [];

        $period = CarbonPeriod::create($filters['start'], $filters['end']);

        foreach ($period as $date) {
            $formattedDate = $date->format('Y-m-d');
            $buckets[$formattedDate] = $this->emptyDateRow($formattedDate);
        }

        /*
        |--------------------------------------------------------------------------
        | Populate Quarantine Disposition Metrics (date-wise)
        |--------------------------------------------------------------------------
        */
        foreach ($this->quarantineDispositionRows($filters) as $row) {
            $date = $row->report_date;

            if (isset($buckets[$date])) {
                $buckets[$date]['quarantineDisposition'] = [
                    'count'         => (int) $row->count,
                    'quarantineQty' => $this->num($row->quarantine_qty),
                    'releasedQty'   => $this->num($row->released_qty),
                    'rejectedQty'   => $this->num($row->rejected_qty),
                    'scrappedQty'   => $this->num($row->scrapped_qty),
                    'repairedQty'   => $this->num($row->repaired_qty),
                ];
            }
        }

        $dateWiseData = array_values($buckets);

        $summary = $this->summary($dateWiseData);

        $pending  = $this->pendingSummary($filters);
        $recovery = $this->recoverySummary($filters);
        $avgDwellDays = $this->avgDwellDays($filters);

        return [
            'filters' => $filters,

            'summary' => array_merge($summary, [
                'pendingCount'         => $pending['count'],
                'pendingQty'           => $pending['qty'],
                'disposalRecoveryValue'=> $recovery['disposalRecoveryValue'],
                'scrapReceivedAmount'  => $recovery['scrapReceivedAmount'],
                'totalRecoveryValue'   => $recovery['totalRecoveryValue'],
                'avgDwellDays'         => $avgDwellDays,
            ]),

            'cards' => $this->quarantineDispositionCards($summary, $pending, $recovery, $avgDwellDays),

            'chart' => $this->quarantineDispositionChart($dateWiseData),

            'table' => $dateWiseData,

            'breakdown' => [
                'productWise'   => $this->productWiseRows($filters),
                'sectorWise'    => $this->sectorWiseRows($filters),
                'categoryWise'  => $this->categoryWiseRows($filters),
                'sourceWise'    => $this->sourceWiseRows($filters),
                'conditionWise' => $this->conditionWiseRows($filters),
            ],

            'recentEntries' => $this->recentEntries($filters),

            // old structure compatible
            'data' => $dateWiseData,
        ];
    }

    // ============================================================
    // Filters
    // ============================================================

    private function parseFilters(array $r): array
    {
        $start = !empty($r['startDate'])
            ? Carbon::parse($r['startDate'])->format('Y-m-d')
            : Carbon::now()->startOfMonth()->format('Y-m-d');

        $end = !empty($r['endDate'])
            ? Carbon::parse($r['endDate'])->format('Y-m-d')
            : Carbon::now()->format('Y-m-d');

        return [
            'start' => $start,
            'end'   => $end,

            'pointIds'    => array_filter(array_map('intval', (array) ($r['pointIds'] ?? []))),
            'productIds'  => array_filter(array_map('intval', (array) ($r['productIds'] ?? []))),
            'categoryIds' => array_filter(array_map('intval', (array) ($r['categoryIds'] ?? []))),

            /*
            |----------------------------------------------------------------
            | NOTE: real rows in this view carry quarantineStatus = "decided"
            | once a disposition (release/reject/scrap/repair) has been made.
            | The previous default of ['approved','completed'] never matched
            | any row, which is why the dashboard always came back empty.
            | Still fully overridable via the quarantineStatus param.
            |----------------------------------------------------------------
            */
            'quarantineStatus' => !empty($r['quarantineStatus'])
                ? (array) $r['quarantineStatus']
                : ['decided'],
        ];
    }

    // ============================================================
    // Base item query
    // ============================================================

    /**
     * inventory_quarantine_disposition_view flattens a quarantine item across
     * every downstream table it can end up in (repair orders, wastage,
     * disposal, scrap sale, vendor return, warranty). Any one of those can
     * fan out to multiple rows per quarantineItemId, which would silently
     * inflate every SUM() if we aggregated the view directly. This collapses
     * back to exactly one row per quarantineItemId (the most recently
     * decided one) before anything else touches it.
     */
    private function baseItemQuery(array $f)
    {
        return DB::query()->fromSub(function ($query) use ($f) {
            $query->from('inventory_quarantine_disposition_view as q')
                ->selectRaw('DISTINCT ON (q."quarantineItemId")
                    q."quarantineItemId"    as item_id,
                    q."quarantineEntryId"   as entry_id,
                    q."quarantineEntryNo"   as entry_no,
                    q."quarantineDate"      as quarantine_date,
                    q."quarantineSource"    as quarantine_source,
                    q."sourceType"          as source_type,
                    q."quarantineReason"    as quarantine_reason,
                    q."quarantineCondition" as quarantine_condition,
                    q."quarantineDecision"  as quarantine_decision,
                    q."quarantineStatus"    as quarantine_status,
                    q."quarantineDecidedAt" as quarantine_decided_at,
                    q."sectorId"            as sector_id,
                    q."productId"           as product_id,
                    q."productName"         as product_name,
                    q."categoryId"          as category_id,
                    q."categoryName"        as category_name,
                    q."quarantineQty"       as quarantine_qty,
                    q."quarantineUnitCost"  as quarantine_unit_cost,
                    q."quarantineTotalCost" as quarantine_total_cost')
                ->whereBetween(DB::raw('q."quarantineDate"::date'), [$f['start'], $f['end']])
                ->when($f['pointIds'], fn ($qq) => $qq->whereIn('q.sectorId', $f['pointIds']))
                ->when($f['productIds'], fn ($qq) => $qq->whereIn('q.productId', $f['productIds']))
                ->when($f['categoryIds'], fn ($qq) => $qq->whereIn('q.categoryId', $f['categoryIds']))
                ->orderBy('q.quarantineItemId')
                ->orderByRaw('q."quarantineDecidedAt" DESC NULLS LAST');
        }, 'qi');
    }

    private function decidedItemsQuery(array $f)
    {
        return $this->baseItemQuery($f)->whereIn('qi.quarantine_status', $f['quarantineStatus']);
    }

    private function pendingItemsQuery(array $f)
    {
        return $this->baseItemQuery($f)->whereNull('qi.quarantine_decision');
    }

    private function decisionCase(string ...$decisions): string
    {
        $list = implode(',', array_map(fn ($d) => "'" . $d . "'", $decisions));

        return "CASE WHEN LOWER(COALESCE(qi.quarantine_decision, '')) IN ({$list}) THEN COALESCE(qi.quarantine_qty, 0) ELSE 0 END";
    }

    // ============================================================
    // Date-wise rows
    // ============================================================

    private function quarantineDispositionRows(array $f)
    {
        $released = $this->decisionCase('release');
        $rejected = $this->decisionCase('reject');
        $scrapped = $this->decisionCase('scrap', 'scrapped', 'wastage');
        $repaired = $this->decisionCase('repair');

        return $this->decidedItemsQuery($f)
            ->selectRaw('qi.quarantine_date::date as report_date')
            ->selectRaw('COUNT(DISTINCT qi.entry_id) as count')
            ->selectRaw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0) as quarantine_qty')
            ->selectRaw("COALESCE(SUM({$released}), 0) as released_qty")
            ->selectRaw("COALESCE(SUM({$rejected}), 0) as rejected_qty")
            ->selectRaw("COALESCE(SUM({$scrapped}), 0) as scrapped_qty")
            ->selectRaw("COALESCE(SUM({$repaired}), 0) as repaired_qty")
            ->groupBy(DB::raw('qi.quarantine_date::date'))
            ->get();
    }

    // ============================================================
    // Breakdown rows
    // ============================================================

    private function dimensionRows(array $f, string $idCol, string $nameCol, string $idKey, string $nameKey): array
    {
        $released = $this->decisionCase('release');
        $rejected = $this->decisionCase('reject');
        $scrapped = $this->decisionCase('scrap', 'scrapped', 'wastage');
        $repaired = $this->decisionCase('repair');

        return $this->decidedItemsQuery($f)
            ->selectRaw("{$idCol} as dim_id")
            ->selectRaw("MAX({$nameCol}) as dim_name")
            ->selectRaw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0) as quarantine_qty')
            ->selectRaw("COALESCE(SUM({$released}), 0) as released_qty")
            ->selectRaw("COALESCE(SUM({$rejected}), 0) as rejected_qty")
            ->selectRaw("COALESCE(SUM({$scrapped}), 0) as scrapped_qty")
            ->selectRaw("COALESCE(SUM({$repaired}), 0) as repaired_qty")
            ->groupBy(DB::raw($idCol))
            ->orderByDesc(DB::raw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0)'))
            ->get()
            ->map(fn ($row) => [
                $idKey        => $row->dim_id !== null ? (int) $row->dim_id : null,
                $nameKey      => $row->dim_name ?? 'Uncategorized',
                'quarantineQty' => $this->num($row->quarantine_qty),
                'releasedQty'   => $this->num($row->released_qty),
                'rejectedQty'   => $this->num($row->rejected_qty),
                'scrappedQty'   => $this->num($row->scrapped_qty),
                'repairedQty'   => $this->num($row->repaired_qty),
            ])
            ->values()
            ->toArray();
    }

    private function textDimensionRows(array $f, string $col): array
    {
        $released = $this->decisionCase('release');
        $rejected = $this->decisionCase('reject');
        $scrapped = $this->decisionCase('scrap', 'scrapped', 'wastage');
        $repaired = $this->decisionCase('repair');

        return $this->decidedItemsQuery($f)
            ->selectRaw("COALESCE({$col}, 'unspecified') as label")
            ->selectRaw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0) as quarantine_qty')
            ->selectRaw("COALESCE(SUM({$released}), 0) as released_qty")
            ->selectRaw("COALESCE(SUM({$rejected}), 0) as rejected_qty")
            ->selectRaw("COALESCE(SUM({$scrapped}), 0) as scrapped_qty")
            ->selectRaw("COALESCE(SUM({$repaired}), 0) as repaired_qty")
            ->groupBy(DB::raw("COALESCE({$col}, 'unspecified')"))
            ->orderByDesc(DB::raw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0)'))
            ->get()
            ->map(fn ($row) => [
                'label'         => $row->label,
                'quarantineQty' => $this->num($row->quarantine_qty),
                'releasedQty'   => $this->num($row->released_qty),
                'rejectedQty'   => $this->num($row->rejected_qty),
                'scrappedQty'   => $this->num($row->scrapped_qty),
                'repairedQty'   => $this->num($row->repaired_qty),
            ])
            ->values()
            ->toArray();
    }

    private function productWiseRows(array $f): array
    {
        return $this->dimensionRows($f, 'qi.product_id', 'qi.product_name', 'productId', 'productName');
    }

    private function categoryWiseRows(array $f): array
    {
        return $this->dimensionRows($f, 'qi.category_id', 'qi.category_name', 'categoryId', 'categoryName');
    }

    private function sourceWiseRows(array $f): array
    {
        return $this->textDimensionRows($f, 'qi.quarantine_source');
    }

    private function conditionWiseRows(array $f): array
    {
        return $this->textDimensionRows($f, 'qi.quarantine_condition');
    }

    /**
     * Sector name isn't on the view, so this aggregates by sector_id and
     * resolves names from the sectors table in a single follow-up query.
     */
    private function sectorWiseRows(array $f): array
    {
        $released = $this->decisionCase('release');
        $rejected = $this->decisionCase('reject');
        $scrapped = $this->decisionCase('scrap', 'scrapped', 'wastage');
        $repaired = $this->decisionCase('repair');

        $rows = $this->decidedItemsQuery($f)
            ->selectRaw('qi.sector_id as sector_id')
            ->selectRaw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0) as quarantine_qty')
            ->selectRaw("COALESCE(SUM({$released}), 0) as released_qty")
            ->selectRaw("COALESCE(SUM({$rejected}), 0) as rejected_qty")
            ->selectRaw("COALESCE(SUM({$scrapped}), 0) as scrapped_qty")
            ->selectRaw("COALESCE(SUM({$repaired}), 0) as repaired_qty")
            ->groupBy('qi.sector_id')
            ->orderByDesc(DB::raw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0)'))
            ->get();

        $sectorNames = DB::table('sectors')
            ->whereIn('id', $rows->pluck('sector_id')->filter()->values())
            ->pluck('name', 'id');

        return $rows->map(fn ($row) => [
            'sectorId'      => $row->sector_id !== null ? (int) $row->sector_id : null,
            'sectorName'    => $sectorNames[$row->sector_id] ?? 'Unassigned',
            'quarantineQty' => $this->num($row->quarantine_qty),
            'releasedQty'   => $this->num($row->released_qty),
            'rejectedQty'   => $this->num($row->rejected_qty),
            'scrappedQty'   => $this->num($row->scrapped_qty),
            'repairedQty'   => $this->num($row->repaired_qty),
        ])->values()->toArray();
    }

    // ============================================================
    // Pending (awaiting decision)
    // ============================================================

    private function pendingSummary(array $f): array
    {
        $row = $this->pendingItemsQuery($f)
            ->selectRaw('COUNT(DISTINCT qi.entry_id) as count')
            ->selectRaw('COALESCE(SUM(COALESCE(qi.quarantine_qty, 0)), 0) as qty')
            ->first();

        return [
            'count' => (int) ($row->count ?? 0),
            'qty'   => $this->num($row->qty ?? 0),
        ];
    }

    // ============================================================
    // Financial recovery (disposal + scrap sale)
    // ============================================================

    private function recoverySummary(array $f): array
    {
        $disposal = DB::query()->fromSub(function ($query) use ($f) {
            $query->from('inventory_quarantine_disposition_view as q')
                ->selectRaw('DISTINCT ON (q."disposalItemId")
                    q."disposalItemId" as disposal_item_id,
                    q."disposalRecoveryValue" as recovery_value')
                ->whereNotNull('q.disposalItemId')
                ->whereBetween(DB::raw('q."quarantineDate"::date'), [$f['start'], $f['end']])
                ->when($f['pointIds'], fn ($qq) => $qq->whereIn('q.sectorId', $f['pointIds']))
                ->when($f['productIds'], fn ($qq) => $qq->whereIn('q.productId', $f['productIds']))
                ->when($f['categoryIds'], fn ($qq) => $qq->whereIn('q.categoryId', $f['categoryIds']))
                ->orderBy('q.disposalItemId');
        }, 'd')->sum('recovery_value');

        $scrap = DB::query()->fromSub(function ($query) use ($f) {
            $query->from('inventory_quarantine_disposition_view as q')
                ->selectRaw('DISTINCT ON (q."scrapSaleId")
                    q."scrapSaleId" as scrap_sale_id,
                    q."scrapReceivedAmount" as received_amount')
                ->whereNotNull('q.scrapSaleId')
                ->whereBetween(DB::raw('q."quarantineDate"::date'), [$f['start'], $f['end']])
                ->when($f['pointIds'], fn ($qq) => $qq->whereIn('q.sectorId', $f['pointIds']))
                ->when($f['productIds'], fn ($qq) => $qq->whereIn('q.productId', $f['productIds']))
                ->when($f['categoryIds'], fn ($qq) => $qq->whereIn('q.categoryId', $f['categoryIds']))
                ->orderBy('q.scrapSaleId');
        }, 's')->sum('received_amount');

        return [
            'disposalRecoveryValue' => $this->num($disposal),
            'scrapReceivedAmount'   => $this->num($scrap),
            'totalRecoveryValue'    => $this->num($disposal + $scrap),
        ];
    }

    // ============================================================
    // Dwell time (quarantine date → decision date)
    // ============================================================

    private function avgDwellDays(array $f): float
    {
        $row = $this->decidedItemsQuery($f)
            ->whereNotNull('qi.quarantine_decided_at')
            ->selectRaw('AVG(EXTRACT(EPOCH FROM (qi.quarantine_decided_at - qi.quarantine_date::timestamp)) / 86400.0) as avg_days')
            ->first();

        return $this->num($row->avg_days ?? 0);
    }

    // ============================================================
    // Recent entries (detail feed)
    // ============================================================

    private function recentEntries(array $f, int $limit = 20): array
    {
        return $this->decidedItemsQuery($f)
            ->selectRaw('qi.entry_id, qi.entry_no, qi.quarantine_date, qi.product_name, qi.category_name,
                qi.quarantine_source, qi.source_type, qi.quarantine_reason, qi.quarantine_condition,
                qi.quarantine_decision, qi.quarantine_status, qi.quarantine_qty, qi.quarantine_total_cost,
                qi.quarantine_decided_at')
            ->orderByDesc('qi.quarantine_date')
            ->orderByDesc('qi.entry_id')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'entryId'      => (int) $row->entry_id,
                'entryNo'      => $row->entry_no,
                'quarantineDate' => $row->quarantine_date,
                'productName'  => $row->product_name,
                'categoryName' => $row->category_name,
                'source'       => $row->quarantine_source,
                'sourceType'   => $row->source_type,
                'reason'       => $row->quarantine_reason,
                'condition'    => $row->quarantine_condition,
                'decision'     => $row->quarantine_decision,
                'status'       => $row->quarantine_status,
                'qty'          => $this->num($row->quarantine_qty),
                'totalCost'    => $this->num($row->quarantine_total_cost),
                'decidedAt'    => $row->quarantine_decided_at,
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Empty row / summary / cards / chart
    // ============================================================

    private function emptyDateRow(string $date): array
    {
        return [
            'date' => $date,

            'quarantineDisposition' => [
                'count'         => 0,
                'quarantineQty' => 0,
                'releasedQty'   => 0,
                'rejectedQty'   => 0,
                'scrappedQty'   => 0,
                'repairedQty'   => 0,
            ],
        ];
    }

    private function summary(array $data): array
    {
        $s = [
            'totalRecords'  => 0,
            'quarantineQty' => 0,
            'releasedQty'   => 0,
            'rejectedQty'   => 0,
            'scrappedQty'   => 0,
            'repairedQty'   => 0,
        ];

        foreach ($data as $row) {
            $qd = $row['quarantineDisposition'];

            $s['totalRecords']  += $qd['count'] ?? 0;
            $s['quarantineQty'] += $qd['quarantineQty'] ?? 0;
            $s['releasedQty']   += $qd['releasedQty'] ?? 0;
            $s['rejectedQty']   += $qd['rejectedQty'] ?? 0;
            $s['scrappedQty']   += $qd['scrappedQty'] ?? 0;
            $s['repairedQty']   += $qd['repairedQty'] ?? 0;
        }

        return array_map(fn ($v) => $this->num($v), $s);
    }

    private function quarantineDispositionCards(array $summary, array $pending, array $recovery, float $avgDwellDays): array
    {
        return [
            ['key' => 'quarantineQty', 'label' => 'Total Quarantine Qty', 'value' => $this->num($summary['quarantineQty'] ?? 0)],
            ['key' => 'releasedQty', 'label' => 'Released Qty', 'value' => $this->num($summary['releasedQty'] ?? 0)],
            ['key' => 'rejectedQty', 'label' => 'Rejected Qty', 'value' => $this->num($summary['rejectedQty'] ?? 0)],
            ['key' => 'scrappedQty', 'label' => 'Scrapped Qty', 'value' => $this->num($summary['scrappedQty'] ?? 0)],
            ['key' => 'repairedQty', 'label' => 'Repaired Qty', 'value' => $this->num($summary['repairedQty'] ?? 0)],
            ['key' => 'pendingQty', 'label' => 'Pending Decision Qty', 'value' => $this->num($pending['qty'] ?? 0)],
            ['key' => 'totalRecoveryValue', 'label' => 'Recovery Value', 'value' => $this->num($recovery['totalRecoveryValue'] ?? 0)],
            ['key' => 'avgDwellDays', 'label' => 'Avg Days in Quarantine', 'value' => $avgDwellDays],
        ];
    }

    private function quarantineDispositionChart(array $dateWiseData): array
    {
        return collect($dateWiseData)
            ->map(fn ($row) => [
                'label'         => $row['date'],
                'quarantineQty' => $this->num($row['quarantineDisposition']['quarantineQty'] ?? 0),
                'releasedQty'   => $this->num($row['quarantineDisposition']['releasedQty'] ?? 0),
                'rejectedQty'   => $this->num($row['quarantineDisposition']['rejectedQty'] ?? 0),
                'scrappedQty'   => $this->num($row['quarantineDisposition']['scrappedQty'] ?? 0),
                'repairedQty'   => $this->num($row['quarantineDisposition']['repairedQty'] ?? 0),
            ])
            ->values()
            ->toArray();
    }

    // ============================================================
    // Helpers
    // ============================================================

    private function sqlNum(string $column): string
    {
        return "CAST(COALESCE({$column}, 0) AS NUMERIC)";
    }

    private function num($val): float
    {
        return round((float) ($val ?? 0), 2);
    }
}
