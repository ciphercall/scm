<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Repairs drift between stocks."availableQty" and quantity - reservedQty,
 * and normalizes empty-string batchNo/lotNo to NULL so batch identity stays
 * consistent for lookups and the unique_stock_location_pool index.
 *
 * Safe to run repeatedly; use --apply to persist, otherwise it only reports.
 */
class ReconcileStockAvailability extends Command
{
    protected $signature = 'stock:reconcile-availability {--apply : Persist the repairs instead of reporting them}';

    protected $description = 'Recompute stocks.availableQty from quantity - reservedQty and normalize empty batch/lot values';

    public function handle(): int
    {
        $apply = $this->option('apply');

        // --- availableQty drift -------------------------------------------------
        $drifted = DB::table('stocks')
            ->whereNull('deleted_at')
            ->whereRaw('COALESCE("availableQty", 0) <> GREATEST(COALESCE(quantity, 0) - COALESCE("reservedQty", 0), 0)')
            ->select('id', 'productId', 'sectorId', 'batchNo', 'stockCondition', 'stockPool', 'quantity', 'reservedQty', 'availableQty')
            ->orderBy('id')
            ->get();

        $this->info("Found {$drifted->count()} stock row(s) with availableQty <> quantity - reservedQty.");

        foreach ($drifted->take(50) as $row) {
            $expected = max(0, (float) $row->quantity - (float) $row->reservedQty);
            $this->line(sprintf(
                '  stock #%d product=%d sector=%d batch=%s pool=%s: availableQty=%s expected=%s',
                $row->id,
                $row->productId,
                $row->sectorId,
                $row->batchNo ?? 'NULL',
                $row->stockPool,
                $row->availableQty,
                $expected
            ));
        }

        if ($apply && $drifted->isNotEmpty()) {
            DB::table('stocks')
                ->whereNull('deleted_at')
                ->whereRaw('COALESCE("availableQty", 0) <> GREATEST(COALESCE(quantity, 0) - COALESCE("reservedQty", 0), 0)')
                ->update([
                    'availableQty' => DB::raw('GREATEST(COALESCE(quantity, 0) - COALESCE("reservedQty", 0), 0)'),
                    'updated_at' => now(),
                ]);

            $this->info("Repaired availableQty on {$drifted->count()} row(s).");
        }

        // --- empty-string batchNo / lotNo --------------------------------------
        $emptyBatch = DB::table('stocks')->where('batchNo', '')->count();
        $emptyLot = DB::table('stocks')->where('lotNo', '')->count();

        $this->info("Found {$emptyBatch} row(s) with empty batchNo and {$emptyLot} row(s) with empty lotNo.");

        if ($apply) {
            if ($emptyBatch > 0) {
                // Merge same-identity rows first so NULL normalization does not
                // collide with unique_stock_location_pool.
                DB::statement('UPDATE stocks SET "batchNo" = NULL WHERE "batchNo" = \'\' AND NOT EXISTS (
                    SELECT 1 FROM stocks s2
                    WHERE s2."productId" = stocks."productId"
                      AND s2."sectorId" = stocks."sectorId"
                      AND s2."batchNo" IS NULL
                      AND s2."lotNo" IS NOT DISTINCT FROM stocks."lotNo"
                      AND s2."stockCondition" = stocks."stockCondition"
                      AND s2."stockPool" = stocks."stockPool"
                      AND s2.id <> stocks.id
                      AND s2.deleted_at IS NULL
                )');
            }

            if ($emptyLot > 0) {
                DB::statement('UPDATE stocks SET "lotNo" = NULL WHERE "lotNo" = \'\' AND NOT EXISTS (
                    SELECT 1 FROM stocks s2
                    WHERE s2."productId" = stocks."productId"
                      AND s2."sectorId" = stocks."sectorId"
                      AND s2."batchNo" IS NOT DISTINCT FROM stocks."batchNo"
                      AND s2."lotNo" IS NULL
                      AND s2."stockCondition" = stocks."stockCondition"
                      AND s2."stockPool" = stocks."stockPool"
                      AND s2.id <> stocks.id
                      AND s2.deleted_at IS NULL
                )');
            }

            $this->info('Normalized empty batch/lot values to NULL where no conflicting row exists.');
            $this->warn('Rows that would collide with an existing NULL-batch identity were left as-is — merge them with stock:dedup-location-rows if needed.');
        }

        // --- custody sanity -----------------------------------------------------
        $custodyMismatch = DB::table('stock_custody_assignments as c')
            ->join('stocks as s', 's.id', '=', 'c.stockId')
            ->whereIn('c.status', ['active', 'partially_returned'])
            ->whereRaw('c."assignedQty" - COALESCE(c."returnedQty", 0) > 0')
            ->where('s.stockPool', '!=', 'in_custody')
            ->whereNull('s.deleted_at')
            ->count();

        if ($custodyMismatch > 0) {
            $this->warn("{$custodyMismatch} active custody assignment(s) still point at non-in_custody stock rows — run the custody backfill migration or scm:repair-orphaned-custody-stock.");
        } else {
            $this->info('All active custody assignments point at in_custody stock rows.');
        }

        // --- two-condition invariant: used <=> in_custody -----------------------
        // `used` stock is always custodied; `in_custody` rows are always `used`.
        $usedOutsideCustody = DB::table('stocks')
            ->whereNull('deleted_at')
            ->where('stockCondition', 'used')
            ->where('stockPool', '!=', 'in_custody')
            ->where('quantity', '>', 0)
            ->count();

        if ($usedOutsideCustody > 0) {
            $this->warn("{$usedOutsideCustody} live `used` stock row(s) sit outside the in_custody pool — they violate the used=custody invariant.");
        } else {
            $this->info('All `used` stock rows are in the in_custody pool.');
        }

        $nonUsedInCustody = DB::table('stocks')
            ->whereNull('deleted_at')
            ->where('stockPool', 'in_custody')
            ->where('stockCondition', '!=', 'used')
            ->where('quantity', '>', 0)
            ->count();

        if ($nonUsedInCustody > 0) {
            $this->warn("{$nonUsedInCustody} in_custody stock row(s) are not `used` — they violate the used=custody invariant.");
        } else {
            $this->info('All in_custody stock rows are `used`.');
        }

        // --- custody coverage: every in_custody quantity is held by an
        //     active/partially-returned assignment (uncovered gaps should get
        //     a `custodyType='sector'` assignment). ---------------------------
        if (DB::getSchemaBuilder()->hasTable('stock_custody_assignments')) {
            $uncovered = DB::table('stocks as s')
                ->leftJoin('stock_custody_assignments as c', function ($join) {
                    $join->on('c.stockId', '=', 's.id')
                        ->whereIn('c.status', ['active', 'partially_returned'])
                        ->whereNull('c.deleted_at');
                })
                ->whereNull('s.deleted_at')
                ->where('s.stockCondition', 'used')
                ->where('s.stockPool', 'in_custody')
                ->where('s.quantity', '>', 0.0001)
                ->groupBy('s.id', 's.quantity')
                ->selectRaw('s.id, s.quantity, COALESCE(SUM(c."assignedQty" - COALESCE(c."returnedQty", 0)), 0) AS covered')
                ->havingRaw('s.quantity - COALESCE(SUM(c."assignedQty" - COALESCE(c."returnedQty", 0)), 0) > 0.0001')
                ->get()
                ->count();

            if ($uncovered > 0) {
                $this->warn("{$uncovered} in_custody stock row(s) hold quantity not covered by an active custody assignment.");
            } else {
                $this->info('All in_custody stock quantities are covered by active custody assignments.');
            }

            // Over-covered: assignment balances exceed the physical in-custody
            // quantity — typically stale after a direct custody return that
            // drew the stock row down without decrementing the assignment.
            $overCovered = DB::table('stocks as s')
                ->join('stock_custody_assignments as c', 'c.stockId', '=', 's.id')
                ->whereNull('s.deleted_at')
                ->whereNull('c.deleted_at')
                ->where('s.stockPool', 'in_custody')
                ->whereIn('c.status', ['active', 'partially_returned'])
                ->groupBy('s.id', 's.quantity')
                ->selectRaw('s.id, s.quantity')
                ->havingRaw('COALESCE(SUM(c."assignedQty" - COALESCE(c."returnedQty", 0)), 0) - COALESCE(s.quantity, 0) > 0.0001')
                ->get()
                ->count();

            if ($overCovered > 0) {
                $this->warn("{$overCovered} in_custody stock row(s) have assignment balances exceeding their physical quantity — run the custody-balance reconcile migration.");
            } else {
                $this->info('No in_custody stock rows are over-covered by custody assignments.');
            }
        }

        if (!$apply) {
            $this->info('Dry-run complete. Re-run with --apply to persist repairs.');
        }

        return self::SUCCESS;
    }
}
