<?php

namespace App\Console\Commands;

use App\Jobs\RefreshScmStockMaterializedViewsJob;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Services\StockLedgerService;
use App\Services\StockService;
use App\Services\StockValuationService;
use App\Support\SectorStockSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Retire a duplicate product created by the transport/Family import before the
 * normalized/prefix name matcher existed.
 *
 * The command zeroes the duplicate's good stock through the same sync/ledger
 * path as the importer, posts one compensating adjustment_out row, soft-deletes
 * its stock rows and product, and leaves the master product untouched. The
 * master is then set to the sheet value by a normal import --force run.
 *
 * Guards: the duplicate must be a code-less live product from the same company
 * as the master, its normalized name must prefix-match the master, all of its
 * stock must be good/available or used/in_custody in the target sector, no
 * reservations/open documents/custody may reference it, and its good rows must
 * still carry the import's lastMovementType marker.
 */
class RetireTransportFamilyDuplicate extends Command
{
    protected $signature = 'scm:retire-transport-family-duplicate
                            {duplicate : Live duplicate product id created by the import}
                            {master : Live master product id to keep}
                            {--sector=3 : Sector id whose duplicate stock is retired}
                            {--user-id= : Attribution user id; defaults to the first live user}
                            {--dry-run : Report the plan without writing}';

    protected $description = 'Retire a duplicate transport/Family product and post a compensating stock-ledger adjustment';

    public function handle(
        StockService $stockService,
        SectorStockSyncService $syncService,
        StockLedgerService $ledgerService,
        StockValuationService $valuationService,
    ): int {
        $duplicate = Product::query()->find((int) $this->argument('duplicate'));
        $master = Product::query()->find((int) $this->argument('master'));
        $sector = Sector::query()->find((int) $this->option('sector'));

        if (! $duplicate instanceof Product || ! $master instanceof Product || ! $sector instanceof Sector) {
            $this->error('Duplicate product, master product and sector must all be live rows.');
            $this->line('duplicate='.($duplicate?->id ?? 'missing').' master='.($master?->id ?? 'missing').' sector='.($sector?->id ?? 'missing'));

            return self::FAILURE;
        }

        if ((int) $duplicate->id === (int) $master->id) {
            $this->error('Duplicate and master must be different products.');

            return self::FAILURE;
        }

        if ((int) $duplicate->companyId !== (int) $master->companyId) {
            $this->error('Duplicate and master belong to different companies.');

            return self::FAILURE;
        }

        if ($sector->companyId !== null && (int) $sector->companyId !== (int) $duplicate->companyId) {
            $this->error('The sector belongs to a different company.');

            return self::FAILURE;
        }

        if (trim((string) ($duplicate->oldProductId ?? '')) !== '') {
            $this->error('The duplicate still has an oldProductId; this command only retires code-less import-created products.');

            return self::FAILURE;
        }

        $duplicateKey = $this->normalizeName((string) $duplicate->productName);
        $masterKey = $this->normalizeName((string) $master->productName);
        if (
            strlen($duplicateKey) < 8
            || (! str_starts_with($masterKey, $duplicateKey) && ! str_starts_with($duplicateKey, $masterKey))
        ) {
            $this->error(sprintf(
                'Names do not prefix-match after normalization: duplicate "%s" vs master "%s".',
                $duplicate->productName,
                $master->productName
            ));

            return self::FAILURE;
        }

        $userId = $this->option('user-id') !== null && trim((string) $this->option('user-id')) !== ''
            ? (int) $this->option('user-id')
            : (int) (DB::table('users')->orderBy('id')->value('id') ?? 0);

        if ($userId <= 0) {
            $this->error('No user is available for ledger attribution.');

            return self::FAILURE;
        }

        $allStock = Stock::query()
            ->where('productId', (int) $duplicate->id)
            ->get();

        $outside = $allStock->filter(function (Stock $stock) use ($sector): bool {
            $inTargetSector = (int) $stock->sectorId === (int) $sector->id;
            $validStatus = ((string) $stock->stockCondition === Stock::CONDITION_GOOD && (string) $stock->stockPool === Stock::POOL_AVAILABLE)
                || ((string) $stock->stockCondition === Stock::CONDITION_USED && (string) $stock->stockPool === Stock::POOL_IN_CUSTODY);

            return ! $inTargetSector || ! $validStatus;
        });

        if ($outside->isNotEmpty()) {
            $this->error(sprintf(
                'The duplicate has %d live stock row(s) outside the target sector or outside good/available + used/in_custody.',
                $outside->count()
            ));

            return self::FAILURE;
        }

        $good = $allStock
            ->filter(static fn (Stock $stock): bool => (string) $stock->stockCondition === Stock::CONDITION_GOOD)
            ->values();
        $used = $allStock
            ->filter(static fn (Stock $stock): bool => (string) $stock->stockCondition === Stock::CONDITION_USED)
            ->values();

        $blockers = $this->guard($duplicate, $sector, $good, $used, $allStock);
        if ($blockers !== []) {
            $this->error('Refusing to retire the duplicate:');
            foreach ($blockers as $blocker) {
                $this->error('  - '.$blocker);
            }

            return self::FAILURE;
        }

        $totalGood = round($good->sum(static fn (Stock $stock): float => (float) $stock->quantity), 4);

        $this->table(['field', 'value'], [
            ['duplicate', '#'.$duplicate->id.' "'.$duplicate->productName.'"'],
            ['master', '#'.$master->id.' "'.$master->productName.'"'],
            ['sector', '#'.$sector->id.' "'.$sector->name.'"'],
            ['good stock to retire', $this->formatQty($totalGood)],
            ['good rows', (string) $good->count()],
            ['used rows (zero only)', (string) $used->count()],
            ['compensating ledger row', $totalGood > 0.0001 ? 'adjustment_out '.$this->formatQty($totalGood) : 'none'],
        ]);

        if ((bool) $this->option('dry-run')) {
            $this->info('Dry run: no writes');

            return self::SUCCESS;
        }

        try {
            DB::transaction(function () use (
                $duplicate,
                $master,
                $sector,
                $userId,
                $stockService,
                $syncService,
                $ledgerService,
                $valuationService
            ): void {
                DB::statement("SELECT pg_advisory_xact_lock(hashtext('scm_retire_transport_family_duplicate'))");

                $lockedStock = Stock::query()
                    ->where('productId', (int) $duplicate->id)
                    ->where('sectorId', (int) $sector->id)
                    ->lockForUpdate()
                    ->get();

                $lockedGood = $lockedStock
                    ->filter(static fn (Stock $stock): bool => (string) $stock->stockCondition === Stock::CONDITION_GOOD)
                    ->values();
                $lockedUsed = $lockedStock
                    ->filter(static fn (Stock $stock): bool => (string) $stock->stockCondition === Stock::CONDITION_USED)
                    ->values();

                $lockedBlockers = $this->guard($duplicate, $sector, $lockedGood, $lockedUsed, $lockedStock);
                if ($lockedBlockers !== []) {
                    throw new \RuntimeException('Retirement guard failed under lock: '.implode(' ', $lockedBlockers));
                }

                $lockedTotal = round($lockedGood->sum(static fn (Stock $stock): float => (float) $stock->quantity), 4);
                $lockedCanonical = $lockedGood->first(
                    fn (Stock $stock): bool => $this->isBlank($stock->batchNo) && $this->isBlank($stock->lotNo)
                ) ?? $lockedGood->first();

                foreach ($lockedGood as $stock) {
                    /** @var Stock $stock */
                    $syncService->syncGoodOnly(
                        $stockService,
                        $duplicate,
                        $sector,
                        (int) $duplicate->companyId,
                        0.0,
                        'transport_family_duplicate_retired',
                        $stock->batchNo,
                        $stock->lotNo,
                        null
                    );
                }

                if ($lockedTotal > 0.0001) {
                    $cleanupHash = hash('sha256', 'retire:'.$duplicate->id.':'.$sector->id);

                    $ledgerService->recordTransaction([
                        'referenceNo' => 'TFR-'.(int) $duplicate->id.'-'.(int) $sector->id,
                        'sourceKey' => 'transport_family_stock_cleanup:'.$cleanupHash.':'.(int) $sector->id.':'.(int) $duplicate->id,
                        'productId' => (int) $duplicate->id,
                        'sectorId' => (int) $sector->id,
                        'companyId' => (int) $duplicate->companyId,
                        'stockId' => $lockedCanonical instanceof Stock ? (int) $lockedCanonical->id : null,
                        'transactionDate' => now(),
                        'transactionType' => 'adjustment_out',
                        'inQty' => 0.0,
                        'outQty' => $lockedTotal,
                        'unitCost' => (float) ($lockedCanonical?->unitCost ?? $duplicate->basePrice ?? 0),
                        'stockPool' => Stock::POOL_AVAILABLE,
                        'documentType' => 'TransportFamilyStockDuplicateRetirement',
                        'remarks' => sprintf(
                            'Retired duplicate product #%d "%s" in favour of master #%d "%s"; good stock %s -> 0.',
                            (int) $duplicate->id,
                            (string) $duplicate->productName,
                            (int) $master->id,
                            (string) $master->productName,
                            $this->formatQty($lockedTotal)
                        ),
                        'createdBy' => $userId,
                    ]);
                }

                $remaining = Stock::query()
                    ->where('productId', (int) $duplicate->id)
                    ->where('sectorId', (int) $sector->id)
                    ->get();

                foreach ($remaining as $stock) {
                    /** @var Stock $stock */
                    $stock->quantity = 0.0;
                    $stock->reservedQty = 0.0;
                    $stock->availableQty = 0.0;
                    $stock->totalValue = 0.0;
                    $stock->bookValue = 0.0;
                    $stock->lastMovementType = 'transport_family_duplicate_retired';
                    $stock->lastMovementAt = now();
                    $stock->save();
                    $stock->delete();
                }

                $valuationService->calculateValuation(
                    (int) $duplicate->id,
                    (int) $sector->id,
                    'weighted_average',
                    now()->toDateString()
                );

                $duplicate->delete();
            });
        } catch (Throwable $exception) {
            $this->error('Retirement failed: '.$exception->getMessage());
            Log::error('Transport/Family duplicate retirement failed', [
                'duplicate' => (int) $duplicate->id,
                'master' => (int) $this->argument('master'),
                'sector' => (int) $sector->id,
                'error' => $exception->getMessage(),
            ]);

            return self::FAILURE;
        }

        Cache::flush();

        if (DB::transactionLevel() === 0) {
            try {
                RefreshScmStockMaterializedViewsJob::dispatchSync();
            } catch (Throwable $exception) {
                Log::warning('Transport/Family duplicate retirement: materialized view refresh failed.', [
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        Log::info('Transport/Family duplicate product retired', [
            'duplicate' => (int) $duplicate->id,
            'master' => (int) $this->argument('master'),
            'sector' => (int) $sector->id,
            'good_retired' => $totalGood,
        ]);

        $this->info(sprintf(
            'Retired duplicate #%d "%s"; master #%d remains for the import --force run.',
            (int) $duplicate->id,
            (string) $duplicate->productName,
            (int) $this->argument('master')
        ));

        return self::SUCCESS;
    }

    /**
     * @param  \Illuminate\Support\Collection<int, Stock>  $good
     * @param  \Illuminate\Support\Collection<int, Stock>  $used
     * @param  \Illuminate\Support\Collection<int, Stock>  $allStock
     * @return list<string>
     */
    private function guard(Product $duplicate, Sector $sector, $good, $used, $allStock): array
    {
        $blockers = [];

        foreach ($good as $stock) {
            if ((float) $stock->reservedQty > 0.0001) {
                $blockers[] = 'Stock row #'.$stock->id.' still has reserved quantity.';
            }
            if (! $this->isBlank($stock->serialNo)) {
                $blockers[] = 'Stock row #'.$stock->id.' still has serial numbers.';
            }
            if (! in_array((string) $stock->lastMovementType, ['transport_family_stock_set', 'transport_family_stock_dedup'], true)) {
                $blockers[] = 'Stock row #'.$stock->id.' has post-import movement "'.$stock->lastMovementType.'".';
            }
        }

        foreach ($used as $stock) {
            if ((float) $stock->quantity > 0.0001) {
                $blockers[] = 'Used stock row #'.$stock->id.' still carries quantity.';
            }
        }

        $stockIds = $allStock->pluck('id')->map(static fn ($id): int => (int) $id)->all();

        if ($stockIds !== [] && Schema::hasTable('stock_reservations')) {
            $reservations = DB::table('stock_reservations')
                ->whereIn('stockId', $stockIds)
                ->whereNull('deleted_at')
                ->whereIn('status', ['active', 'partially_issued'])
                ->count();
            if ($reservations > 0) {
                $blockers[] = $reservations.' active stock reservation(s) reference the duplicate.';
            }
        }

        if (Schema::hasTable('stock_custody_assignments')) {
            $custody = DB::table('stock_custody_assignments')
                ->where('productId', (int) $duplicate->id)
                ->where('sectorId', (int) $sector->id)
                ->whereNull('deleted_at')
                ->whereIn('status', ['active', 'partially_returned'])
                ->count();
            if ($custody > 0) {
                $blockers[] = $custody.' active custody assignment(s) reference the duplicate.';
            }
        }

        if (Schema::hasTable('stock_transfer_items') && Schema::hasTable('stock_transfers')) {
            $transfers = DB::table('stock_transfer_items as sti')
                ->join('stock_transfers as st', 'st.id', '=', 'sti.transferId')
                ->where('sti.productId', (int) $duplicate->id)
                ->whereNull('st.deleted_at')
                ->whereNotIn('st.status', ['received', 'completed', 'cancelled'])
                ->count();
            if ($transfers > 0) {
                $blockers[] = $transfers.' open stock transfer item(s) reference the duplicate.';
            }
        }

        if (Schema::hasTable('material_issue_items') && Schema::hasTable('material_issues')) {
            $issues = DB::table('material_issue_items as mii')
                ->join('material_issues as mi', 'mi.id', '=', 'mii.issueId')
                ->where('mii.productId', (int) $duplicate->id)
                ->whereNull('mi.deleted_at')
                ->whereIn('mi.status', ['approved', 'partially_issued'])
                ->count();
            if ($issues > 0) {
                $blockers[] = $issues.' open material issue item(s) reference the duplicate.';
            }
        }

        if (Schema::hasTable('grn_items') && Schema::hasTable('goods_receive_notes')) {
            $grns = DB::table('grn_items as gi')
                ->join('goods_receive_notes as grn', 'grn.id', '=', 'gi.grnId')
                ->where('gi.productId', (int) $duplicate->id)
                ->whereNull('grn.deleted_at')
                ->where('grn.status', '!=', 'cancelled')
                ->whereRaw('gi."receivedQty" > COALESCE(gi."stockPostedQty", 0)')
                ->count();
            if ($grns > 0) {
                $blockers[] = $grns.' unposted GRN item(s) reference the duplicate.';
            }
        }

        if (Schema::hasTable('work_order_stocks')) {
            $workOrders = DB::table('work_order_stocks')
                ->where('productId', (int) $duplicate->id)
                ->whereRaw('("quantity" - "consumedQty" - "returnedQty") > 0')
                ->count();
            if ($workOrders > 0) {
                $blockers[] = $workOrders.' work order stock row(s) reference the duplicate.';
            }
        }

        foreach (['purchase_order_items', 'purchase_requisition_items'] as $table) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, 'productId')) {
                $references = DB::table($table)->where('productId', (int) $duplicate->id)->count();
                if ($references > 0) {
                    $blockers[] = $references.' '.$table.' row(s) reference the duplicate.';
                }
            }
        }

        return $blockers;
    }

    private function normalizeName(string $name): string
    {
        return preg_replace('/[^a-z0-9]+/u', '', mb_strtolower(trim($name))) ?? '';
    }

    private function isBlank(mixed $value): bool
    {
        return $value === null || trim((string) $value) === '';
    }

    private function formatQty(float $qty): string
    {
        if (abs($qty - (int) $qty) < 0.0001) {
            return (string) (int) $qty;
        }

        return rtrim(rtrim(sprintf('%.4f', $qty), '0'), '.');
    }
}
