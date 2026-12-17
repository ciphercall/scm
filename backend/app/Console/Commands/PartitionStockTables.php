<?php

namespace App\Console\Commands;

use App\Services\StockPartitioningService;
use Illuminate\Console\Command;
use Throwable;

/**
 * Converts `stocks` and `stock_ledgers` into PostgreSQL partitioned tables.
 *
 * This is the manual entry point for the conversion described in the
 * partitioning plan; it simply delegates to StockPartitioningService which
 * contains all of the DDL generation and is also reusable from migrations.
 *
 * Typical usage (inside the container / UDW):
 *   php artisan scm:partition-stock-tables --dry-run
 *   php artisan scm:partition-stock-tables --table=stocks --chunk-size=50000
 *   php artisan scm:partition-stock-tables --table=stock_ledgers --ledger-partitions=64
 *   php artisan scm:partition-stock-tables --drop-old   # after verification
 *
 * IMPORTANT: run during a maintenance window (or on a restored copy of the
 * real database). While the tables are swapped there is a short window in
 * which the child tables have no enforced foreign key to `stocks`.
 */
class PartitionStockTables extends Command
{
    protected $signature = 'scm:partition-stock-tables
                            {--table=all : Which table(s) to partition: stocks, stock_ledgers, or all}
                            {--dry-run : Print SQL without executing}
                            {--chunk-size=10000 : Rows per copy chunk}
                            {--ledger-partitions=16 : Number of hash partitions for stock_ledgers}
                            {--drop-old : Drop legacy *_old tables after verification}
                            {--connection= : Database connection to use}';

    protected $description = 'Partition stocks (LIST by stockCondition) and stock_ledgers (HASH by productId, sectorId)';

    public function handle(): int
    {
        // ---- Validate and normalise options ------------------------------
        $table = strtolower(trim((string) $this->option('table')));
        if (! in_array($table, ['stocks', 'stock_ledgers', 'all'], true)) {
            $this->error("Invalid --table value \"{$table}\". Use: stocks, stock_ledgers, or all.");

            return self::INVALID;
        }

        $chunkSize = (int) $this->option('chunk-size');
        if ($chunkSize < 1) {
            $this->error('--chunk-size must be a positive integer.');

            return self::INVALID;
        }

        $ledgerPartitions = (int) $this->option('ledger-partitions');
        if ($ledgerPartitions < 1) {
            $this->error('--ledger-partitions must be a positive integer.');

            return self::INVALID;
        }
        if ($ledgerPartitions > 1024) {
            // More than ~1024 hash partitions is almost certainly a mistake
            // and hurts planning time; require an explicit edit to go higher.
            $this->error('--ledger-partitions is capped at 1024. Adjust the cap in the command if truly needed.');

            return self::INVALID;
        }

        $dryRun = (bool) $this->option('dry-run');
        $connection = $this->option('connection') ?: null;

        if ($dryRun) {
            $this->warn('DRY RUN - statements are printed but nothing is executed.');
            $this->newLine();
        }

        // ---- Wire service logging to the console --------------------------
        $service = new StockPartitioningService(
            $connection,
            $dryRun,
            function (string $level, string $message): void {
                match ($level) {
                    'warn' => $this->warn($message),
                    'error' => $this->error($message),
                    'sql' => $this->line("  <comment>{$message}</comment>"),
                    default => $this->info($message),
                };
            }
        );

        // ---- Run the conversion -------------------------------------------
        try {
            if ($table === 'stocks' || $table === 'all') {
                $this->info('=== Partitioning stocks (LIST by "stockCondition") ===');
                $result = $service->partitionStocks($chunkSize);
                $this->renderResult($result);
            }

            if ($table === 'stock_ledgers' || $table === 'all') {
                $this->info('=== Partitioning stock_ledgers (HASH by "productId","sectorId") ===');
                $result = $service->partitionStockLedgers($chunkSize, $ledgerPartitions);
                $this->renderResult($result);
            }

            if ($this->option('drop-old')) {
                $this->info('=== Dropping legacy *_old tables ===');
                $dropped = $service->dropLegacyTables();
                $this->info($dropped === []
                    ? 'No legacy tables dropped (none found, count mismatch, or blockers - see warnings above).'
                    : 'Dropped: ' . implode(', ', $dropped));
            }
        } catch (Throwable $e) {
            $this->newLine();
            $this->error('Partitioning failed: ' . $e->getMessage());
            $this->warn('The generated statements are idempotent - fix the issue and rerun the command.');

            return self::FAILURE;
        }

        // ---- Summary --------------------------------------------------------
        $count = count($service->getStatements());
        $this->newLine();
        if ($dryRun) {
            $this->info("Dry run complete - {$count} SQL statement(s) generated; the database was not modified.");
        } else {
            $this->info("Done - {$count} SQL statement(s) executed.");
            $this->line('Next steps: run php artisan scm:verify-stock-partitioning (when available), '
                . 'compare row counts, then rerun with --drop-old to remove the *_old tables.');
        }

        return self::SUCCESS;
    }

    /**
     * Print the per-table summary returned by the service.
     *
     * @param  array<string, mixed>  $result
     */
    private function renderResult(array $result): void
    {
        if (! empty($result['skipped'])) {
            $this->warn("\"{$result['table']}\" was skipped (already partitioned or not present).");

            return;
        }

        $this->info("\"{$result['table']}\" processed - " . number_format($result['rows_copied'] ?? 0) . ' row(s) copied.');
        if (isset($result['partitions'])) {
            $this->line("  hash partitions: {$result['partitions']}");
        }
    }
}
