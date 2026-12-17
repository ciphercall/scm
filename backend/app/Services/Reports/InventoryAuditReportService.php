<?php
namespace App\Services\Reports;

use Carbon\Carbon;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class InventoryAuditReportService
{
    public const TABS = ['overview','movement','usage','purchase','stock_level','stock_value','aging','expiry','transfer','custody','quarantine','classification','exceptions'];
    private const DETAIL_LIMIT = 5000;
    private const PRODUCT_LIMIT = 20000;
    private array $f;
    private string $today;


    private const PRICE_KEYS = [
        'unitCost','inValue','outValue','totalValue','bookValue','inventoryValue',
        'issueValue','returnValue','reversalValue','netIssueValue','purchaseValue',
        'vendorReturnValue','averageReceiptCost','idleStockValue','expiredValue',
        'expiringValue','deadStockValue','availableValue','freeStockValue',
        'warehouseValue','ledgerInValue','ledgerOutValue',
        'openingValue','openingGoodValue','openingUsedValue','goodValue','usedValue','closingValue','averageUnitPrice','closingUnitPrice','valuationStatus',
    ];

    private function maskPrices(array $out): array
    {
        $strip = fn ($r) => is_array($r) ? array_diff_key($r, array_flip(self::PRICE_KEYS)) : $r;
        $isMoney = fn ($x) => ($x['type'] ?? '') === 'money'
            || ($x['unit'] ?? '') === 'BDT'
            || str_contains((string) ($x['title'] ?? ''), 'BDT');

        $out['rows'] = array_map($strip, $out['rows'] ?? []);
        $out['columns'] = array_values(array_filter(
            $out['columns'] ?? [],
            fn ($c) => !in_array($c['key'] ?? '', self::PRICE_KEYS, true)
        ));

        $s = &$out['summary'];
        $s['cards']  = array_values(array_filter($s['cards']  ?? [], fn ($x) => !$isMoney($x)));
        $s['charts'] = array_values(array_filter($s['charts'] ?? [], fn ($x) => !$isMoney($x)));
        $s['flows']  = array_values(array_filter($s['flows']  ?? [], fn ($x) => !$isMoney($x)));
        $s['totals'] = $strip($s['totals'] ?? []);

        return $out;
    }   

   public function generate(string $tab, array $filters, bool $canSeePrice = false): array
    {
        if (!in_array($tab, self::TABS, true)) throw new InvalidArgumentException('Unknown report tab');
        $this->f = $filters;
        $this->today = now()->toDateString();

        // All statements for one report use the same snapshot on PostgreSQL.
        $out = DB::transaction(function () use ($tab) {
            // Must be the first statement in a top-level transaction. If already nested,
            // use the caller's transaction isolation instead.
            if (DB::transactionLevel() === 1) DB::statement('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
            $this->today = (string) DB::selectOne('SELECT CURRENT_DATE::text as date')->date;

            return match ($tab) {
                'stock_value' => $this->stockValue(),
                'movement', 'transfer' => $this->movement($tab),
                'expiry', 'custody', 'quarantine', 'exceptions' => $this->stockDetails($tab),
                default => $this->productReport($tab),
            };
        });

        return $canSeePrice ? $out : $this->maskPrices($out);
    }

    private function nameSql(): string
    {
        return 'CASE WHEN p."isSecretCode" IS TRUE THEN COALESCE(NULLIF(p."secretCode",\'\'),\'Restricted product\') ELSE p."productName" END';
    }

    private function productFilters(Builder $q): Builder
    {
        // Keep historical product records, including archived products, when scoped stock/ledger exists.
        foreach (['categoryId','subCategoryId','unitId'] as $key) if (!empty($this->f[$key])) $q->where('p.'.$key, $this->f[$key]);
        if (!empty($this->f['productId'])) $q->where('p.id',$this->f['productId']);
        $flag = match ($this->f['group'] ?? 'all') {'consumables'=>'isConsumable','assets'=>'isAsset','raw'=>'isRawMaterial',default=>null};
        if ($flag) $q->where('p.'.$flag,true);
        return $q;
    }

    private function scope(Builder $q, string $a): Builder
    {
        if (!empty($this->f['companyId'])) $q->where($a.'.companyId', $this->f['companyId']);
        if (!empty($this->f['sectorId'])) $q->where($a.'.sectorId',$this->f['sectorId']);
        if (isset($this->f['effectiveSectorIds']) && is_array($this->f['effectiveSectorIds'])) {
            $q->whereIn($a.'.sectorId', $this->f['effectiveSectorIds']);
        }
        return $this->productFilters($q);
    }

    private function stocks(): Builder
    {
        return $this->scope(DB::table('stocks as s')->join('products as p','p.id','=','s.productId')->whereNull('s.deleted_at'),'s');
    }

    private function ledger(bool $period = true): Builder
    {
        $q = $this->scope(DB::table('stock_ledgers as l')->join('products as p','p.id','=','l.productId'),'l');
        if ($period) $q->where('l.transactionDate','>=',$this->f['fromDate'])->where('l.transactionDate','<',Carbon::parse($this->f['toDate'])->addDay()->toDateString());
        else $q->where('l.transactionDate','<',Carbon::parse($this->today)->addDay()->toDateString());
        return $q;
    }

    private function classified(bool $movementRegister = false): Builder
    {
        $classSql = InventoryMovementClassifier::sql();

        // Register-specific labels: do not change usage/ABC/valuation calculations.
        if ($movementRegister) {
            $classSql = <<<'SQL'
CASE
    WHEN UPPER(COALESCE(l."referenceNo", '')) LIKE 'WO-%'
        AND l."transactionType" = 'return_in' AND l."inQty" > 0
        THEN 'production_issue_return'
    WHEN UPPER(COALESCE(l."referenceNo", '')) LIKE 'RPR-%'
        AND l."transactionType" = 'return_in' AND l."inQty" > 0
        THEN 'repair_return'
    WHEN UPPER(COALESCE(l."referenceNo", '')) LIKE 'ENTITY-RECORD-%'
        AND l."transactionType" = 'custody_in'
        THEN 'opening_balance'
    ELSE (
SQL
            . $classSql . ') END';
        }

        return DB::query()->fromSub($this->ledger()->select('l.*')->selectRaw('p."unitId" as "baseUnitId", '.$this->nameSql().' as "productName", p."productId" as "productCode", '.$classSql.' as "movementClass"'),'m');
    }

   private function card(
    string $key,
    string $label,
    mixed $value,
    string $type = 'number'
    ): array {
        return compact('key', 'label', 'value', 'type');
    }

    private function chart(
        string $key,
        string $title,
        string $type,
        string $xKey,
        array $series,
        Collection|array $data
    ): array {
        return compact('key', 'title', 'type', 'xKey', 'series') + [
            'data' => collect($data)->values()->all(),
        ];
    }

    private function series(
        string $dataKey,
        string $label
    ): array {
        return compact('dataKey', 'label');
    }

    private function money(float $n): float
    {
        return round($n, 2);
    }

    private function num(mixed $n): float
    {
        return (float) ($n ?? 0);
    }
    private function result(
    string $tab,
    Collection $rows,
    int $count,
    array $cards,
    array $charts,
    array $flows,
    array $totals,
    array $notes
    ): array {
        return [
            'rows' => $rows->values()->all(),

            'columns' => array_map(
                fn ($k) => [
                    'key' => $k,
                    'label' => $k,
                    'type' => 'text',
                ],
                array_values(array_diff(
                    array_keys((array) ($rows->first() ?? [])),
                    $tab === 'stock_value' ? ['historyStatus', 'valuationStatus'] : []
                ))
            ),

            'filters' => $this->f,

            'summary' => [
                'tab' => $tab,
                'rowCount' => $count,
                'displayedRows' => $rows->count(),
                'truncated' => $count > $rows->count(),
                'snapshotDate' => $this->today,
                'cards' => $cards,
                'charts' => $charts,
                'flows' => $flows,
                'totals' => $totals,
                'insights' => $notes,
            ],
        ];
    }

   private function stockAggregate(): Builder
{
    return $this->stocks()
        ->groupBy('s.productId')
        ->select('s.productId')
        ->selectRaw(<<<'SQL'
            COALESCE(SUM(s.quantity), 0) AS "recordedQty",
            COALESCE(SUM(s."totalValue"), 0) AS "inventoryValue",
            COALESCE(SUM(s."bookValue"), 0) AS "bookValue",

            COALESCE(
                SUM(s."availableQty") FILTER (
                    WHERE s."stockPool" = 'available'
                    AND s."stockCondition" = 'good'
                ),
                0
            ) AS "availableQty",

            COALESCE(
                SUM(s."availableQty") FILTER (
                    WHERE s."stockPool" = 'available'
                    AND s."stockCondition" = 'good'
                    AND (
                        s."expiryDate" IS NULL
                        AND p."hasExpiryTracking" IS NOT TRUE
                        OR s."expiryDate"::date >= CURRENT_DATE
                    )
                ),
                0
            ) AS "usableQty",

            COALESCE(
                SUM(s."totalValue") FILTER (
                    WHERE s."stockPool" = 'available'
                    AND s."stockCondition" = 'good'
                ),
                0
            ) AS "availableValue",

            COALESCE(
                SUM(s."availableQty" * s."unitCost") FILTER (
                    WHERE s."stockPool" = 'available'
                    AND s."stockCondition" = 'good'
                ),
                0
            ) AS "freeStockValue",

            COALESCE(
                SUM(s."reservedQty") FILTER (
                    WHERE s."stockPool" = 'available'
                ),
                0
            ) AS "reservedQty",

            COALESCE(
                SUM(s.quantity) FILTER (
                    WHERE s."stockPool" = 'in_custody'
                ),
                0
            ) AS "custodyQty",

            COALESCE(
                SUM(s.quantity) FILTER (
                    WHERE LOWER(s."stockPool") LIKE '%quarantine%'
                ),
                0
            ) AS "quarantineQty",

            COALESCE(
                SUM(s.quantity) FILTER (
                    WHERE LOWER(s."stockPool") LIKE '%repair%'
                ),
                0
            ) AS "repairQty",

            COALESCE(
                SUM(s.quantity) FILTER (
                    WHERE LOWER(s."stockPool") LIKE '%recheck%'
                ),
                0
            ) AS "recheckQty",

            COALESCE(SUM(s."inTransitQty"), 0) AS "recordedTransitQty",
            COALESCE(SUM(s."onOrderQty"), 0) AS "recordedOnOrderQty",

            COALESCE(
                SUM(s."totalValue") FILTER (
                    WHERE s.quantity > 0
                    AND s."expiryDate"::date < CURRENT_DATE
                ),
                0
            ) AS "expiredValue",

            COALESCE(
                SUM(s.quantity) FILTER (
                    WHERE s.quantity > 0
                    AND s."stockPool" = 'available'
                    AND s."stockCondition" = 'good'
                ),
                0
            ) AS "warehouseQty",

            COALESCE(
                SUM(s."totalValue") FILTER (
                    WHERE s.quantity > 0
                    AND s."stockPool" = 'available'
                    AND s."stockCondition" = 'good'
                ),
                0
            ) AS "warehouseValue",

            COALESCE(
                SUM(s."totalValue") FILTER (
                    WHERE s.quantity > 0
                    AND s."expiryDate"::date BETWEEN CURRENT_DATE AND CURRENT_DATE + 30
                ),
                0
            ) AS "expiringValue",

            COUNT(*) FILTER (
                WHERE s.quantity > 0
                AND s."expiryDate"::date < CURRENT_DATE
            ) AS "expiredRows",

            COUNT(*) FILTER (
                WHERE s.quantity > 0
                AND s."expiryDate"::date BETWEEN CURRENT_DATE AND CURRENT_DATE + 30
            ) AS "expiringRows",

            MAX(
                GREATEST(
                    s."lastMovementAt"::date,
                    s."acquiredAt"::date,
                    s.created_at::date
                )
            ) FILTER (
                WHERE s.quantity > 0
                AND s."stockPool" = 'available'
                AND s."stockCondition" = 'good'
            ) AS "latestWarehouseDate",

            MIN(
                COALESCE(
                    s."acquiredAt"::date,
                    s.created_at::date
                )
            ) FILTER (
                WHERE s.quantity > 0
                AND s."stockPool" = 'available'
            ) AS "oldestAvailableDate"
            SQL);
}

    private function periodAggregate(): Builder
{
    return $this->classified()
        ->groupBy('m.productId')
        ->select('m.productId')
        ->selectRaw(<<<'SQL'
            COUNT(*) FILTER (
                WHERE COALESCE("inQty", 0) <> 0
                OR COALESCE("outQty", 0) <> 0
            ) AS "movementCount",

            COALESCE(
                SUM("outQty") FILTER (
                    WHERE "movementClass" = 'issue'
                ),
                0
            ) AS "issueQty",

            COALESCE(
                SUM("outQty" * "unitCost") FILTER (
                    WHERE "movementClass" = 'issue'
                ),
                0
            ) AS "issueValue",

            COALESCE(
                SUM("inQty") FILTER (
                    WHERE "movementClass" = 'material_return'
                ),
                0
            ) AS "returnQty",

            COALESCE(
                SUM("inQty" * "unitCost") FILTER (
                    WHERE "movementClass" = 'material_return'
                ),
                0
            ) AS "returnValue",

            COALESCE(
                SUM("inQty") FILTER (
                    WHERE "movementClass" = 'issue_reversal'
                ),
                0
            ) AS "reversalQty",

            COALESCE(
                SUM("inQty" * "unitCost") FILTER (
                    WHERE "movementClass" = 'issue_reversal'
                ),
                0
            ) AS "reversalValue",

            COUNT(DISTINCT "documentId") FILTER (
                WHERE "movementClass" = 'issue'
            ) AS "issueFrequency",

            COUNT(DISTINCT DATE_TRUNC('month', "transactionDate")) FILTER (
                WHERE "movementClass" = 'issue'
            ) AS "activeMonths",

            COALESCE(
                SUM("inQty") FILTER (
                    WHERE "movementClass" = 'purchase_receipt'
                ),
                0
            ) AS "purchaseQty",

            COALESCE(
                SUM("inQty" * "unitCost") FILTER (
                    WHERE "movementClass" = 'purchase_receipt'
                ),
                0
            ) AS "purchaseValue",

            COUNT(DISTINCT ("documentType", "documentId")) FILTER (
                WHERE "movementClass" = 'purchase_receipt'
                AND "documentId" IS NOT NULL
            ) AS "purchaseFrequency",

            MAX("transactionDate") FILTER (
                WHERE "movementClass" = 'purchase_receipt'
            ) AS "lastPurchaseDate",

            COALESCE(
                SUM("outQty") FILTER (
                    WHERE "movementClass" = 'vendor_return'
                ),
                0
            ) AS "vendorReturnQty",

            COALESCE(
                SUM("outQty" * "unitCost") FILTER (
                    WHERE "movementClass" = 'vendor_return'
                ),
                0
            ) AS "vendorReturnValue",

            COALESCE(
                SUM("inQty" * "unitCost"),
                0
            ) AS "ledgerInValue",

            COALESCE(
                SUM("outQty" * "unitCost"),
                0
            ) AS "ledgerOutValue",

            COUNT(*) FILTER (
                WHERE "movementClass" IN (
                    'issue',
                    'transfer_out',
                    'transfer_in',
                    'transfer_return_in',
                    'production_out_candidate'
                )
            ) AS "usedMovementCount",

            MAX("transactionDate") FILTER (
                WHERE "movementClass" IN (
                    'issue',
                    'transfer_out',
                    'transfer_in',
                    'transfer_return_in',
                    'production_out_candidate'
                )
            ) AS "lastUsedDate"
            SQL);
    }

    /** Normalize only empty pools; retain and flag suspect non-empty values. */
    private function stockValueSnapshot(float $qty, float $usedQty, float $value, float $usedValue): array
    {
        $goodQty = $qty - $usedQty;
        $goodValue = $value - $usedValue;
        $goodEmpty = round($goodQty, 4) == 0.0;
        $usedEmpty = round($usedQty, 4) == 0.0;
        $badValue = min($goodValue, $usedValue) < -0.005
            || ($goodEmpty && abs($goodValue) > 0.005)
            || ($usedEmpty && abs($usedValue) > 0.005);
        $goodValue = $goodEmpty ? 0.0 : $this->money($goodValue);
        $usedValue = $usedEmpty ? 0.0 : $this->money($usedValue);

        return [
            'goodValue' => $goodValue,
            'usedValue' => $usedValue,
            'value' => $this->money($goodValue + $usedValue),
            'qty' => round($qty, 4),
            'badValue' => $badValue,
            'badQty' => min($goodQty, $usedQty) < -0.00005,
        ];
    }

    /** Weight corrected end-of-day balances by the number of days they persist. */
    private function stockValuePeriod(array $opening, iterable $movements, int $days): array
    {
        [$qty, $usedQty, $value, $usedValue] = $opening;
        $cursor = 0;
        $qtyDays = 0.0;
        $valueDays = 0.0;
        $badValue = false;
        $badQty = false;
        $accumulate = function (int $span) use (&$qty, &$usedQty, &$value, &$usedValue, &$qtyDays, &$valueDays, &$badValue, &$badQty) {
            if ($span <= 0) return;
            $snapshot = $this->stockValueSnapshot($qty, $usedQty, $value, $usedValue);
            $qtyDays += $snapshot['qty'] * $span;
            $valueDays += $snapshot['value'] * $span;
            $badValue = $badValue || $snapshot['badValue'];
            $badQty = $badQty || $snapshot['badQty'];
        };
        foreach ($movements as $m) {
            $offset = (int) $m->dayOffset;
            $accumulate($offset - $cursor);
            $qty += (float) $m->qty;
            $usedQty += (float) $m->usedQty;
            $value += (float) $m->value;
            $usedValue += (float) $m->usedValue;
            $cursor = $offset;
        }
        $accumulate($days - $cursor);
        return compact('qtyDays', 'valueDays', 'badValue', 'badQty');
    }

    /**
     * Historical Good/Used balances, using the same live-anchored quantity
     * reconstruction as Stock Ledger, with movement-cost valuation.
     */
    private function stockValue(): array
    {
        $from = $this->f['fromDate'];
        $end = Carbon::parse($this->f['toDate'])->addDay()->toDateString();
        $days = (int) Carbon::parse($from)->diffInDays(Carbon::parse($end));

        // Stock Ledger: available availableQty + in_custody quantity.
        $liveQty = 'CASE WHEN s."stockPool" = \'available\' THEN COALESCE(s."availableQty", 0) ELSE COALESCE(s.quantity, 0) END';
        $liveUsed = '(s."stockPool" = \'in_custody\' OR s."stockCondition" = \'used\')';
        $liveCost = 'COALESCE(s."unitCost", 0)';
        $live = $this->stocks()
            ->whereIn('s.stockPool', ['available', 'in_custody'])
            ->groupBy('s.productId')->select('s.productId')
            ->selectRaw("SUM({$liveQty}) AS \"liveQty\"")
            ->selectRaw("SUM(CASE WHEN {$liveUsed} THEN {$liveQty} ELSE 0 END) AS \"liveUsedQty\"")
            ->selectRaw("SUM(({$liveQty}) * {$liveCost}) AS \"liveValue\"")
            ->selectRaw("SUM(CASE WHEN {$liveUsed} THEN ({$liveQty}) * {$liveCost} ELSE 0 END) AS \"liveUsedValue\"")
            ->selectRaw("COUNT(*) FILTER (WHERE ({$liveQty}) <> 0 AND {$liveCost} <= 0) AS \"liveCostWarnings\"");

        // Retain archived stock links, like StockLedgerService::usedRowCondition().
        // A missing link is classified as good by the existing ledger; flag it.
        $net = '(COALESCE(l."inQty", 0) - COALESCE(l."outQty", 0))';
        $cost = 'COALESCE(NULLIF(l."unitCost", 0), NULLIF(ABS(l."totalCost") / NULLIF(GREATEST(ABS(COALESCE(l."inQty", 0)), ABS(COALESCE(l."outQty", 0))), 0), 0), CASE WHEN COALESCE(l."outQty", 0) > 0 THEN NULLIF(h."unitCost", 0) END, 0)';
        $used = '(h."stockPool" = \'in_custody\' OR h."stockCondition" = \'used\')';
        $postings = $this->scope(DB::table('stock_ledgers as l')
            ->join('products as p', 'p.id', '=', 'l.productId')
            ->leftJoin('stocks as h', function ($j) {
                $j->on('h.id', '=', 'l.stockId')
                    ->on('h.productId', '=', 'l.productId')
                    ->on('h.sectorId', '=', 'l.sectorId')
                    ->on('h.companyId', '=', 'l.companyId');
            }), 'l')
            ->where('l.transactionDate', '>=', $from)
            ->whereRaw("COALESCE(LOWER(h.\"stockPool\"), '') !~ ?", [\App\Services\StockLedgerService::OUT_OF_TOTAL_POOL_PATTERN])
            ->whereRaw('(COALESCE(l."inQty", 0) <> 0 OR COALESCE(l."outQty", 0) <> 0)')
            ->select('l.productId', 'l.transactionDate')
            ->selectRaw("{$net} AS qty, ({$net}) * ({$cost}) AS value")
            ->selectRaw("CASE WHEN {$used} THEN {$net} ELSE 0 END AS \"usedQty\"")
            ->selectRaw("CASE WHEN {$used} THEN ({$net}) * ({$cost}) ELSE 0 END AS \"usedValue\"")
            ->selectRaw("CASE WHEN h.id IS NULL OR h.\"stockPool\" IS NULL THEN 1 ELSE 0 END AS \"linkWarning\"")
            ->selectRaw("CASE WHEN COALESCE(l.\"unitCost\", 0) <= 0 THEN 1 ELSE 0 END AS \"costWarning\"")
            ->selectRaw("CASE WHEN ({$cost}) <= 0 THEN 1 ELSE 0 END AS \"missingCost\"");

        // One grouped query, no per-product API calls. Reverse all movements
        // from the start date, including movements after the selected end date.
        $moves = DB::query()->fromSub($postings, 'm')
            ->groupBy('m.productId')->select('m.productId')
            ->selectRaw('COUNT(*) AS "movementRows", SUM(m."linkWarning") AS "linkWarnings", SUM(m."costWarning") AS "costWarnings", SUM(m."missingCost") AS "missingCosts"');
        foreach (['qty' => 'Qty', 'value' => 'Value', 'usedQty' => 'UsedQty', 'usedValue' => 'UsedValue'] as $key => $suffix) {
            $moves->selectRaw('SUM(m."'.$key.'") AS "net'.$suffix.'"')
                ->selectRaw('COALESCE(SUM(m."'.$key.'") FILTER (WHERE m."transactionDate" >= ?), 0) AS "after'.$suffix.'"', [$end]);
        }
        $q = $this->productFilters(DB::table('products as p'))
            ->leftJoinSub($live, 's', 's.productId', '=', 'p.id')
            ->leftJoinSub($moves, 'm', 'm.productId', '=', 'p.id')
            ->where(function ($q) {
                $q->whereNotNull('s.productId')->orWhereNotNull('m.productId');
            })
            ->select('p.id as productId', 'p.productId as productCode', 'p.unitId')
            ->selectRaw($this->nameSql().' AS "productName"');
        foreach (['liveQty','liveUsedQty','liveValue','liveUsedValue','liveCostWarnings'] as $key) {
            $q->selectRaw('COALESCE(s."'.$key.'", 0) AS "'.$key.'"');
        }
        foreach (['netQty','netValue','netUsedQty','netUsedValue','afterQty','afterValue','afterUsedQty','afterUsedValue','movementRows','linkWarnings','costWarnings','missingCosts'] as $key) {
            $q->selectRaw('COALESCE(m."'.$key.'", 0) AS "'.$key.'"');
        }
        $raw = $q->orderBy('p.id')->limit(self::PRODUCT_LIMIT + 1)->get();
        abort_if($raw->count() > self::PRODUCT_LIMIT, 422, 'Too many products. Select a sector or category.');

        // A single-day report needs only its closing snapshot. For longer periods,
        // aggregate movement dates in bounded product batches (not per product/day).
        $rows = $raw->chunk(500)->flatMap(function ($batch) use ($postings, $from, $end, $days) {
            $daily = collect();
            if ($days > 1) {
                $daily = DB::query()->fromSub(clone $postings, 'm')
                    ->whereIn('m.productId', $batch->pluck('productId')->all())
                    ->where('m.transactionDate', '<', $end)
                    ->select('m.productId')
                    ->selectRaw('(m."transactionDate"::date - CAST(? AS date)) AS "dayOffset"', [$from])
                    ->selectRaw('SUM(m.qty) AS qty, SUM(m.value) AS value, SUM(m."usedQty") AS "usedQty", SUM(m."usedValue") AS "usedValue"')
                    ->groupBy('m.productId')->groupByRaw('m."transactionDate"::date')
                    ->orderBy('m.productId')->orderByRaw('m."transactionDate"::date')
                    ->get()->groupBy('productId');
            }
            return $batch->map(function ($r) use ($daily, $days) {
                $openingQty = (float) $r->liveQty - (float) $r->netQty;
                $closingQty = (float) $r->liveQty - (float) $r->afterQty;
                $openingUsedQty = (float) $r->liveUsedQty - (float) $r->netUsedQty;
                $usedQty = (float) $r->liveUsedQty - (float) $r->afterUsedQty;
                $goodQty = $closingQty - $usedQty;
                $openingRawValue = (float) $r->liveValue - (float) $r->netValue;
                $closingRawValue = (float) $r->liveValue - (float) $r->afterValue;
                $openingUsedValue = (float) $r->liveUsedValue - (float) $r->netUsedValue;
                $usedRawValue = (float) $r->liveUsedValue - (float) $r->afterUsedValue;

                $opening = $this->stockValueSnapshot($openingQty, $openingUsedQty, $openingRawValue, $openingUsedValue);
                $closing = $this->stockValueSnapshot($closingQty, $usedQty, $closingRawValue, $usedRawValue);
                $period = $days === 1
                    ? ['qtyDays' => $closing['qty'], 'valueDays' => $closing['value'], 'badValue' => $closing['badValue'], 'badQty' => $closing['badQty']]
                    : $this->stockValuePeriod(
                        [$openingQty, $openingUsedQty, $openingRawValue, $openingUsedValue],
                        $daily->get($r->productId, []), $days
                    );
                $badQty = $opening['badQty'] || $closing['badQty'] || $period['badQty'];
                $badValue = $opening['badValue'] || $closing['badValue'] || $period['badValue'];
                $status = $badQty || (int) $r->linkWarnings > 0 ? 'review_history' : 'reconstructed';
                $valueStatus = $badValue || (int) $r->missingCosts > 0 || (int) $r->liveCostWarnings > 0
                    ? 'incomplete_cost' : ((int) $r->costWarnings > 0 ? 'estimated_cost' : 'reconstructed');
                return [
                    'id' => $r->productId, 'productId' => $r->productId,
                    'productCode' => $r->productCode, 'productName' => $r->productName, 'unitId' => $r->unitId,
                    'openingQty' => $opening['qty'], 'openingValue' => $opening['value'],
                    'openingGoodQty' => round($openingQty - $openingUsedQty, 4),
                    'openingGoodValue' => $opening['goodValue'],
                    'openingUsedQty' => round($openingUsedQty, 4),
                    'openingUsedValue' => $opening['usedValue'],
                    'goodQty' => round($goodQty, 4), 'goodValue' => $closing['goodValue'],
                    'usedQty' => round($usedQty, 4), 'usedValue' => $closing['usedValue'],
                    'closingQty' => $closing['qty'], 'closingValue' => $closing['value'],
                    'averageUnitPrice' => !$badQty && $period['qtyDays'] > 0 && $period['valueDays'] >= 0 ? round($period['valueDays'] / $period['qtyDays'], 4) : null,
                    'closingUnitPrice' => !$closing['badQty'] && $closing['qty'] > 0 && $closing['value'] >= 0 ? round($closing['value'] / $closing['qty'], 4) : null,
                    'historyStatus' => $status, 'valuationStatus' => $valueStatus,
                    '_movementRows' => (int) $r->movementRows,
                ];
            });
        })->filter(fn ($r) => $r['_movementRows'] > 0 || $r['openingQty'] != 0 || $r['closingQty'] != 0 || $r['openingValue'] != 0 || $r['closingValue'] != 0 || !empty($this->f['productId']))
            ->map(function ($r) { unset($r['_movementRows']); return $r; })->values();

        $totals = ['byUnit' => $this->byUnit($rows, ['openingQty','openingGoodQty','openingUsedQty','goodQty','usedQty','closingQty'])];
        $cards = [$this->card('products', 'Products', $rows->count()), $this->card('review', 'History needs review', $rows->where('historyStatus', 'review_history')->count())];
        foreach (['openingValue' => 'Opening value', 'openingGoodValue' => 'Opening good value', 'openingUsedValue' => 'Opening used value', 'goodValue' => 'Closing good value', 'usedValue' => 'Closing used value', 'closingValue' => 'Closing value'] as $key => $label) {
            $totals[$key] = $this->money($rows->sum($key));
            $cards[] = $this->card($key, $label.' (BDT)', $totals[$key], 'money');
        }
        $charts = [$this->chart('stock_value_split', 'Closing stock value (BDT)', 'bar', 'label', [$this->series('value', 'BDT')], [
            ['label' => 'Good', 'value' => $totals['goodValue']], ['label' => 'Used', 'value' => $totals['usedValue']],
        ])];
        return $this->result('stock_value', $rows->take(self::DETAIL_LIMIT), $rows->count(), $cards, $charts, [], $totals, [
            'Opening Good/Used and total are before From Date; Closing Good/Used and total are at the end of To Date (inclusive). Good + Used = total at each boundary. Held / recheck / repair are excluded.',
            'Historical balances are reconstructed from current stock and subsequent ledger movements, using current linked stock condition/pool. They are not immutable historical snapshots.',
            'Values use current stock quantity × cost, reversed by posted movement cost. Zero/missing posting cost may use recorded total cost or linked stock cost for outgoing rows; remaining zero-cost entries are flagged. Estimates may differ from the Stock Ledger opening value.',
            'A pool with zero displayed quantity has zero stock value. Residual values are excluded from reported balances and flagged as incomplete cost; source records are not changed.',
            'Period average unit price = sum of daily closing values / sum of daily closing quantities. Closing unit price = closing value / closing quantity; undefined averages are blank. Neither is an average purchase price.',
            'Review history / estimated cost / incomplete cost means verify the source records before financial use. Totals include reconstructed and estimated rows; quantities are grouped by base UOM.',
        ]);
    }

    private function products(): Collection
    {
        $hist = $this->ledger(false)
            ->where('l.transactionType', 'issue')
            ->where('l.documentType', 'like', '%MaterialIssue')
            ->where('l.outQty', '>', 0)
            ->groupBy('l.productId')
            ->select('l.productId')
            ->selectRaw('MAX(l."transactionDate") as "lastIssueDate"');

        $activity = $this->ledger(false)
            ->whereRaw('(COALESCE(l."inQty", 0) <> 0 OR COALESCE(l."outQty", 0) <> 0)')
            ->groupBy('l.productId')
            ->select('l.productId')
            ->selectRaw('MAX(l."transactionDate") as "lastLedgerMovement"');

        $q = $this->productFilters(DB::table('products as p'))
            ->leftJoinSub($activity, 'a', 'a.productId', '=', 'p.id')
            ->leftJoinSub($this->stockAggregate(), 's', 's.productId', '=', 'p.id')
            ->leftJoinSub($this->periodAggregate(), 'm', 'm.productId', '=', 'p.id')
            ->leftJoinSub($hist, 'h', 'h.productId', '=', 'p.id')
             ->where(function ($q) {
                $q->whereNotNull('s.productId')
                    ->orWhereNotNull('m.productId')
                    ->orWhereNotNull('h.productId');

                if (empty($this->f['sectorId'])) {
                    $q->orWhere(function ($x) {
                        $x->whereNull('p.deleted_at')
                            ->where('p.status', 'approved')
                            ->whereRaw('p."isService" IS NOT TRUE');

                        if (!empty($this->f['companyId'])) {
                            $x->where('p.companyId', $this->f['companyId']);
                        }
                    });
                }
            })
            ->select(
                'p.id as productId',
                'p.productId as productCode',
                'p.unitId',
                'p.categoryId',
                'p.minStock',
                'p.minQuantity',
                'p.maxQuantity',
                'p.reorderLevel',
                'p.safetyStock',
                'p.leadTimeDays',
                'p.abcClass',
                'p.isAsset',
                'p.isConsumable',
                'p.isRawMaterial',
                'p.created_at as productCreatedAt',
                'h.lastIssueDate',
                's.oldestAvailableDate',
                'm.lastPurchaseDate',
                'a.lastLedgerMovement',
                's.latestWarehouseDate',
                'm.lastUsedDate'
            )
            ->selectRaw($this->nameSql() . ' as "productName"');

        $stockKeys = [
            'recordedQty',
            'inventoryValue',
            'bookValue',
            'availableQty',
            'usableQty',
            'availableValue',
            'freeStockValue',
            'reservedQty',
            'custodyQty',
            'quarantineQty',
            'repairQty',
            'recheckQty',
            'recordedTransitQty',
            'recordedOnOrderQty',
            'expiredValue',
            'warehouseQty',
            'warehouseValue',
            'expiringValue',
            'expiredRows',
            'expiringRows',
        ];

        $moveKeys = [
            'movementCount',
            'issueQty',
            'issueValue',
            'returnQty',
            'returnValue',
            'reversalQty',
            'reversalValue',
            'issueFrequency',
            'activeMonths',
            'purchaseQty',
            'purchaseValue',
            'purchaseFrequency',
            'vendorReturnQty',
            'vendorReturnValue',
            'ledgerInValue',
            'ledgerOutValue',
            'usedMovementCount',
        ];

        foreach ($stockKeys as $k) {
            $q->selectRaw('COALESCE(s."' . $k . '", 0) as "' . $k . '"');
        }

        foreach ($moveKeys as $k) {
            $q->selectRaw('COALESCE(m."' . $k . '", 0) as "' . $k . '"');
        }

        $rows = $q
            ->orderBy('p.id')
            ->limit(self::PRODUCT_LIMIT + 1)
            ->get();

        if ($rows->count() > self::PRODUCT_LIMIT) {
            abort(422, 'Too many products. Select a sector or category.');
        }

        $days = (int) Carbon::parse($this->f['fromDate'])
            ->diffInDays(Carbon::parse($this->f['toDate'])) + 1;

        return $rows->map(function ($obj) use ($stockKeys, $moveKeys, $days) {
            $r = (array) $obj;

            foreach (array_merge($stockKeys, $moveKeys) as $k) {
                $r[$k] = $this->num($r[$k]);
            }

            $r['netIssueQty'] = $r['issueQty']
                - $r['returnQty']
                - $r['reversalQty'];

            $r['netIssueValue'] = $this->money(
                $r['issueValue'] - $r['returnValue'] - $r['reversalValue']
            );

            $r['averageDailyIssue'] = round(
                max(0, $r['netIssueQty']) / $days,
                4
            );

            $r['averageMonthlyIssue'] = round(
                $r['averageDailyIssue'] * 30,
                4
            );

            $r['coverageDays'] = $r['averageDailyIssue'] > 0
                ? round(max(0, $r['usableQty']) / $r['averageDailyIssue'], 1)
                : null;

            $r['purchaseUsageRatio'] = $r['netIssueQty'] > 0
                ? round($r['purchaseQty'] / $r['netIssueQty'], 2)
                : null;

            $r['averageReceiptCost'] = $r['purchaseQty'] > 0
                ? round($r['purchaseValue'] / $r['purchaseQty'], 2)
                : null;

            $lastActivity = max(
                substr((string) $r['lastIssueDate'], 0, 10),
                substr((string) $r['oldestAvailableDate'], 0, 10)
            );

            $r['lastActivityDate'] = max(
                substr((string) $r['lastLedgerMovement'], 0, 10),
                substr((string) $r['latestWarehouseDate'], 0, 10)
            ) ?: null;

            $r['inactiveDays'] = $r['lastActivityDate'] !== null
                ? max(
                    0,
                    (int) Carbon::parse($r['lastActivityDate'])
                        ->diffInDays(Carbon::parse($this->today))
                )
                : null;

            $r['idleDays'] = $lastActivity !== ''
                ? max(
                    0,
                    (int) Carbon::parse($lastActivity)
                        ->diffInDays(Carbon::parse($this->today))
                )
                : null;

            $r['usageStatus'] = $r['issueQty'] > 0
                ? 'issued'
                : ($r['lastIssueDate'] ? 'no_issue_in_period' : 'never_issued');

            $r['usageType'] = $r['usedMovementCount'] > 0
                ? 'used'
                : ($r['availableQty'] > 0 ? 'unused' : 'no_stock');

            // Frequency and recency, not an absolute quantity threshold across different UOMs.
            $r['movementStatus'] = match (true) {
                $r['idleDays'] === null => 'no_history',
                $r['idleDays'] > 90 => 'non_moving',
                $r['idleDays'] > 30 => 'slow',
                $r['issueFrequency'] >= max(2, ceil($days / 30)) => 'fast',
                default => 'normal',
            };

            $marker = substr((string) $r['latestWarehouseDate'], 0, 10);

            $markerInPeriod = $marker !== ''
                && $marker >= $this->f['fromDate']
                && $marker <= $this->f['toDate'];

            $r['activityStatus'] = match (true) {
                $r['movementCount'] > 0 || $markerInPeriod => 'active',
                $r['warehouseQty'] <= 0 => 'no_warehouse_stock',
                $marker === '' || $marker > $this->f['toDate'] => 'review_history',
                default => 'idle_in_period',
            };

            $r['idleStockValue'] = $r['activityStatus'] === 'idle_in_period'
                ? max(0, $r['warehouseValue'])
                : 0;

            $r['deadStockCandidate'] = $r['warehouseQty'] > 0
                && $r['inactiveDays'] !== null
                && $r['inactiveDays'] > 180;

            $r['deadStockValue'] = $r['deadStockCandidate']
                ? max(0, $r['warehouseValue'])
                : 0;

            // Product policy is evaluated against the selected scope (company or one sector).
            // Company-wide limits may not be appropriate for a sector: marked as master policy.
            $min = max(
                0,
                $this->num($r['minQuantity']),
                $this->num($r['minStock'])
            );

            $reorder = $this->num($r['reorderLevel']);

            if ($reorder <= 0) {
                $reorder = max(
                    $min,
                    $r['averageDailyIssue'] * max(0, $this->num($r['leadTimeDays']))
                    + max(0, $this->num($r['safetyStock']))
                );
            }

            $max = $this->num($r['maxQuantity']);

            $r['effectiveReorderQty'] = round($reorder, 4);
            $r['effectiveMaxQty'] = $max > 0 ? $max : null;

            $r['stockStatus'] = match (true) {
                $r['usableQty'] <= 0 => 'out_of_stock',
                $max > 0 && $max < $reorder => 'invalid_policy',
                $max > 0 && $r['usableQty'] > $max => 'overstock',
                $reorder > 0 && $r['usableQty'] <= $reorder => 'low_stock',
                $reorder <= 0 || $max <= 0 => 'policy_incomplete',
                default => 'healthy',
            };

            $r['excessQty'] = $max > 0
                ? max(0, $r['usableQty'] - $max)
                : null;

            $r['purchaseGapQty'] = $max > 0
                && $r['usableQty'] <= $reorder
                && $reorder > 0
                && $max >= $reorder
                    ? max(
                        0,
                        $max
                        - $r['usableQty']
                        - max(0, $r['recordedOnOrderQty'])
                        - max(0, $r['recordedTransitQty'])
                    )
                    : null;

            return $r;
        });
    }

    private function productReport(string $tab): array
    {
        $all = $this->products();

        // Calculated ABC using positive gross issue value; preserve product master abcClass separately.
        $total = $all->sum(fn ($r) => max(0, $r['issueValue']));
        $cum = 0;

        $all = $all->sortByDesc('issueValue')->map(function ($r) use (&$cum, $total) {
            $v = max(0, $r['issueValue']);

            $r['calculatedAbc'] = $v <= 0 || $total <= 0
                ? 'Unclassified'
                : ($cum / $total < .8 ? 'A' : ($cum / $total < .95 ? 'B' : 'C'));

            $cum += $v;

            return $r;
        })->values();

        // Competition rank across the full scoped SKU set, before status filters / detail limit.
        // Positive gross issue value only; zero-cost issued products remain unranked.
        $position = 0;
        $lastValue = null;
        $usageRank = null;

        $all = $all->map(function ($r) use (&$position, &$lastValue, &$usageRank) {
            $value = round((float) $r['issueValue'], 2);
            $r['usageRank'] = null;

            if ($value > 0 && (float) $r['issueQty'] > 0) {
                ++$position;

                if ($lastValue === null || $value !== $lastValue) {
                    $usageRank = $position;
                }

                $lastValue = $value;
                $r['usageRank'] = $usageRank;
            }

            return $r;
        });

        $usageFilter = $this->f['usageFilter'] ?? '';

        $rows = match ($usageFilter) {
            'used' => $all->filter(fn ($r) => $r['usageType'] === 'used')->values(),
            'unused' => $all->filter(fn ($r) => $r['usageType'] === 'unused')->values(),
            default => $all,
        };

        $activityFilter = $this->f['activityFilter'] ?? '';

        if ($activityFilter) {
            $rows = $rows->filter(fn ($r) => match ($activityFilter) {
                'dead_candidate' => $r['deadStockCandidate'],
                'expired' => $r['expiredRows'] > 0,
                'expiring' => $r['expiringRows'] > 0,
                default => $r['activityStatus'] === $activityFilter,
            })->values();
        }

        $status = $this->f['status'] ?? '';

        if ($status) {
            $rows = $rows->filter(function ($r) use ($tab, $status) {
                return match ($tab) {
                    'usage' => match ($status) {
                        'used' => $r['issueQty'] > 0,
                        'unused' => $r['issueQty'] <= 0,
                        'never_issued' => $r['usageStatus'] === 'never_issued',
                        default => $r['movementStatus'] === $status,
                    },

                    'purchase' => match ($status) {
                        'purchased' => $r['purchaseQty'] > 0,
                        'not_purchased' => $r['purchaseQty'] <= 0,
                        'purchase_without_issue' => $r['purchaseQty'] > 0 && $r['issueQty'] <= 0,
                        default => true,
                    },

                    'stock_level' => $r['stockStatus'] === $status,

                    'aging' => $status === 'dead'
                        ? $r['deadStockCandidate']
                        : $r['movementStatus'] === $status,

                    'classification' => $r['calculatedAbc'] === $status,

                    default => true,
                };
            })->values();
        }

        if ($tab === 'aging') {
            $rows = $rows->filter(fn ($r) => $r['warehouseQty'] > 0)->values();
        }

        $rank = $this->f['rankBy'] ?? 'value';

        if (
            $rank === 'quantity'
            && (
                $rows->pluck('unitId')->unique()->count() > 1
                || $rows->contains(fn ($r) => empty($r['unitId']))
            )
        ) {
            abort(
                422,
                'Quantity ranking requires products with the same base UOM. Select a product or rank by value/frequency.'
            );
        }

        $rankKey = $tab === 'purchase'
            ? match ($rank) {
                'quantity' => 'purchaseQty',
                'frequency' => 'purchaseFrequency',
                default => 'purchaseValue',
            }
            : match ($rank) {
                'quantity' => 'issueQty',
                'frequency' => 'issueFrequency',
                default => 'issueValue',
            };

        $sort = match ($tab) {
            'overview' => 'idleStockValue',
            'stock_level' => 'availableValue',
            'aging' => 'idleStockValue',
            default => $rankKey,
        };

        $rows = $rows->sortByDesc($sort)->values();

        $valueKeys = [
            'idleStockValue',
            'warehouseValue',
            'expiringValue',
            'inventoryValue',
            'availableValue',
            'freeStockValue',
            'bookValue',
            'issueValue',
            'returnValue',
            'reversalValue',
            'netIssueValue',
            'purchaseValue',
            'vendorReturnValue',
            'deadStockValue',
            'expiredValue',
            'ledgerInValue',
            'ledgerOutValue',
        ];

        $totals = [];

        foreach ($valueKeys as $k) {
            $totals[$k] = $this->money($rows->sum($k));
        }

        $totals['byUnit'] = $this->byUnit($rows, [
            'availableQty',
            'usableQty',
            'issueQty',
            'returnQty',
            'reversalQty',
            'netIssueQty',
            'purchaseQty',
            'custodyQty',
        ]);

        $cards = [
            $this->card('sku', 'Products', $rows->count()),
            $this->card('stock', 'Recorded stock value (BDT)', $totals['inventoryValue'], 'money'),
            $this->card('available', 'Good pool value (BDT)', $totals['availableValue'], 'money'),
        ];

        $charts = [];
        $flows = [];

        if (in_array($tab, ['overview', 'aging'])) {
            $cards = array_merge([
                $this->card(
                    'idle_skus',
                    'No recorded movement with stock',
                    $rows->where('activityStatus', 'idle_in_period')->count()
                ),
                $this->card('idle_value', 'Idle warehouse value (BDT)', $totals['idleStockValue'], 'money'),
                $this->card('dead_skus', '180+ days inactive candidates', $rows->where('deadStockCandidate', true)->count()),
                $this->card('expired_skus', 'Products with expired stock', $rows->where('expiredRows', '>', 0)->count()),
                $this->card('expiring_skus', 'Products expiring within 30 days', $rows->where('expiringRows', '>', 0)->count()),
                $this->card('expiring_value', 'Expiring stock value (BDT)', $totals['expiringValue'], 'money'),
                $this->card('history_review', 'History needs review', $rows->where('activityStatus', 'review_history')->count()),
            ], $cards);

            $charts[] = $this->groupChart(
                $rows,
                'activityStatus',
                'activity',
                'Product activity in selected period'
            );

            $charts[] = $this->ranking(
                $rows,
                'idleStockValue',
                'idle_top',
                'Highest idle warehouse investment (BDT)'
            );

            $charts[] = $this->chart(
                'expiry_risk',
                'Expiry exposure (BDT)',
                'bar',
                'label',
                [$this->series('value', 'Value')],
                [
                    ['label' => 'Expired', 'value' => $totals['expiredValue']],
                    ['label' => 'Next 30 days', 'value' => $totals['expiringValue']],
                ]
            );
        }

        if (in_array($tab, ['overview', 'usage', 'classification', 'aging'])) {
            $cards[] = $this->card('used', 'Used products', $rows->where('usageType', 'used')->count());

            $cards[] = $this->card(
                'unused',
                'Unused (in stock, no movement)',
                $rows->where('usageType', 'unused')->count()
            );

            // Keep the 'never' card if you still want it.
            $cards[] = $this->card('never', 'Never issued in scope', $rows->where('usageStatus', 'never_issued')->count());

            $cards[] = $this->card('net', 'Net issued value (BDT)', $totals['netIssueValue'], 'money');
            $cards[] = $this->card('dead', 'Idle stock candidate value (BDT)', $totals['deadStockValue'], 'money');

            $charts[] = $this->groupChart(
                $rows,
                'movementStatus',
                'movement',
                'Movement classification'
            );
        }

        if (in_array($tab, ['overview', 'usage'])) {
            $charts[] = $this->chart(
                'usage_split',
                'Product usage in selected period',
                'pie',
                'label',
                [$this->series('value', 'Products')],
                [
                    ['label' => 'Used', 'value' => $rows->where('usageType', 'used')->count()],
                    ['label' => 'Unused', 'value' => $rows->where('usageType', 'unused')->count()],
                ]
            );
        }

        if (in_array($tab, ['overview', 'stock_level'])) {
            foreach ([
                'low_stock' => 'Low stock',
                'overstock' => 'Overstock',
                'out_of_stock' => 'No usable stock',
                'policy_incomplete' => 'Incomplete policy',
            ] as $k => $v) {
                $cards[] = $this->card($k, $v, $rows->where('stockStatus', $k)->count());
            }

            $charts[] = $this->groupChart(
                $rows,
                'stockStatus',
                'stock_levels',
                'Stock level classification'
            );
        }

        if (in_array($tab, ['overview', 'purchase'])) {
            $cards[] = $this->card('purchase', 'Mapped receipt value (BDT)', $totals['purchaseValue'], 'money');

            $cards[] = $this->card(
                'purchase_without_issue',
                'Purchased without issue',
                $rows->filter(fn ($r) => $r['purchaseQty'] > 0 && $r['issueQty'] <= 0)->count()
            );

            $charts[] = $this->ranking(
                $rows,
                $tab === 'purchase' ? $rankKey : 'purchaseValue',
                'purchase_top',
                'Highest purchase receipts'
            );

            $charts[] = $this->ranking(
                $rows,
                $tab === 'purchase' ? $rankKey : 'purchaseValue',
                'purchase_bottom',
                'Lowest positive purchase receipts',
                true
            );
        }

        if (
            $tab === 'purchase'
            && !$status
            && !$usageFilter
            && !$activityFilter
            && empty($this->f['categoryId'])
            && empty($this->f['subCategoryId'])
            && empty($this->f['productId'])
            && empty($this->f['unitId'])
            && ($this->f['group'] ?? 'all') === 'all'
        ) {
            // Known PO header columns only. Approved, not cancelled/rejected; never count orders as receipts.
            $po = DB::table('purchase_orders')
                ->when(!empty($this->f['companyId']), fn ($q) => $q->where('companyId', $this->f['companyId']))
                ->whereNull('deleted_at')
                ->whereNotNull('approvedAt')
                ->whereNotIn('status', ['cancelled', 'rejected'])
                ->where('poDate', '>=', $this->f['fromDate'])
                ->where('poDate', '<', Carbon::parse($this->f['toDate'])->addDay()->toDateString());

            if (!empty($this->f['sectorId'])) {
                $po->where('sectorId', $this->f['sectorId']);
            }

            $poCounts = (clone $po)
                ->selectRaw(
                    'COUNT(*) FILTER (WHERE "isFoc" IS TRUE) as foc,
                    COUNT(*) FILTER (WHERE "isFoc" IS FALSE) as regular,
                    COUNT(*) FILTER (WHERE "isFoc" IS NULL) as unknown'
                )
                ->first();

            $cards[] = $this->card('po_regular', 'Approved non-FOC PO headers', (int) $poCounts->regular);
            $cards[] = $this->card('po_foc', 'Approved FOC PO headers', (int) $poCounts->foc);
            $cards[] = $this->card('po_unknown', 'Unclassified PO headers', (int) $poCounts->unknown);

            $poData = [
                ['label' => 'Non-FOC', 'value' => (int) $poCounts->regular],
                ['label' => 'FOC', 'value' => (int) $poCounts->foc],
                ['label' => 'Unknown', 'value' => (int) $poCounts->unknown],
            ];

            $charts[] = $this->chart(
                'po_headers',
                'Approved PO headers by FOC flag (not receipts)',
                'pie',
                'label',
                [$this->series('value', 'PO documents')],
                $poData
            );
        }

        if (in_array($tab, ['overview', 'usage'])) {
            $charts[] = $this->ranking(
                $rows,
                $tab === 'usage' ? $rankKey : 'issueValue',
                'usage_top',
                'Most issued products'
            );

            $charts[] = $this->ranking(
                $rows,
                $tab === 'usage' ? $rankKey : 'issueValue',
                'usage_bottom',
                'Least issued products (positive rank metric)',
                true
            );
        }

        if (in_array($tab, ['overview', 'usage', 'purchase'])) {
            $q = $this->classified();

            if ($status || $usageFilter || $activityFilter) {
                $q->whereIntegerInRaw('m.productId', $rows->pluck('productId')->all());
            }

            $trend = $q
                ->selectRaw(
                    'TO_CHAR("transactionDate", \'YYYY-MM\') as month,
                    COALESCE(SUM("inQty"*"unitCost") FILTER (WHERE "movementClass"=\'purchase_receipt\'),0) as purchase,
                    COALESCE(SUM("outQty"*"unitCost") FILTER (WHERE "movementClass"=\'issue\'),0) as issue'
                )
                ->groupByRaw('1')
                ->orderBy('month')
                ->get();

            $charts[] = $this->chart(
                'trend',
                'Monthly mapped receipt vs gross issue (BDT)',
                'line',
                'month',
                [
                    $this->series('purchase', 'Receipt'),
                    $this->series('issue', 'Gross issue'),
                ],
                $trend
            );
        }

        if ($tab === 'overview') {
            $overviewStocks = $this->stocks();
            $overviewLedger = $this->classified();

            if ($usageFilter || $activityFilter || $status) {
                $ids = $rows->pluck('productId')->all();

                $overviewStocks->whereIntegerInRaw('s.productId', $ids);
                $overviewLedger->whereIntegerInRaw('m.productId', $ids);
            }

            $pool = (clone $overviewStocks)
                ->selectRaw('COALESCE(s."stockPool", \'unknown\') as label, COALESCE(SUM(s."totalValue"), 0) as value')
                ->groupByRaw('1')
                ->orderByDesc('value')
                ->get();

            $charts[] = $this->chart(
                'pools',
                'Stock value by recorded pool (BDT)',
                'pie',
                'label',
                [$this->series('value', 'Value')],
                $pool
            );

            $charts[] = $this->groupChart(
                $rows,
                'categoryId',
                'category',
                'Category investment (BDT)',
                'inventoryValue'
            );

            $cards[] = $this->card('expired', 'Expired stock value (BDT)', $totals['expiredValue'], 'money');

            $exp = (clone $overviewStocks)
                ->where('s.quantity', '>', 0)
                ->selectRaw(
                    'COUNT(*) FILTER (WHERE s."expiryDate"::date<CURRENT_DATE) as expired,
                    COUNT(*) FILTER (WHERE s."expiryDate"::date BETWEEN CURRENT_DATE AND CURRENT_DATE+30) as expiring,
                    COUNT(*) FILTER (WHERE p."hasExpiryTracking" IS TRUE AND s."expiryDate" IS NULL) as missing'
                )
                ->first();

            $cards[] = $this->card('expired_rows', 'Expired stock rows', (int) $exp->expired);
            $cards[] = $this->card('expiring_rows', 'Expiring within 30 days', (int) $exp->expiring);
            $cards[] = $this->card('missing_expiry', 'Missing required expiry', (int) $exp->missing);

            $flows[] = $this->postingFlow($overviewLedger);

            $flows[] = [
                'key' => 'stock_pool_flow',
                'title' => 'Current stock allocation by pool',
                'unit' => 'BDT',
                'links' => $pool->map(fn ($r) => [
                    'source' => 'Current inventory',
                    'target' => $r->label,
                    'value' => (float) $r->value,
                ])->values()->all(),
                'totalValue' => $pool->sum('value'),
            ];
        }

        if ($tab === 'aging') {
            $buckets = $rows->groupBy(fn ($r) => $r['inactiveDays'] === null
                ? 'Unknown'
                : match (true) {
                    $r['inactiveDays'] <= 30 => '0–30',
                    $r['inactiveDays'] <= 60 => '31–60',
                    $r['inactiveDays'] <= 90 => '61–90',
                    $r['inactiveDays'] <= 180 => '91–180',
                    default => '181+',
                });

            $charts[] = $this->chart(
                'aging',
                'Available pool value by idle days (BDT)',
                'bar',
                'label',
                [$this->series('value', 'Value')],
                $buckets->map(fn ($rs, $k) => [
                    'label' => $k,
                    'value' => $this->money($rs->sum('availableValue')),
                ])->values()
            );

            $charts[] = $this->ranking(
                $rows,
                'deadStockValue',
                'dead_top',
                'Largest idle-stock candidates (BDT)'
            );
        }

        if ($tab === 'classification') {
            $charts[] = $this->groupChart(
                $rows,
                'calculatedAbc',
                'abc',
                'ABC issue value (BDT)',
                'issueValue'
            );
        }

        $notes = [
            'Period metrics use posted ledger entries; stock balances and expiry are current as of ' . $this->today . '.',
            'Issue is operational deployment, not proof of consumption. Return/reversal totals are period postings in the selected scope; cross-sector returns may not match original issue sector.',
            'Purchase receipt mapping is provisional (purchase or GRN-linked receive). Includes possible FOC; paid/FOC receipt split and actual GRN completion need verification. PO header FOC counts, where shown, are separate and not product-level.',
            'Quantity fields use the recorded base-unit convention; no second conversion. Product stock policy is master-level; sector results require local policy review.',
        ];

        $notes[] = 'Product Usage filter: used means positive gross issue quantity in the selected period; unused means no positive gross issue quantity. Unused in stock additionally requires positive current available quantity. This is not a stock condition or proof of physical consumption.';

        $notes[] = 'Idle means positive good warehouse stock (including reserved) and no recorded nonzero ledger movement or latest warehouse marker in the selected period. Current stock is not historical stock. Missing ledger history and overwritten stock markers can hide activity; review imports. Purchase orders without stock receipt are not physical movement. Company scope groups products across sectors; select a sector for local idle stock.';

        $notes[] = 'Usage rank is based on positive gross issue value (BDT) across the full selected scope before status filtering; tied values share a rank. Zero-value products are unranked.';

        if ($tab === 'aging') {
            $notes[] = 'Inactivity age uses the latest recorded nonzero ledger movement or current warehouse stock movement/acquisition/creation date. Not FIFO age. Critical spares require manual review.';
        }

        if ($tab === 'classification') {
            $notes[] = 'ABC uses positive gross issue value, cumulative 80/95% thresholds; zero-value SKUs unclassified.';
        }

        if ($tab === 'stock_level') {
            $notes[] = 'Purchase gap uses recorded inbound fields only, not verified open PO/transfer balances. No automatic purchasing.';
        }

        return $this->result(
            $tab,
            $rows->take(self::DETAIL_LIMIT),
            $rows->count(),
            $cards,
            $charts,
            $flows,
            $totals,
            $notes
        );
    }

 private function byUnit(Collection $rows, array $keys): array
    {
        return $rows
            ->groupBy(
                fn ($r) => $r['unitId'] ?? ('unknown_product_' . $r['productId'])
            )
            ->map(function ($rs, $unit) use ($keys) {
                $a = ['unitId' => $unit];

                foreach ($keys as $k) {
                    $a[$k] = round($rs->sum($k), 4);
                }

                return $a;
            })
            ->values()
            ->all();
    }

    private function groupChart(
        Collection $rows,
        string $key,
        string $id,
        string $title,
        ?string $sum = null
    ): array {
        $d = $rows
            ->groupBy(fn ($r) => $r[$key] ?? 'Unknown')
            ->map(
                fn ($rs, $k) => [
                    'label' => (string) $k,
                    'value' => $sum
                        ? $this->money($rs->sum($sum))
                        : $rs->count(),
                ]
            )
            ->sortByDesc('value')
            ->values();

        return $this->chart(
            $id,
            $title,
            'bar',
            'label',
            [$this->series('value', $sum ? 'Value' : 'Products')],
            $d
        );
    }
    private function ranking(
        Collection $rows,
        string $key,
        string $id,
        string $title,
        bool $least = false
    ): array {
        $d = $rows
            ->filter(fn ($r) => $r[$key] > 0)
            ->sortBy($key, SORT_REGULAR, !$least)
            ->take(10)
            ->map(
                fn ($r) => [
                    'label' => $r['productName'] . ' [' . $r['productCode'] . ']',
                    'value' => round($r[$key], 4),
                ]
            )
            ->values();

        return $this->chart(
            $id,
            $title . ' — ' . $key,
            'horizontal',
            'label',
            [$this->series('value', $key)],
            $d
        );
    }

    private function postingFlow(Builder $q): array
    {
        $data = (clone $q)
            ->selectRaw(
                '"movementClass" as label,
                COALESCE(SUM("inQty" * "unitCost"), 0) as incoming,
                COALESCE(SUM("outQty" * "unitCost"), 0) as outgoing'
            )
            ->groupBy('movementClass')
            ->get();

        $links = [];

        foreach ($data as $r) {
            if ($r->incoming != 0) {
                $links[] = [
                    'source' => $r->label,
                    'target' => 'Recorded ledger',
                    'value' => (float) $r->incoming,
                ];
            }

            if ($r->outgoing != 0) {
                $links[] = [
                    'source' => 'Recorded ledger',
                    'target' => $r->label,
                    'value' => (float) $r->outgoing,
                ];
            }
        }

        return [
            'key' => 'posting_flow',
            'title' => 'Ledger posting flow (gross; includes internal legs)',
            'unit' => 'BDT',
            'links' => $links,
            'totalIn' => $data->sum('incoming'),
            'totalOut' => $data->sum('outgoing'),
        ];
    }

    private function movement(string $tab): array
    {
        $q = $this->classified($tab === 'movement');

        if ($tab === 'transfer') {
            $q->whereIn('movementClass', [
                'transfer_out',
                'transfer_in',
                'transfer_return_in',
            ]);
        }

        if (!empty($this->f['status'])) {
            $q->where('movementClass', $this->f['status']);
        }

        $count = (clone $q)->count();

        $total = (clone $q)
            ->selectRaw(
                'COALESCE(SUM("inQty" * "unitCost"), 0) as incoming,
                COALESCE(SUM("outQty" * "unitCost"), 0) as outgoing'
            )
            ->first();

        $groups = (clone $q)
            ->selectRaw(
                '"movementClass" as label,
                COUNT(*) as count,
                COALESCE(SUM("inQty" * "unitCost"), 0) as incoming,
                COALESCE(SUM("outQty" * "unitCost"), 0) as outgoing'
            )
            ->groupBy('movementClass')
            ->get();

        $units = (clone $q)
            ->selectRaw(
                '"baseUnitId" as "unitId",
                SUM("inQty") as "inQty",
                SUM("outQty") as "outQty"'
            )
            ->groupBy('baseUnitId')
            ->get()
            ->toArray();

        $rows = (clone $q)
            ->select(
                'id',
                'productId',
                'productCode',
                'productName',
                'companyId',
                'sectorId',
                'baseUnitId as unitId',
                'referenceNo',
                'transactionDate',
                'transactionType',
                'documentType',
                'documentId',
                'movementClass',
                'batchNo',
                'lotNo',
                'inQty',
                'outQty',
                'unitCost'
            )
            ->selectRaw(
                '"inQty" * "unitCost" as "inValue",
                "outQty" * "unitCost" as "outValue", '
                . 'CASE WHEN "movementClass" IN (\'production_issue_return\', \'repair_return\', \'opening_balance\') THEN "movementClass" ELSE (' 
                . InventoryMovementClassifier::displaySql() . ') END as "displayClass"'
            )
            ->orderByDesc('transactionDate')
            ->orderByDesc('id')
            ->limit(self::DETAIL_LIMIT)
            ->get()
            ->map(fn ($r) => (array) $r);

        $charts = [
            $this->chart(
                'classes',
                'Posting value by transaction class (BDT)',
                'bar',
                'label',
                [
                    $this->series('incoming', 'In'),
                    $this->series('outgoing', 'Out'),
                ],
                $groups
            ),
        ];

        $trend = (clone $q)
            ->selectRaw(
                'TO_CHAR("transactionDate", \'YYYY-MM\') as month,
                SUM("inQty" * "unitCost") as incoming,
                SUM("outQty" * "unitCost") as outgoing'
            )
            ->groupByRaw('1')
            ->orderBy('month')
            ->get();

        $charts[] = $this->chart(
            'movement_trend',
            'Monthly gross posting value (BDT)',
            'line',
            'month',
            [
                $this->series('incoming', 'In'),
                $this->series('outgoing', 'Out'),
            ],
            $trend
        );

        if ($tab === 'transfer') {
            $sector = (clone $q)
                ->selectRaw(
                    '"sectorId" as label,
                    SUM("inQty" * "unitCost") as incoming,
                    SUM("outQty" * "unitCost") as outgoing'
                )
                ->groupBy('sectorId')
                ->get();

            $charts[] = $this->chart(
                'sector',
                'Sector transfer postings (BDT)',
                'bar',
                'label',
                [
                    $this->series('incoming', 'Received / returned'),
                    $this->series('outgoing', 'Dispatched'),
                ],
                $sector
            );
        }

        $flows = [
            $this->postingFlow($q),
        ];

        if ($tab === 'transfer') {
            $routes = (clone $q)
                ->where('movementClass', 'transfer_out')
                ->join('stock_transfers as t', function ($j) {
                    $j->on('t.id', '=', 'm.documentId')
                        ->on('t.companyId', '=', 'm.companyId')
                        ->on('t.fromSectorId', '=', 'm.sectorId');
                })
                ->selectRaw(
                    't."fromSectorId" as source,
                    t."toSectorId" as target,
                    SUM(m."outQty" * m."unitCost") as value'
                )
                ->groupBy('t.fromSectorId', 't.toSectorId')
                ->orderByDesc('value')
                ->get();

            $flows[] = [
                'key' => 'transfer_routes',
                'title' => 'Actual dispatch value by source → destination (matched headers)',
                'unit' => 'BDT',
                'links' => $routes
                    ->map(
                        fn ($r) => [
                            'source' => 'Sector ' . $r->source,
                            'target' => 'Sector ' . $r->target,
                            'value' => (float) $r->value,
                        ]
                    )
                    ->values()
                    ->all(),
                'totalValue' => $routes->sum('value'),
            ];
        }

        return $this->result(
            $tab,
            $rows,
            $count,
            [
                $this->card('entries', 'Ledger entries', $count),
                $this->card(
                    'in',
                    'Gross in value (BDT)',
                    $this->money($total->incoming),
                    'money'
                ),
                $this->card(
                    'out',
                    'Gross out value (BDT)',
                    $this->money($total->outgoing),
                    'money'
                ),
                $this->card(
                    'unmapped',
                    'Unmapped entries',
                    (int) ($groups->firstWhere('label', 'unmapped')->count ?? 0)
                ),
            ],
            $charts,
            $flows,
            [
                'inValue' => $this->money($total->incoming),
                'outValue' => $this->money($total->outgoing),
                'byUnit' => $units,
            ],
            [
                'Gross movement includes both sides of internal postings; it is not net company stock flow or historical closing inventory.',
                'Transfer entries show actual ledger posting legs; unmatched dispatch/receipt reconciliation requires transfer-item schema.',
            ]
        );
    }
    private function stockDetails(string $tab): array
    {
        $expiryDays = (int) ($this->f['expiryDays'] ?? 30);

        $q = $this->stocks();

        $expirySql = "CASE
            WHEN s.\"expiryDate\" IS NULL THEN
                CASE
                    WHEN p.\"hasExpiryTracking\" IS TRUE THEN 'missing_expiry'
                    ELSE 'not_tracked'
                END
            WHEN s.\"expiryDate\"::date < CURRENT_DATE THEN 'expired'
            WHEN s.\"expiryDate\"::date <= CURRENT_DATE + {$expiryDays} THEN 'expiring'
            ELSE 'valid'
        END";

        $exceptionSql = <<<'SQL'
    CASE
        WHEN s.quantity < 0
            OR s."availableQty" < 0
            OR s."reservedQty" < 0
            THEN 'negative_stock'

        WHEN s."stockPool" IS NULL
            OR s."stockCondition" IS NULL
            OR (s."stockCondition" = 'used') IS DISTINCT FROM (s."stockPool" = 'in_custody')
            THEN 'invalid_pool'

        WHEN s."stockPool" = 'available'
            AND ABS(s.quantity - COALESCE(s."availableQty", 0) - COALESCE(s."reservedQty", 0)) > 0.0001
            THEN 'available_mismatch'

        WHEN s.quantity > 0
            AND p."hasExpiryTracking" IS TRUE
            AND s."expiryDate" IS NULL
            THEN 'missing_expiry'

        WHEN s.quantity > 0
            AND s."expiryDate"::date < CURRENT_DATE
            AND s."stockPool" = 'available'
            THEN 'expired_available'

        ELSE 'ok'
    END
    SQL;

        if ($tab === 'exceptions') {
            $ledgerNet = $this->ledger(false)
                ->whereNotNull('l.stockId')
                ->select(
                    'l.stockId',
                    'l.companyId',
                    'l.sectorId',
                    'l.productId'
                )
                ->selectRaw(
                    'SUM(COALESCE(l."inQty", 0) - COALESCE(l."outQty", 0)) as net'
                )
                ->groupBy(
                    'l.stockId',
                    'l.companyId',
                    'l.sectorId',
                    'l.productId'
                );

            $q->leftJoinSub($ledgerNet, 'ln', function ($j) {
                $j->on('ln.stockId', '=', 's.id')
                    ->on('ln.companyId', '=', 's.companyId')
                    ->on('ln.sectorId', '=', 's.sectorId')
                    ->on('ln.productId', '=', 's.productId');
            });

            $exceptionSql = str_replace(
                " ELSE 'ok' END",
                " WHEN s.quantity > 0 AND ln.net IS NULL THEN 'no_ledger_history'
                WHEN ln.net IS NOT NULL AND ABS(s.quantity - ln.net) > 0.0001 THEN 'ledger_net_gap'
                ELSE 'ok' END",
                $exceptionSql
            );
        }

        if ($tab === 'expiry') {
            $q->where('s.quantity', '>', 0)
                ->where(
                    fn ($x) => $x->whereNotNull('s.expiryDate')
                        ->orWhere('p.hasExpiryTracking', true)
                );
        }

        if ($tab === 'custody') {
            $q->where('s.quantity', '>', 0)
                ->where('s.stockPool', 'in_custody');
        }

        if ($tab === 'quarantine') {
            $q->where('s.quantity', '>', 0)
                ->whereRaw(
                    'LOWER(s."stockPool") ~ \'quarantine|repair|recheck|qc_failed|scrap|wastage\''
                );
        }

        $base = $q
            ->select(
                's.id',
                's.productId',
                's.companyId',
                's.sectorId',
                's.batchNo',
                's.lotNo',
                's.quantity',
                's.availableQty',
                's.reservedQty',
                's.unitCost',
                's.totalValue',
                's.bookValue',
                's.stockCondition',
                's.stockPool',
                's.expiryDate',
                's.manufactureDate',
                's.acquiredAt',
                's.lastMovementAt',
                'p.unitId',
                'p.productId as productCode'
            )
            ->selectRaw(
                $this->nameSql() . ' as "productName",
                s."expiryDate"::date - CURRENT_DATE as "daysToExpiry",
                ' . $expirySql . ' as "expiryStatus",
                ' . $exceptionSql . ' as "exceptionType"'
            );

        if ($tab === 'exceptions') {
            $base->selectRaw(
                'ln.net as "ledgerNetQty",
                CASE
                    WHEN ln.net IS NOT NULL THEN s.quantity - ln.net
                END as "ledgerDifference"'
            );
        }

        $d = DB::query()->fromSub($base, 'd');

        if ($tab === 'exceptions') {
            $d->where('exceptionType', '<>', 'ok');
        }

        $groupKey = match ($tab) {
            'expiry' => 'expiryStatus',
            'exceptions' => 'exceptionType',
            default => 'stockPool',
        };

        if (!empty($this->f['status'])) {
            $d->where($groupKey, $this->f['status']);
        }

        $count = (clone $d)->count();

        $total = (clone $d)
            ->selectRaw(
                'COALESCE(SUM("totalValue"), 0) as value,
                COALESCE(SUM("bookValue"), 0) as book'
            )
            ->first();

        $group = (clone $d)
            ->selectRaw(
                '"' . $groupKey . '" as label,
                COUNT(*) as count,
                SUM("totalValue") as value'
            )
            ->groupBy($groupKey)
            ->get();

        $byUnit = (clone $d)
            ->selectRaw(
                '"unitId",
                SUM(quantity) as quantity'
            )
            ->groupBy('unitId')
            ->get()
            ->toArray();

        $rows = (clone $d)
            ->orderByDesc('totalValue')
            ->orderBy('id')
            ->limit(self::DETAIL_LIMIT)
            ->get()
            ->map(fn ($r) => (array) $r);

        $cards = [
            $this->card('count', 'Stock rows', $count),
            $this->card(
                'value',
                'Recorded value (BDT)',
                $this->money($total->value),
                'money'
            ),
            $this->card(
                'book',
                'Book value (BDT)',
                $this->money($total->book),
                'money'
            ),
        ];

        foreach ($group as $r) {
            $cards[] = $this->card(
                'group_' . $r->label,
                str_replace('_', ' ', ucfirst($r->label)),
                (int) $r->count
            );
        }

        $charts = [
            $this->chart(
                'detail_count',
                'Stock rows by status / pool',
                'bar',
                'label',
                [$this->series('count', 'Rows')],
                $group
            ),
            $this->chart(
                'detail_value',
                'Recorded value by status / pool (BDT)',
                'bar',
                'label',
                [$this->series('value', 'Value')],
                $group
            ),
        ];

        $flows = [];

        if ($tab === 'quarantine' && empty($this->f['status'])) {
            // Decisions are period events, separate from the current held-stock rows.
            $decisions = $this->scope(
                DB::table('quarantine_items as qi')
                    ->join(
                        'quarantine_entries as qe',
                        'qe.id',
                        '=',
                        'qi.quarantineEntryId'
                    )
                    ->join('products as p', 'p.id', '=', 'qi.productId')
                    ->whereNull('qe.deleted_at')
                    ->whereNotNull('qi.decidedAt'),
                'qe'
            )
                ->where('qi.decidedAt', '>=', $this->f['fromDate'])
                ->where(
                    'qi.decidedAt',
                    '<',
                    Carbon::parse($this->f['toDate'])
                        ->addDay()
                        ->toDateString()
                )
                ->selectRaw(
                    'COALESCE(qi.decision::text, \'unknown\') as label,
                    COUNT(*) as value'
                )
                ->groupByRaw('1')
                ->orderByDesc('value')
                ->get();

            $charts[] = $this->chart(
                'decisions',
                'Quarantine item decisions in period (count)',
                'bar',
                'label',
                [$this->series('value', 'Decision lines')],
                $decisions
            );

            $cards[] = $this->card(
                'decisions',
                'Period quarantine decision lines',
                $decisions->sum('value')
            );

            $flows[] = [
                'key' => 'decision_flow',
                'title' => 'Quarantine decisions in selected period (not stock quantity)',
                'unit' => 'lines',
                'links' => $decisions
                    ->map(
                        fn ($r) => [
                            'source' => 'Quarantine decisions',
                            'target' => $r->label,
                            'value' => (int) $r->value,
                        ]
                    )
                    ->values()
                    ->all(),
                'totalValue' => $decisions->sum('value'),
            ];
        }

        $notes = [
            'Current stock snapshot as of ' . $this->today . '; period filters do not change the snapshot.',
            'Stock rows are batch/location/pool records, not distinct products.',
        ];

        if ($tab === 'exceptions') {
            $notes[] = 'One primary flag per stock row, in severity order. Ledger net gaps are diagnostic only: opening imports, adjustments outside the ledger or incomplete history can explain them. No physical count or serial completeness claim.';
        }

        if ($tab === 'custody') {
            $notes[] = 'Pool-level custody stock only. Holder assignment schema is required for employee/vehicle allocation.';
        }

        if ($tab === 'quarantine') {
            $notes[] = 'Table shows current held stock. Decision analytics count recorded decision lines in the period, not completed disposal or repair outcomes.';
        }

        return $this->result(
            $tab,
            $rows,
            $count,
            $cards,
            $charts,
            $flows,
            [
                'totalValue' => $this->money($total->value),
                'bookValue' => $this->money($total->book),
                'byUnit' => $byUnit,
            ],
            $notes
        );
    }
}
