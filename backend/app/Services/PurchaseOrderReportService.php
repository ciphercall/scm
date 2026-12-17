<?php

namespace App\Services;

use App\Models\PoReportDelivery;
use App\Models\PoReportException;
use App\Models\PoReportInvoiceMatch;
use App\Models\PoReportLifecycle;
use App\Models\PoReportPriceHistory;
use App\Models\PoReportPurchase;
use App\Models\PoReportSummary;
use App\Models\PoReportSummaryStage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Purchase Order detail report, first to last:
 * request, PR, RFQ, quotation, PO, delivery schedule, GRN, QC, invoice / 3-way match.
 */
class PurchaseOrderReportService
{
    /** Filters shared by the purchase analysis tabs (PO sector scope, product / category by id column). */
    private const PURCHASE_BASE = [
        'date'     => 'poDate',
        'status'   => 'poStatus',
        'sector'   => 'po',
        'product'  => 'id',
        'category' => 'id',
        'like'     => ['poNo' => 'poNo', 'vendor' => 'vendorName', 'concern' => 'concernPerson'],
        'exact'    => ['companyId' => 'companyId', 'purchaseType' => 'purchaseType'],
    ];

    private const COMMON_FIRST_LAST = [
        'MIN("poDate") AS "firstPurchaseDate"',
        'MAX("poDate") AS "lastPurchaseDate"',
    ];

    private const PRICE_STATS = [
        'COALESCE(SUM("qty"), 0) AS "totalQty"',
        'COALESCE(SUM("amount"), 0) AS "totalAmount"',
        'SUM("unitPrice" * "qty") / NULLIF(SUM("qty"), 0) AS "avgPrice"',
        'MIN("unitPrice") AS "minPrice"',
        'MAX("unitPrice") AS "maxPrice"',
        '(ARRAY_AGG("unitPrice" ORDER BY "poDate" DESC, "poItemId" DESC))[1] AS "lastPrice"',
    ];

    private const SPEND_STATS = [
        'COUNT(DISTINCT "poId") AS "poCount"',
        'COUNT(*) AS "lineCount"',
        'COUNT(DISTINCT "productId") AS "productCount"',
        'COALESCE(SUM("amount"), 0) AS "totalAmount"',
        'COALESCE(SUM("amount"), 0) / NULLIF(COUNT(DISTINCT "poId"), 0) AS "avgPoValue"',
    ];

    /**
     * Whitelisted tabs. The frontend never sends raw column names.
     *
     * sector   : involved = array overlap on involvedSectorIds, delivery = delivery OR PO sector, po = PO sector
     * product  : id = productId column, list = productIdList array, null = not filterable
     * category : id = categoryId column, list = categoryIdList array, null = not filterable
     */
    public const TABS = [
        'po_detail' => [
            'model'    => PoReportLifecycle::class,
            'order'    => [['poDate', 'desc'], ['poId', 'desc'], ['poItemId', 'asc']],
            'date'     => 'poDate',
            'status'   => 'poStatus',
            'sector'   => 'involved',
            'product'  => 'id',
            'category' => 'id',
            'like'     => ['poNo' => 'poNo', 'prNo' => 'prNo', 'requestNo' => 'requestNos', 'grnNo' => 'grnNos', 'invoiceNo' => 'invoiceNos', 'vendor' => 'vendorName'],
            'exact'    => ['companyId' => 'companyId', 'purchaseType' => 'purchaseType', 'deliveryState' => 'deliveryState'],
        ],
        'po_summary' => [
            'model'    => PoReportSummaryStage::class,
            'order'    => [['poDate', 'desc'], ['poId', 'desc']],
            'date'     => 'poDate',
            'status'   => 'poStatus',
            'sector'   => 'involved',
            'product'  => 'list',
            'category' => 'list',
            'like'     => ['poNo' => 'poNo', 'prNo' => 'prNos', 'requestNo' => 'requestNos', 'grnNo' => 'grnNos', 'invoiceNo' => 'invoiceNos', 'vendor' => 'vendorName', 'concern' => 'concernPerson'],
            'exact'    => ['companyId' => 'companyId', 'purchaseType' => 'purchaseType', 'deliveryState' => 'deliveryState', 'poStage' => 'poStage'],
        ],
        'po_delivery' => [
            'model'    => PoReportDelivery::class,
            'order'    => [['scheduledDate', 'desc'], ['poId', 'desc'], ['scheduleId', 'asc']],
            'date'     => 'scheduledDate',
            'status'   => 'poStatus',
            'sector'   => 'delivery',
            'product'  => 'id',
            'category' => 'id',
            'like'     => ['poNo' => 'poNo', 'grnNo' => 'grnNosAtSector', 'vendor' => 'vendorName'],
            'exact'    => ['companyId' => 'companyId', 'deliveryState' => 'deliveryState'],
        ],
        'po_invoice' => [
            'model'    => PoReportInvoiceMatch::class,
            'order'    => [['matchedAt', 'desc'], ['matchId', 'desc']],
            'date'     => 'matchedAt',
            'status'   => 'matchStatus',
            'sector'   => 'po',
            'product'  => null,
            'category' => null,
            'like'     => ['poNo' => 'poNo', 'grnNo' => 'grnNo', 'invoiceNo' => 'invoiceNo', 'vendor' => 'vendorName'],
            'exact'    => ['companyId' => 'companyId'],
        ],
        'po_exceptions' => [
            'model'    => PoReportException::class,
            'order'    => [['poDate', 'desc'], ['poId', 'desc']],
            'date'     => 'poDate',
            'status'   => 'poStatus',
            'sector'   => 'involved',
            'product'  => 'id',
            'category' => 'id',
            'like'     => ['poNo' => 'poNo', 'prNo' => 'prNo', 'requestNo' => 'requestNos', 'grnNo' => 'grnNos', 'vendor' => 'vendorName'],
            'exact'    => ['companyId' => 'companyId', 'severity' => 'severity', 'exceptionCode' => 'exceptionCode'],
        ],

        // ---- Purchase analysis: built on audit_po_purchase_view (draft / cancelled / rejected POs excluded) ----
        // 'group' tabs are aggregated AFTER the filters. 'rank' maps the "rankBy" filter to a result column.
        'purchase_by_product' => self::PURCHASE_BASE + [
            'model' => PoReportPurchase::class,
            'order' => [['totalAmount', 'desc'], ['productName', 'asc']],
            'rank'  => ['amount' => 'totalAmount', 'qty' => 'totalQty', 'orders' => 'poCount'],
            'post'  => 'withShare',
            'group' => [
                'by'     => ['productId', 'productName', 'categoryName'],
                'select' => [
                    '"productId"', '"productName"', '"categoryName"',
                    'COUNT(DISTINCT "poId") AS "poCount"',
                    'COUNT(DISTINCT "vendorId") AS "vendorCount"',
                    ...self::PRICE_STATS,
                    'COALESCE(SUM("rejectedQty"), 0) AS "rejectedQty"',
                    '(ARRAY_AGG("vendorName" ORDER BY "unitPrice" ASC, "poDate" DESC))[1] AS "lowestPriceVendor"',
                    'MODE() WITHIN GROUP (ORDER BY "vendorName") AS "mostFrequentVendor"',
                    ...self::COMMON_FIRST_LAST,
                ],
            ],
        ],
        'purchase_vendor_product' => self::PURCHASE_BASE + [
            'model' => PoReportPurchase::class,
            'order' => [['productName', 'asc'], ['avgPrice', 'asc']],
            'post'  => 'withVendorRanks',
            'group' => [
                'by'     => ['productId', 'productName', 'vendorId', 'vendorName'],
                'select' => [
                    '"productId"', '"productName"', '"vendorId"', '"vendorName"',
                    'COUNT(DISTINCT "poId") AS "poCount"',
                    ...self::PRICE_STATS,
                    ...self::COMMON_FIRST_LAST,
                ],
            ],
        ],
        'purchase_by_vendor' => self::PURCHASE_BASE + [
            'model' => PoReportPurchase::class,
            'breakdown' => true,
            'order' => [['totalAmount', 'desc'], ['vendorName', 'asc']],
            'rank'  => ['amount' => 'totalAmount', 'orders' => 'poCount'],
            'post'  => 'withShare',
            'group' => [
                'by'     => ['vendorId', 'vendorName'],
                'select' => ['"vendorId"', '"vendorName"', ...self::SPEND_STATS, ...self::COMMON_FIRST_LAST],
            ],
        ],
        'purchase_by_sector' => self::PURCHASE_BASE + [
            'model' => PoReportPurchase::class,
            'breakdown' => true,
            'order' => [['totalAmount', 'desc'], ['sectorName', 'asc']],
            'rank'  => ['amount' => 'totalAmount', 'orders' => 'poCount'],
            'post'  => 'withShare',
            'group' => [
                'by'     => ['sectorId', 'sectorName'],
                'select' => [
                    '"sectorId"', '"sectorName"',
                    'COUNT(DISTINCT "vendorId") AS "vendorCount"',
                    ...self::SPEND_STATS,
                    ...self::COMMON_FIRST_LAST,
                ],
            ],
        ],
        'purchase_by_company' => self::PURCHASE_BASE + [
            'model' => PoReportPurchase::class,
            'breakdown' => true,
            'order' => [['totalAmount', 'desc'], ['companyId', 'asc']],
            'rank'  => ['amount' => 'totalAmount', 'orders' => 'poCount'],
            'post'  => 'withShare',
            'group' => [
                'by'     => ['companyId', 'companyName'],
                'select' => [
                    '"companyId"', '"companyName"',
                    'COUNT(DISTINCT "vendorId") AS "vendorCount"',
                    ...self::SPEND_STATS,
                    ...self::COMMON_FIRST_LAST,
                ],
            ],
        ],
        'purchase_history' => self::PURCHASE_BASE + [
            'model' => PoReportPriceHistory::class,
            'order' => [['productName', 'asc'], ['poDate', 'desc'], ['poItemId', 'desc']],
        ],
    ];

    /** Dropdown sources for the report filters: param => [column on audit_po_stage_view, is a comma-joined list]. */
    public const OPTION_SOURCES = [
        'poNo'      => ['poNo', false],
        'vendor'    => ['vendorName', false],
        'concern'   => ['concernPerson', false],
        'prNo'      => ['prNos', true],
        'requestNo' => ['requestNos', true],
        'grnNo'     => ['grnNos', true],
        'invoiceNo' => ['invoiceNos', true],
    ];

    /** Distinct values for a searchable dropdown (limited to the user's sectors). */
    public function options(string $field, ?array $scopeSectorIds = null): array
    {
        [$col, $isList] = self::OPTION_SOURCES[$field];
        $literal = $scopeSectorIds !== null ? '{' . implode(',', array_map('intval', $scopeSectorIds)) . '}' : null;

        if ($isList) {
            $sql = 'SELECT DISTINCT TRIM(x) AS v FROM public.audit_po_stage_view s, '
                 . 'regexp_split_to_table(s."' . $col . '"::text, \'\\s*,\\s*\') AS x '
                 . 'WHERE s."' . $col . '" IS NOT NULL AND TRIM(x) <> \'\'';
            $bind = [];
            if ($literal !== null) {
                $sql .= ' AND s."involvedSectorIds" && ?::bigint[]';
                $bind[] = $literal;
            }
            $sql .= ' ORDER BY v DESC LIMIT 5000';
            return array_map(fn ($r) => $r->v, DB::select($sql, $bind));
        }

        $q = DB::table('audit_po_stage_view')->whereNotNull($col)->where($col, '<>', '');
        if ($literal !== null) {
            $q->whereRaw('"involvedSectorIds" && ?::bigint[]', [$literal]);
        }
        return $q->distinct()->orderBy($col, $col === 'poNo' ? 'desc' : 'asc')->limit(5000)->pluck($col)->values()->all();
    }

    public function report(string $tab, array $f, ?array $scopeSectorIds = null): array
    {
        $cfg = self::TABS[$tab];

        // The report views are large; Postgres JIT compilation costs seconds per query on them.
        // SET LOCAL keeps the change inside this transaction only.
        return DB::transaction(function () use ($tab, $cfg, $f, $scopeSectorIds) {
            DB::statement('SET LOCAL jit = off');

            $query = $this->query($tab, $f, $scopeSectorIds);
            if (isset($cfg['group'])) {
                $query->selectRaw(implode(', ', $cfg['group']['select']))->groupBy(...$cfg['group']['by']);
            }

            $order   = $cfg['order'];
            $rankCol = $cfg['rank'][$f['rankBy'] ?? ''] ?? null;
            if ($rankCol) {
                array_unshift($order, [$rankCol, 'desc']);
            }
            foreach ($order as [$col, $dir]) {
                $query->orderBy($col, $dir);
            }

            $perPage = min((int) ($f['per_page'] ?? 100), 5000); // 5000 for preview / print

            if (isset($cfg['group'])) {
                // paginate() counts a grouped query as "select * ... group by", which Postgres rejects,
                // so grouped tabs count through a subquery and return the first $perPage rows.
                $total = DB::query()->fromSub((clone $query)->toBase()->reorder(), 'g')->count();
                $items = $query->limit($perPage)->get()->all();
                $meta  = ['total' => $total, 'page' => 1, 'per_page' => $perPage, 'last_page' => max(1, (int) ceil($total / $perPage))];
            } else {
                $page  = $query->paginate($perPage);
                $items = $page->items();
                $meta  = ['total' => $page->total(), 'page' => $page->currentPage(), 'per_page' => $page->perPage(), 'last_page' => $page->lastPage()];
            }

            $rows = $items;
            if (isset($cfg['post'])) {
                $rows = $this->{$cfg['post']}(array_map(fn ($m) => $m->toArray(), $rows));
            }

            if (!empty($cfg['breakdown'])) {
                $rows = $this->withProductBreakdown($tab, $f, $scopeSectorIds, $rows);
            }

            return [
                'rows' => $rows,
                'meta' => $meta,
            ];
        });
    }

    /** Adds "productBreakdown": one line per product bought in the group, with its qty and amount. */
    private function withProductBreakdown(string $tab, array $f, ?array $scopeSectorIds, array $rows): array
    {
        if (!$rows) {
            return $rows;
        }

        $by   = self::TABS[$tab]['group']['by'];
        $cols = implode(', ', array_map(fn ($c) => '"' . $c . '"', $by));

        $lines = $this->query($tab, $f, $scopeSectorIds)
            ->selectRaw($cols . ', "productId", "productName", COALESCE(SUM("qty"), 0) AS "qty", COALESCE(SUM("amount"), 0) AS "amount"')
            ->groupBy(...array_merge($by, ['productId', 'productName']))
            ->orderByDesc('amount')
            ->toBase()
            ->get();

        $key = fn ($r) => implode('|', array_map(fn ($c) => (string) ((array) $r)[$c], $by));
        $grouped = [];
        foreach ($lines as $l) {
            $grouped[$key($l)][] = $l;
        }

        $fmtQty = fn ($v) => rtrim(rtrim(number_format((float) $v, 2, '.', ','), '0'), '.');
        foreach ($rows as $i => $r) {
            $items = $grouped[$key($r)] ?? [];
            $text  = array_map(
                fn ($l) => ($l->productName ?: 'Unknown product') . ' - ' . $fmtQty($l->qty) . ' qty - ' . number_format((float) $l->amount, 2),
                array_slice($items, 0, 20)
            );
            if (count($items) > 20) {
                $text[] = '+' . (count($items) - 20) . ' more';
            }
            $rows[$i]['productBreakdown'] = implode("\n", $text);
        }
        return $rows;
    }

    /** Share of the total spend across the returned rows (all matching rows while <= per_page). */
    private function withShare(array $rows): array
    {
        $total = array_sum(array_map(fn ($r) => (float) ($r['totalAmount'] ?? 0), $rows));
        foreach ($rows as $i => $r) {
            $rows[$i]['sharePct'] = $total > 0 ? round((float) $r['totalAmount'] / $total * 100, 2) : 0;
        }
        return $rows;
    }

    /** Per product: which vendor is cheapest (priceRank 1) and which supplies the most (qtyRank 1). */
    private function withVendorRanks(array $rows): array
    {
        $byProduct = [];
        foreach ($rows as $i => $r) {
            $byProduct[$r['productId']][] = $i;
        }

        foreach ($byProduct as $idx) {
            $cheapest = min(array_map(fn ($i) => (float) $rows[$i]['avgPrice'], $idx));

            $byPrice = $idx;
            usort($byPrice, fn ($a, $b) => (float) $rows[$a]['avgPrice'] <=> (float) $rows[$b]['avgPrice']);
            foreach ($byPrice as $rank => $i) {
                $rows[$i]['priceRank'] = $rank + 1;
            }

            $byQty = $idx;
            usort($byQty, fn ($a, $b) => (float) $rows[$b]['totalQty'] <=> (float) $rows[$a]['totalQty']);
            foreach ($byQty as $rank => $i) {
                $rows[$i]['qtyRank'] = $rank + 1;
            }

            foreach ($idx as $i) {
                $rows[$i]['vendorsForProduct'] = count($idx);
                $rows[$i]['priceGapPct'] = $cheapest > 0
                    ? round(((float) $rows[$i]['avgPrice'] - $cheapest) / $cheapest * 100, 2)
                    : null;
            }
        }
        return $rows;
    }

    private function overlaps($q, string $column, array $ids, string $boolean = 'and'): void
    {
        $literal = '{' . implode(',', array_map('intval', $ids)) . '}';
        $q->whereRaw('"' . $column . '" && ?::bigint[]', [$literal], $boolean);
    }

    private function applySector($q, string $mode, array $ids): void
    {
        match ($mode) {
            'involved' => $this->overlaps($q, 'involvedSectorIds', $ids),
            'delivery' => $q->where(function ($w) use ($ids) {
                $w->whereIn('sectorId', $ids)->orWhereIn('poSectorId', $ids);
            }),
            default    => $q->whereIn('sectorId', $ids),
        };
    }

    private function query(string $tab, array $f, ?array $scopeSectorIds): Builder
    {
        $cfg = self::TABS[$tab];
        /** @var Builder $q */
        $q = $cfg['model']::query();

        // Access scope (the user's sectors) and the optional sector filter
        if ($scopeSectorIds !== null) {
            $this->applySector($q, $cfg['sector'], $scopeSectorIds);
        }
        if (!empty($f['sectorId'])) {
            $this->applySector($q, $cfg['sector'], [(int) $f['sectorId']]);
        }

        // Exact filters
        foreach ($cfg['exact'] as $param => $col) {
            if (!empty($f[$param])) {
                $q->where($col, $f[$param]);
            }
        }

        // Text filters (ILIKE on document-number / name columns)
        foreach ($cfg['like'] as $param => $col) {
            if (!empty($f[$param])) {
                $q->where($col, 'ILIKE', '%' . trim($f[$param]) . '%');
            }
        }

        // Products / category
        if (!empty($f['productIds']) && $cfg['product']) {
            $ids = array_values(array_filter(array_map('intval', explode(',', $f['productIds']))));
            $cfg['product'] === 'list'
                ? $this->overlaps($q, 'productIdList', $ids)
                : $q->whereIn('productId', $ids);
        }
        if (!empty($f['categoryId']) && $cfg['category']) {
            $cfg['category'] === 'list'
                ? $this->overlaps($q, 'categoryIdList', [(int) $f['categoryId']])
                : $q->where('categoryId', $f['categoryId']);
        }

        if (!empty($f['status']) && $cfg['status']) {
            $q->where($cfg['status'], $f['status']);
        }
        if (!empty($f['dateFrom'])) {
            $q->whereDate($cfg['date'], '>=', $f['dateFrom']);
        }
        if (!empty($f['dateTo'])) {
            $q->whereDate($cfg['date'], '<=', $f['dateTo']);
        }

        return $q;
    }
}
