<?php

namespace App\Services;

use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\Product;
use App\Models\QcFailedItem;
use App\Models\VendorReturn;
use Illuminate\Support\Facades\DB;

class StockLedgerService
{
    /** Transaction types that increase ledger inQty when quantity is positive. */
    private const IN_TYPES = [
    'receive', 'purchase', 'adjustment_in', 'return',
    'return_in', 'transfer_in', 'transfer_return_in', 'production_in',
    'grn_adjust_in', 'material_return',
    'qc_failed_in', 'vendor_return_replacement_in',
    'return_out_reversal',
    'quarantine_in', 'component_recovery_in', 'quarantine_release_in',
    'issue_used_in', 'issue_reversal_in',
    'recheck_in', 'recheck_out','sale_order','sale_return'
];

    /**
     * Pools that are held aside and are NOT part of Total Stock
     * (good + used). Regex, matched case-insensitively against stockPool.
     * Add another pool here (e.g. 'qc_failed') to move it out of the
     * ledger's Total Balance and into the held column as well.
     */
    public const HELD_POOL_PATTERN = 'quarantine|recheck';

    /** Repair pool (stockPool "in_repair"), tracked in its own column. */
    public const REPAIR_POOL_PATTERN = 'repair';

    /** Everything kept out of the ledger's Total Balance (good + used). */
    public const OUT_OF_TOTAL_POOL_PATTERN = 'quarantine|recheck|repair';

    /**
     * SQL condition: the ledger row (by alias) moved stock inside a
     * quarantine / recheck pool, resolved through the row's stockId.
     */
    public function heldRowCondition(string $ledgerAlias, string $pattern = self::HELD_POOL_PATTERN): string
    {
        $stocks = (new Stock())->getTable();

        return "EXISTS (SELECT 1 FROM \"{$stocks}\" hs WHERE hs.\"id\" = \"{$ledgerAlias}\".\"stockId\" "
            . "AND LOWER(hs.\"stockPool\") ~ '" . $pattern . "')";
    }

    /**
     * Live quarantine + recheck stock for a ledger row's product+sector.
     * Counterpart of presentStockSubquery() for the held pools.
     */
    public function heldStockSubquery(string $outerTable, string $pattern = self::HELD_POOL_PATTERN)
    {
        return Stock::query()
            ->selectRaw('COALESCE(SUM("quantity"), 0)')
            ->whereRaw('LOWER("stockPool") ~ \'' . $pattern . '\'')
            ->whereColumn('productId', $outerTable . '.productId')
            ->whereColumn('sectorId', $outerTable . '.sectorId');
    }

    /**
     * SQL condition: the ledger row (by alias) moved stock on a "used" stock
     * row — custody pool or stockCondition "used". Used stock is part of
     * Total Balance (good + used), so this only splits it, never excludes it.
     */
    public function usedRowCondition(string $ledgerAlias): string
    {
        $stocks = (new Stock())->getTable();

        return "EXISTS (SELECT 1 FROM \"{$stocks}\" us WHERE us.\"id\" = \"{$ledgerAlias}\".\"stockId\" "
            . "AND (us.\"stockPool\" = '" . Stock::POOL_IN_CUSTODY . "' OR us.\"stockCondition\" = 'used') "
            . "AND LOWER(us.\"stockPool\") !~ '" . self::OUT_OF_TOTAL_POOL_PATTERN . "')";
    }

    /**
     * Live used stock (custody + used-condition available rows) for a ledger
     * row's product+sector. Same rule as getStockBreakdown()['used'].
     */
    public function usedStockSubquery(string $outerTable)
    {
        return Stock::query()
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = ? THEN "availableQty" ELSE "quantity" END), 0)', [Stock::POOL_AVAILABLE])
            ->where(function ($q) {
                $q->where('stockPool', Stock::POOL_IN_CUSTODY)
                    ->orWhere(function ($q2) {
                        $q2->where('stockPool', Stock::POOL_AVAILABLE)
                            ->where('stockCondition', 'used');
                    });
            })
            ->whereColumn('productId', $outerTable . '.productId')
            ->whereColumn('sectorId', $outerTable . '.sectorId');
    }

    public function affectsLiveBalance(?string $stockPool): bool
    {
        return $stockPool === null || $stockPool === Stock::POOL_AVAILABLE;
    }

    public function resolveStockPool(array $data): string
    {
        if (! empty($data['stockPool'])) {
            return (string) $data['stockPool'];
        }

        if (! empty($data['stockId'])) {
            $pool = Stock::query()->whereKey($data['stockId'])->value('stockPool');

            if ($pool !== null) {
                return (string) $pool;
            }
        }

        return Stock::POOL_AVAILABLE;
    }

    public function resolveStockPoolForEntry(StockLedger $entry): string
    {
        if (! empty($entry->stockId)) {
            return $this->resolveStockPool(['stockId' => $entry->stockId]);
        }

        if (in_array($entry->transactionType, ['qc_failed_in', 'return_out_reversal'], true)) {
            return Stock::POOL_QC_FAILED;
        }

        if (
            $entry->transactionType === 'return_out'
            && $entry->documentType === VendorReturn::class
            && $entry->documentId
        ) {
            $vendorReturn = VendorReturn::query()->find($entry->documentId);

            if ($vendorReturn && (
                $vendorReturn->qcChunkLogId
                || QcFailedItem::query()->where('vendorReturnId', $vendorReturn->id)->exists()
            )) {
                return Stock::POOL_QC_FAILED;
            }
        }

        return Stock::POOL_AVAILABLE;
    }

    private function applyDateWindow($query, ?string $startDate = null, ?string $endDate = null)
    {
        if (!empty($startDate)) {
            $query->whereDate('transactionDate', '>=', $startDate);
        }

        if (!empty($endDate)) {
            $query->whereDate('transactionDate', '<=', $endDate);
        }

        return $query;
    }

    private function applySectorScope($query, array $filters)
    {
        if (array_key_exists('sectorIds', $filters) && is_array($filters['sectorIds'])) {
            if (count($filters['sectorIds']) === 0) {
                return $query->whereRaw('1 = 0');
            }

            return $query->whereIn('sectorId', $filters['sectorIds']);
        }

        if (!empty($filters['sectorId'])) {
            return $query->where('sectorId', $filters['sectorId']);
        }

        return $query;
    }

    // public function recordTransaction(array $data): StockLedger
    // {
    //     // Get previous balance
    //     $lastBalance = StockLedger::getLastBalance(
    //         $data['productId'],
    //         $data['sectorId']
    //     );

    //     // FIX: Ensure $lastBalance is treated as an array even if it returns a float or null
    //     $prevQty = is_array($lastBalance) ? ($lastBalance['balanceQty'] ?? 0) : 0;
    //     $prevValue = is_array($lastBalance) ? ($lastBalance['balanceValue'] ?? 0) : 0;

    //     $inQty = $data['quantity'] ?? 0; // Use 'quantity' from your PutawayService
    //     $outQty = 0;
    //     $unitCost = $data['unitCost'] ?? 0;

    //     // Calculate new balance
    //     $balanceQty = $prevQty + $inQty - $outQty;
        
    //     $totalCost = $inQty * $unitCost;
    //     $balanceValue = $prevValue + $totalCost;

    //     return StockLedger::create([
    //         'referenceNo' => $data['referenceNo'],
    //         'productId' => $data['productId'],
    //         'sectorId' => $data['sectorId'],
    //         'companyId' => $data['companyId'],
    //         'transactionDate' => $data['transactionDate'] ?? now(),
    //         'transactionType' => $data['transactionType'],
    //         'inQty' => $inQty,
    //         'outQty' => $outQty,
    //         'balanceQty' => $balanceQty,
    //         'unitCost' => $unitCost,
    //         'totalCost' => $totalCost,
    //         'balanceValue' => $balanceValue,
    //         'batchNo' => $data['batchNo'] ?? null,
    //         'lotNo' => $data['lotNo'] ?? null,
    //         'createdBy' => auth()->id(),
    //     ]);
    // }

//     public function recordTransaction(array $data): StockLedger
// {
//     $lastBalance = StockLedger::getLastBalance($data['productId'], $data['sectorId']);

//     $prevQty = is_array($lastBalance) ? ($lastBalance['balanceQty'] ?? 0) : 0;
//     $prevValue = is_array($lastBalance) ? ($lastBalance['balanceValue'] ?? 0) : 0;

//     $quantity = $data['quantity'] ?? 0;
//     $unitCost = $data['unitCost'] ?? 0;
    
//     $inTypes = ['receive', 'purchase', 'adjustment_in', 'return'];
    
//     if (in_array($data['transactionType'], $inTypes)) {
//         $inQty = $quantity;
//         $outQty = 0;
//     } else {
//         $inQty = 0;
//         $outQty = $quantity;
//     }

//     // Calculate new balance
//     $balanceQty = $prevQty + $inQty - $outQty;
    
//     $totalCost = $quantity * $unitCost; 
//     $balanceValue = ($inQty > 0) ? ($prevValue + $totalCost) : ($prevValue - $totalCost);

//     return StockLedger::create([
//             'referenceNo' => $data['referenceNo'],
//             'productId' => $data['productId'],
//             'sectorId' => $data['sectorId'],
//             'companyId' => $data['companyId'],
//             'transactionDate' => $data['transactionDate'] ?? now(),
//             'transactionType' => $data['transactionType'],
//             'inQty' => $inQty,
//             'outQty' => $outQty,
//             'balanceQty' => $balanceQty,
//             'unitCost' => $unitCost,
//             'totalCost' => $totalCost,
//             'balanceValue' => $balanceValue,
//             'batchNo' => $data['batchNo'] ?? null,
//             'lotNo' => $data['lotNo'] ?? null,
//             'createdBy' => auth()->id(),
//         ]);
// }


public function recordTransaction(array $data): StockLedger
{
    $lastLedger = StockLedger::query()
        ->where('productId', $data['productId'])
        ->where('sectorId', $data['sectorId'])
        ->latest('id')
        ->first();

    $prevQty = (float) ($lastLedger?->balanceQty ?? 0);
    $prevValue = (float) ($lastLedger?->balanceValue ?? 0);

    $explicitInQty = array_key_exists('inQty', $data) ? (float) $data['inQty'] : null;
    $explicitOutQty = array_key_exists('outQty', $data) ? (float) $data['outQty'] : null;
    
    $quantity = array_key_exists('quantity', $data)
        ? (float) $data['quantity']
        : max($explicitInQty ?? 0, $explicitOutQty ?? 0);
        
    $unitCost = $data['unitCost'] ?? 0;
    $stockPool = $this->resolveStockPool($data);
    $affectsLiveBalance = $this->affectsLiveBalance($stockPool);

    if ($explicitInQty !== null || $explicitOutQty !== null) {
        $inQty = $explicitInQty ?? 0;
        $outQty = $explicitOutQty ?? 0;
    } elseif (in_array($data['transactionType'], self::IN_TYPES, true)) {
        $inQty = $quantity;
        $outQty = 0;
    } else {
        $inQty = 0;
        $outQty = $quantity;
    }

    $totalCost = $quantity * $unitCost;

    if ($affectsLiveBalance) {
        $balanceQty = $prevQty + $inQty - $outQty;
        $balanceValue = ($inQty > 0) ? ($prevValue + $totalCost) : ($prevValue - $totalCost);
    } else {
        $balanceQty = $prevQty;
        $balanceValue = $prevValue;
    }

    return StockLedger::create([
        'referenceNo'     => $data['referenceNo'],
        'sourceKey'       => $data['sourceKey'] ?? null,
        'productId'       => $data['productId'],
        'sectorId'        => $data['sectorId'],
        'companyId'       => $data['companyId'],
        'stockId'         => $data['stockId'] ?? null,
        'transactionDate' => $data['transactionDate'] ?? now(),
        'transactionType' => $data['transactionType'],
        'inQty'           => $inQty,
        'outQty'          => $outQty,
        'balanceQty'      => $balanceQty,
        'unitCost'        => $unitCost,
        'totalCost'       => $totalCost,
        'balanceValue'    => $balanceValue,
        'batchNo'         => $data['batchNo'] ?? null,
        'lotNo'           => $data['lotNo'] ?? null,
        'serialNo'        => $data['serialNo'] ?? null,
        'documentType'    => $data['documentType'] ?? null,
        'documentId'      => $data['documentId'] ?? null,
        'vendorId'        => $data['vendorId'] ?? null,
        'customerId'      => $data['customerId'] ?? null,
        'projectId'       => $data['projectId'] ?? null,
        'departmentId'    => $data['departmentId'] ?? null,
        'remarks'         => $data['remarks'] ?? null,
        'createdBy'       => $data['createdBy'] ?? auth()->id(),
    ]);
}
    /**
     * Get ledger entries by product
     */
    public function getByProduct(int $productId, array $filters = [])
    {
        $query = StockLedger::with([
            'sector', 
            'vendor', 
            'customer', 
            'department', 
            'project'
        ])->where('productId', $productId);

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        // Apply filters
        $this->applySectorScope($query, $filters);

        if (!empty($filters['transactionType'])) {
            $query->where('transactionType', $filters['transactionType']);
        }

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        if (!empty($filters['batchNo'])) {
            $query->where('batchNo', $filters['batchNo']);
        }

        if (!empty($filters['documentType']) && !empty($filters['documentId'])) {
            $query->where('documentType', $filters['documentType'])
                  ->where('documentId', $filters['documentId']);
        }

        return $query->orderBy('transactionDate', 'desc')
                    ->orderBy('id', 'desc')
                    ->get();
    }

    /**
     * Get ledger entries by sector
     */
    public function getBySector(int $sectorId, array $filters = [])
    {
        $query = StockLedger::with(['product','sector'])
            ->where('sectorId', $sectorId);

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        // Apply filters
        if (!empty($filters['productId'])) {
            $query->where('productId', $filters['productId']);
        }

        if (!empty($filters['transactionType'])) {
            $query->where('transactionType', $filters['transactionType']);
        }

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        return $query->orderBy('transactionDate', 'desc')
                    ->orderBy('id', 'desc')
                    ->get();
    }

    /**
     * Get daily movement summary
     */
    public function getDailyMovements(array $filters = [])
    {
        $query = StockLedger::query();

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        $this->applySectorScope($query, $filters);

        if (!empty($filters['transactionType'])) {
            $query->where('transactionType', $filters['transactionType']);
        }

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        return $query->select(
                'transactionDate',
                'transactionType',
                DB::raw('COUNT(*) as transaction_count'),
            DB::raw('SUM("inQty") as total_in'),
            DB::raw('SUM("outQty") as total_out'),
            DB::raw('SUM("totalCost") as total_value')
            )
            ->groupBy('transactionDate', 'transactionType')
            ->orderBy('transactionDate', 'desc')
            ->get();
    }

    /**
     * Get movement report by transaction type
     */
    public function getMovementByType(array $filters = [])
    {
        $query = StockLedger::query();

        $this->applySectorScope($query, $filters);

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        return $query->select(
                'transactionType',
                DB::raw('COUNT(*) as transaction_count'),
                DB::raw('SUM("inQty") as total_in'),
                DB::raw('SUM("outQty") as total_out'),
                DB::raw('SUM(CASE WHEN "inQty" > 0 THEN "totalCost" ELSE 0 END) as total_in_value'),
                DB::raw('SUM(CASE WHEN "outQty" > 0 THEN "totalCost" ELSE 0 END) as total_out_value')
            )
            ->groupBy('transactionType')
            ->get();
    }

    /**
     * Get stock movement history for a specific document
     */
    public function getByDocument(string $documentType, int $documentId, array $filters = [])
    {
        $query = StockLedger::with(['product', 'sector'])
            ->where('documentType', $documentType)
            ->where('documentId', $documentId)
            ->orderBy('id');

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        return $query->get();
    }

    /**
     * Present stock for a ledger row's product+sector, same rule as the Current
     * Stock page's Total Stock: good stock (available pool, availableQty) plus
     * stock held in custody. Quarantine / repair / QC-failed / warranty-hold
     * pools are separate tabs there and are not part of that total.
     * Built through Eloquent so soft deletes / global scopes on Stock apply.
     */
    public function presentStockSubquery(string $outerTable)
    {
        return Stock::query()
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = ? THEN "availableQty" ELSE "quantity" END), 0)', [Stock::POOL_AVAILABLE])
            ->whereIn('stockPool', [Stock::POOL_AVAILABLE, Stock::POOL_IN_CUSTODY])
            ->whereColumn('productId', $outerTable . '.productId')
            ->whereColumn('sectorId', $outerTable . '.sectorId');
    }

    /**
     * Stock breakdown for ONE product + sector (side rail on the Stock Ledger).
     *
     * total      = presentStockSubquery() rule (available availableQty + custody),
     *              i.e. exactly the table's Stock Balance.
     * used       = custody stock + available-pool rows whose stockCondition is "used".
     * good       = total - used, so good + used always equals total.
     * quarantine / recheck = separate pools, NOT part of total (same as the
     *              Current Stock page, where they are separate tabs).
     */
    public function getStockBreakdown(int $productId, int $sectorId): array
    {
        $available = Stock::POOL_AVAILABLE;
        $custody = Stock::POOL_IN_CUSTODY;
        $hasCondition = \Illuminate\Support\Facades\Schema::hasColumn((new Stock())->getTable(), 'stockCondition');

        $usedAvailableSql = $hasCondition
            ? 'COALESCE(SUM("availableQty") FILTER (WHERE "stockPool" = ? AND "stockCondition" = \'used\'), 0)'
            : '0';
        $bindings = $hasCondition ? [$available] : [];

        $row = Stock::query()
            ->where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->selectRaw('COALESCE(SUM(CASE WHEN "stockPool" = ? THEN "availableQty" ELSE "quantity" END) FILTER (WHERE "stockPool" IN (?, ?)), 0) AS total', [$available, $available, $custody])
            ->selectRaw('COALESCE(SUM("quantity") FILTER (WHERE "stockPool" = ?), 0) AS custody', [$custody])
            ->selectRaw($usedAvailableSql . ' AS used_available', $bindings)
            ->selectRaw('COALESCE(SUM("quantity") FILTER (WHERE LOWER("stockPool") LIKE \'%quarantine%\'), 0) AS quarantine')
            ->selectRaw('COALESCE(SUM("quantity") FILTER (WHERE LOWER("stockPool") LIKE \'%recheck%\'), 0) AS recheck')
            ->selectRaw('COALESCE(SUM("quantity") FILTER (WHERE LOWER("stockPool") LIKE \'%repair%\'), 0) AS repair')
            ->first();

        $total = (float) ($row->total ?? 0);
        $used = min($total, (float) ($row->custody ?? 0) + (float) ($row->used_available ?? 0));

        return [
            'total' => $total,
            'good' => $total - $used,
            'used' => $used,
            'quarantine' => (float) ($row->quarantine ?? 0),
            'recheck' => (float) ($row->recheck ?? 0),
            'repair' => (float) ($row->repair ?? 0),
        ];
    }

    /**
     * Dynamically compute the opening balance as of (before) a given date.
     *
     * Deliberately does NOT read the stored balanceQty/balanceValue columns
     * — those are gated by affectsLiveBalance() and only update for
     * available-pool transactions, so an internal move (quarantine,
     * custody) leaves them frozen even though real inQty/outQty happened.
     * That's fine for whatever "available balance" those columns exist
     * for, but it means they can't be trusted as a true physical total.
     *
     * Instead this sums every inQty/outQty ever posted, unconditionally.
     * Since every physical stock change is logged as an inQty or outQty
     * somewhere, this sum can't drift from real stock the way the gated
     * columns can — internal pool-to-pool moves still net to zero here
     * (an outQty on one row is matched by an inQty on another), while
     * genuine stock-affecting events (GRN, issue, transfer, wastage...)
     * still move the total correctly.
     *
     * Grouped by productId so balanceValue (currency) always sums
     * meaningfully; balanceQty only sums meaningfully when every group
     * shares one product (one unit of measure) — otherwise the caller
     * gets an explicit `mixedProducts` flag instead of a misleadingly
     * precise mixed-unit number.
     */
    public function getOpeningBalance(
        ?int $productId,
        ?int $sectorId,
        ?array $sectorIds,
        string $beforeDate,
        ?int $companyId = null
    ): array {
        if ($sectorId === null && is_array($sectorIds) && count($sectorIds) === 0) {
            return [
                'balanceQty' => 0.0,
                'balanceValue' => 0.0,
                'asOf' => $beforeDate,
                'mixedProducts' => false,
                'heldBalanceQty' => 0.0,
                'repairBalanceQty' => 0.0,
            ];
        }

        // Per product+sector: net movement before the cutoff, plus the
        // implied opening (present stock minus all ledger movement), so the
        // opening balance at the cutoff is a real balance, not "ledger from 0".

        $outOfTotal = $this->heldRowCondition('stock_ledgers_scope', self::OUT_OF_TOTAL_POOL_PATTERN);
        $held = $this->heldRowCondition('stock_ledgers_scope');
        $repair = $this->heldRowCondition('stock_ledgers_scope', self::REPAIR_POOL_PATTERN);

        $pairs = StockLedger::query()
            ->when($companyId !== null, fn ($q) => $q->where('companyId', $companyId))
            ->when($productId !== null, fn ($q) => $q->where('productId', $productId))
            ->when($sectorId !== null, fn ($q) => $q->where('sectorId', $sectorId))
            ->when($sectorId === null && is_array($sectorIds), fn ($q) => $q->whereIn('sectorId', $sectorIds))
            ->select('productId', 'sectorId')
            // Total Stock figures: quarantine / recheck / repair rows are excluded.
            ->selectRaw("SUM(CASE WHEN {$outOfTotal} THEN 0 ELSE \"inQty\" - \"outQty\" END) as \"totalNet\"")
            ->selectRaw("SUM(CASE WHEN {$outOfTotal} THEN 0 WHEN \"transactionDate\" < ? THEN \"inQty\" - \"outQty\" ELSE 0 END) as \"beforeNet\"", [$beforeDate])
            ->selectRaw("SUM(CASE WHEN {$outOfTotal} THEN 0 WHEN \"transactionDate\" < ? THEN (CASE WHEN \"inQty\" > 0 THEN \"totalCost\" ELSE -\"totalCost\" END) ELSE 0 END) as \"beforeValue\"", [$beforeDate])
            // Quarantine / recheck figures, tracked on their own.
            ->selectRaw("SUM(CASE WHEN {$held} THEN \"inQty\" - \"outQty\" ELSE 0 END) as \"heldTotalNet\"")
            ->selectRaw("SUM(CASE WHEN {$held} AND \"transactionDate\" < ? THEN \"inQty\" - \"outQty\" ELSE 0 END) as \"heldBeforeNet\"", [$beforeDate])
            // Repair figures, tracked on their own.
            ->selectRaw("SUM(CASE WHEN {$repair} THEN \"inQty\" - \"outQty\" ELSE 0 END) as \"repairTotalNet\"")
            ->selectRaw("SUM(CASE WHEN {$repair} AND \"transactionDate\" < ? THEN \"inQty\" - \"outQty\" ELSE 0 END) as \"repairBeforeNet\"", [$beforeDate])
            ->selectSub($this->presentStockSubquery('stock_ledgers_scope'), 'live')
            ->selectSub($this->heldStockSubquery('stock_ledgers_scope'), 'liveHeld')
            ->selectSub($this->heldStockSubquery('stock_ledgers_scope', self::REPAIR_POOL_PATTERN), 'liveRepair')
            ->from((new StockLedger())->getTable() . ' as stock_ledgers_scope')
            ->groupBy('productId', 'sectorId')
            ->get();

        $balanceQty = 0.0;
        $heldBalanceQty = 0.0;
        $repairBalanceQty = 0.0;
        foreach ($pairs as $pair) {
            $balanceQty += ((float) $pair->live - (float) $pair->totalNet) + (float) $pair->beforeNet;
            $heldBalanceQty += ((float) $pair->liveHeld - (float) $pair->heldTotalNet) + (float) $pair->heldBeforeNet;
            $repairBalanceQty += ((float) $pair->liveRepair - (float) $pair->repairTotalNet) + (float) $pair->repairBeforeNet;
        }

        return [
            'balanceQty' => $balanceQty,
            'balanceValue' => (float) $pairs->sum('beforeValue'),
            // Ledger in-out before the cutoff / all-time, for the scope, so the
            // frontend can apply: opening = stock - netTotal + netBefore.
            'netBefore' => (float) $pairs->sum('beforeNet'),
            'netTotal' => (float) $pairs->sum('totalNet'),
            // Quarantine / recheck opening: same formula on the held pools.
            'heldBalanceQty' => $heldBalanceQty,
            'heldNetBefore' => (float) $pairs->sum('heldBeforeNet'),
            'heldNetTotal' => (float) $pairs->sum('heldTotalNet'),
            // Repair opening: same formula on the repair pool.
            'repairBalanceQty' => $repairBalanceQty,
            'repairNetBefore' => (float) $pairs->sum('repairBeforeNet'),
            'repairNetTotal' => (float) $pairs->sum('repairTotalNet'),
            'asOf' => $beforeDate,
            'mixedProducts' => $productId === null && $pairs->pluck('productId')->unique()->count() > 1,
        ];
    }

    /**
     * Recalculate running live-stock balances for a product/sector pair.
     */
    public function recalculateBalances(int $productId, int $sectorId): bool
    {
        return DB::transaction(function () use ($productId, $sectorId) {
            $entries = StockLedger::query()
                ->where('productId', $productId)
                ->where('sectorId', $sectorId)
                ->orderBy('id')
                ->get();

            $balanceQty = 0.0;
            $balanceValue = 0.0;

            foreach ($entries as $entry) {
                $movementQty = max((float) $entry->inQty, (float) $entry->outQty);

                if (in_array($entry->transactionType, self::IN_TYPES, true)) {
                    $inQty = $movementQty;
                    $outQty = 0.0;
                } else {
                    $inQty = 0.0;
                    $outQty = $movementQty;
                }

                $stockPool = $this->resolveStockPoolForEntry($entry);
                $affectsLiveBalance = $this->affectsLiveBalance($stockPool);
                $totalCost = $movementQty * (float) $entry->unitCost;

                if ($affectsLiveBalance) {
                    $balanceQty += $inQty - $outQty;
                    $balanceValue += $inQty > 0 ? $totalCost : -$totalCost;
                }

                $entry->update([
                    'inQty' => $inQty,
                    'outQty' => $outQty,
                    'totalCost' => $totalCost,
                    'balanceQty' => $balanceQty,
                    'balanceValue' => $balanceValue,
                ]);
            }

            return true;
        });
    }

    /**
     * Recalculate live-stock balances for every product/sector pair in the ledger.
     */
    public function recalculateAllBalances(): int
    {
        $pairs = StockLedger::query()
            ->select('productId', 'sectorId')
            ->distinct()
            ->orderBy('productId')
            ->orderBy('sectorId')
            ->get();

        foreach ($pairs as $pair) {
            $this->recalculateBalances((int) $pair->productId, (int) $pair->sectorId);
        }

        return $pairs->count();
    }

    /**
     * Get stock turnover analysis
     */
    public function getStockTurnover(int $productId, string $startDate, string $endDate)
    {
        $movements = StockLedger::where('productId', $productId)
            ->whereBetween('transactionDate', [$startDate, $endDate])
            ->get();

        $totalIssued = $movements->where('transactionType', 'issue')
            ->sum('outQty');

        $avgStock = StockLedger::where('productId', $productId)
            ->whereBetween('transactionDate', [$startDate, $endDate])
            ->avg('balanceQty');

        $turnoverRatio = $avgStock > 0 ? $totalIssued / $avgStock : 0;
        $daysInPeriod = (strtotime($endDate) - strtotime($startDate)) / 86400;
        $daysCover = $turnoverRatio > 0 ? $daysInPeriod / $turnoverRatio : 0;

        return [
            'totalIssued' => $totalIssued,
            'averageStock' => $avgStock,
            'turnoverRatio' => round($turnoverRatio, 2),
            'daysCover' => round($daysCover, 0),
            'periodDays' => $daysInPeriod,
        ];
    }

    /**
     * Get top products by movement
     */
    public function getTopProducts(array $filters = [], int $limit = 10)
    {
        $query = StockLedger::with('product');

        $this->applySectorScope($query, $filters);

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        if (!empty($filters['transactionType'])) {
            $query->where('transactionType', $filters['transactionType']);
        }

        return $query->select(
                'productId',
                DB::raw('SUM("inQty") as total_in'),
                DB::raw('SUM("outQty") as total_out'),
                DB::raw('SUM("inQty" + "outQty") as total_movement'),
                DB::raw('COUNT(*) as transaction_count')
            )
            ->groupBy('productId')
            ->orderBy('total_movement', 'desc')
            ->limit($limit)
            ->get();
    }

    /**
     * Export ledger data
     */
    public function exportLedger(array $filters = [])
    {
        $query = StockLedger::with([
            'product', 
            'sector', 
            'vendor', 
            'customer', 
            'department', 
            'project',
            'creator'
        ]);

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        // Apply all filters
        if (!empty($filters['productId'])) {
            $query->where('productId', $filters['productId']);
        }

        $this->applySectorScope($query, $filters);

        if (!empty($filters['transactionType'])) {
            $query->where('transactionType', $filters['transactionType']);
        }

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        return $query->orderBy('transactionDate', 'desc')
                    ->orderBy('id', 'desc')
                    ->get()
                    ->map(function ($entry) {
                        return [
                            'Date' => $entry->transactionDate->format('Y-m-d'),
                            'Reference No' => $entry->referenceNo,
                            'Product' => $entry->product->productName ?? $entry->product->name ?? '',
                            'Product Code' => $entry->product->productId ?? $entry->product->sku ?? '',
                            'sector' => $entry->sector->name ?? '',
                            // 'Bin' => $entry->bin->code ?? '',
                            'Transaction Type' => ucwords(str_replace('_', ' ', $entry->transactionType)),
                            'In Qty' => $entry->inQty,
                            'Out Qty' => $entry->outQty,
                            'Balance' => $entry->balanceQty,
                            'Unit Cost' => $entry->unitCost,
                            'Total Cost' => $entry->totalCost,
                            'Balance Value' => $entry->balanceValue,
                            'Batch No' => $entry->batchNo ?? '',
                            'Lot No' => $entry->lotNo ?? '',
                            'Remarks' => $entry->remarks ?? '',
                        ];
                    });
    }
}