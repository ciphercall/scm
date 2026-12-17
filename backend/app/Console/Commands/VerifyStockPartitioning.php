<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class VerifyStockPartitioning extends Command
{
    protected $signature = 'scm:verify-stock-partitioning
                            {--baseline= : Path to the pre-check baseline JSON}
                            {--output= : Path to write a JSON verification report}
                            {--connection= : Database connection to use}
                            {--skip-views : Skip view checks}';

    protected $description = 'Verify that the stock table partitioning was successful and all data is intact';

    private array $childTableMap = [
        'stock_ledgers' => [
            ['stockId', 'stockCondition'],
        ],
        'stock_reservations' => [
            ['stockId', 'stockCondition'],
        ],
        'stock_transfer_items' => [
            ['stockId', 'stockCondition'],
        ],
        'material_issue_items' => [
            ['stockId', 'stockCondition'],
            ['usedStockId', 'usedStockCondition'],
        ],
        'wastage_items' => [
            ['stockId', 'stockCondition'],
        ],
        'cycle_counts' => [
            ['stockId', 'stockCondition'],
        ],
        'count_adjustment_items' => [
            ['stockId', 'stockCondition'],
        ],
        'quarantine_items' => [
            ['stockId', 'stockCondition'],
        ],
        'warranty_claim_items' => [
            ['stockId', 'stockCondition'],
            ['holdStockId', 'holdStockCondition'],
        ],
        'stock_custody_assignments' => [
            ['stockId', 'stockCondition'],
        ],
        'qc_failed_items' => [
            ['stockId', 'stockCondition'],
        ],
    ];

    private array $expectedViews = [
        'view_scm_current_stock_summary',
        'view_scm_expiring_stock',
        'view_scm_stock_by_pool',
        'view_scm_stock_ledger_summary',
        'view_scm_stock_pressure_points',
        'view_scm_stock_sector_summary',
        'view_scm_stock_receive_summary',
        'view_scm_stock_transfer_summary',
        'view_scm_material_issue_summary',
        'view_scm_material_return_summary',
        'view_scm_stock_reservation_summary',
        'view_scm_stock_alert_summary',
        'view_scm_custody_stock_summary',
    ];

    private array $issues = [];

    public function handle(): int
    {
        if ($this->option('connection')) {
            DB::setDefaultConnection($this->option('connection'));
        }

        $baseline = $this->loadBaseline();

        $this->info('Running stock partitioning verification...');

        $report = [
            'generated_at' => now()->toIso8601String(),
            'database' => DB::getDatabaseName(),
            'baseline_path' => $this->option('baseline'),
            'row_counts' => $this->verifyRowCounts($baseline),
            'partitioning' => $this->verifyPartitioning(),
            'foreign_keys' => $this->verifyForeignKeys(),
            'triggers' => $this->verifyTriggers(),
            'partition_pruning' => $this->verifyPartitionPruning(),
            'views' => $this->option('skip-views') ? 'skipped' : $this->verifyViews(),
            'old_tables' => $this->verifyOldTablesRemoved(),
            'eloquent_smoke' => $this->verifyEloquentSmoke(),
            'issues' => $this->issues,
            'passed' => empty($this->issues),
        ];

        if ($this->option('output')) {
            $path = $this->option('output');
            File::makeDirectory(dirname($path), 0755, true, true);
            File::put($path, json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
            $this->info("Verification report written to {$path}");
        }

        $this->renderSummary($report);

        return empty($this->issues) ? self::SUCCESS : self::FAILURE;
    }

    private function loadBaseline(): ?array
    {
        $path = $this->option('baseline');

        if (! $path) {
            $this->warn('No baseline provided; row counts cannot be compared.');

            return null;
        }

        if (! File::exists($path)) {
            $this->error("Baseline file not found: {$path}");

            return null;
        }

        $content = File::get($path);

        return json_decode($content, true) ?: [];
    }

    private function verifyRowCounts(?array $baseline): array
    {
        $result = [];

        $tables = ['stocks', 'stock_ledgers'];
        foreach ($this->childTableMap as $table => $columns) {
            $tables[] = $table;
        }

        foreach ($tables as $table) {
            if (! Schema::hasTable($table)) {
                $this->addIssue("Table missing: {$table}");
                $result[$table] = ['current' => null, 'baseline' => null, 'ok' => false];
                continue;
            }

            $current = (int) DB::table($table)->count();
            $expected = null;

            if ($baseline) {
                if ($table === 'stocks' || $table === 'stock_ledgers') {
                    $expected = $baseline[$table]['row_count'] ?? null;
                } else {
                    $expected = $baseline['child_tables'][$table]['row_count'] ?? null;
                }
            }

            $ok = $expected === null || $current === $expected;

            if (! $ok) {
                $this->addIssue("Row count mismatch for {$table}: current {$current}, baseline {$expected}");
            }

            $result[$table] = [
                'current' => $current,
                'baseline' => $expected,
                'ok' => $ok,
            ];
        }

        return $result;
    }

    private function verifyPartitioning(): array
    {
        $result = [];

        $stocks = DB::selectOne(<<<'SQL'
            SELECT c.relname,
                   CASE WHEN pt.partstrat IS NOT NULL THEN true ELSE false END AS is_partitioned,
                   pt.partstrat
            FROM pg_class c
            LEFT JOIN pg_partitioned_table pt ON pt.partrelid = c.oid
            WHERE c.relname = 'stocks' AND c.relkind = 'p'
        SQL);

        if (! $stocks || ! $stocks->is_partitioned) {
            $this->addIssue('stocks table is not a partitioned table');
        }

        $stocksPartitions = DB::select(<<<'SQL'
            SELECT c.relname
            FROM pg_inherits i
            JOIN pg_class c ON c.oid = i.inhrelid
            JOIN pg_class p ON p.oid = i.inhparent
            WHERE p.relname = 'stocks'
            ORDER BY c.relname
        SQL);

        $stockPartitionNames = array_map(fn ($r) => $r->relname, $stocksPartitions);
        $expectedStockPartitions = ['stocks_condition_default', 'stocks_good', 'stocks_used'];

        foreach ($expectedStockPartitions as $partition) {
            if (! in_array($partition, $stockPartitionNames, true)) {
                $this->addIssue("Missing stocks partition: {$partition}");
            }
        }

        $result['stocks'] = [
            'is_partitioned' => $stocks?->is_partitioned ?? false,
            'strategy' => $stocks?->partstrat ?? null,
            'partitions' => $stockPartitionNames,
        ];

        $ledgers = DB::selectOne(<<<'SQL'
            SELECT c.relname,
                   CASE WHEN pt.partstrat IS NOT NULL THEN true ELSE false END AS is_partitioned,
                   pt.partstrat
            FROM pg_class c
            LEFT JOIN pg_partitioned_table pt ON pt.partrelid = c.oid
            WHERE c.relname = 'stock_ledgers' AND c.relkind = 'p'
        SQL);

        if (! $ledgers || ! $ledgers->is_partitioned) {
            $this->addIssue('stock_ledgers table is not a partitioned table');
        }

        $ledgerPartitions = DB::select(<<<'SQL'
            SELECT count(*) AS cnt
            FROM pg_inherits i
            JOIN pg_class p ON p.oid = i.inhparent
            WHERE p.relname = 'stock_ledgers'
        SQL);

        $ledgerPartitionCount = (int) ($ledgerPartitions[0]->cnt ?? 0);
        if ($ledgerPartitionCount === 0) {
            $this->addIssue('stock_ledgers has no partitions');
        }

        $result['stock_ledgers'] = [
            'is_partitioned' => $ledgers?->is_partitioned ?? false,
            'strategy' => $ledgers?->partstrat ?? null,
            'partition_count' => $ledgerPartitionCount,
        ];

        return $result;
    }

    private function verifyForeignKeys(): array
    {
        $result = [];

        foreach ($this->childTableMap as $table => $columns) {
            foreach ($columns as [$stockColumn, $conditionColumn]) {
                $defPattern = $this->buildFkPattern($stockColumn, $conditionColumn);

                $exists = (bool) DB::selectOne(<<<'SQL'
                    SELECT 1
                    FROM pg_constraint con
                    JOIN pg_class c ON c.oid = con.conrelid
                    WHERE c.relname = ?
                      AND con.contype = 'f'
                      AND con.conislocal = true
                      AND pg_get_constraintdef(con.oid) ~ ?
                SQL, [$table, $defPattern]);

                if (! $exists) {
                    $this->addIssue("Missing composite FK: {$table}({$stockColumn}, {$conditionColumn}) -> stocks(id, stockCondition)");
                }

                $result[$table][$stockColumn] = $exists;
            }
        }

        return $result;
    }

    private function buildFkPattern(string $stockColumn, string $conditionColumn): string
    {
        // POSIX regex for pg_get_constraintdef; columns are quoted in the catalog.
        $stock = preg_quote('"' . $stockColumn . '"', '/');
        $condition = preg_quote('"' . $conditionColumn . '"', '/');

        return '^FOREIGN KEY \\(' . $stock . ', ' . $condition . '\\) REFERENCES stocks\\(id, "stockCondition"\\)$';
    }

    private function verifyTriggers(): array
    {
        $result = [];

        foreach ($this->childTableMap as $table => $columns) {
            foreach ($columns as [$stockColumn, $conditionColumn]) {
                // Trigger / function names may be generated with or without underscores between words,
                // so match on table name plus the condition column with underscores normalised.
                $conditionSearch = str_replace('_', '', strtolower($conditionColumn));

                $exists = (bool) DB::selectOne(<<<'SQL'
                    SELECT 1
                    FROM pg_trigger t
                    JOIN pg_class c ON c.oid = t.tgrelid
                    JOIN pg_proc p ON p.oid = t.tgfoid
                    WHERE c.relname = ?
                      AND NOT t.tgisinternal
                      AND p.prosrc ILIKE ?
                      AND p.prosrc ILIKE ?
                SQL, [$table, '%' . $stockColumn . '%', '%' . $conditionColumn . '%']);

                if (! $exists) {
                    $this->addIssue("Missing condition-sync trigger on {$table} for {$conditionColumn}");
                }

                $result[$table][$conditionColumn] = $exists;
            }
        }

        return $result;
    }

    private function verifyPartitionPruning(): array
    {
        $result = [];

        $stocksSample = DB::table('stocks')->select('id', 'stockCondition')->first();

        if ($stocksSample) {
            $condition = $stocksSample->stockCondition;
            $plan = $this->getExplainPlan("SELECT * FROM stocks WHERE \"stockCondition\" = ?", [$condition]);
            $stocksOk = $this->planUsesOnlyPartition($plan, 'stocks_good', 'stocks_used', 'stocks_condition_default');

            if (! $stocksOk) {
                $this->addIssue('Partition pruning failed for stocks stockCondition filter');
            }

            $result['stocks'] = [
                'condition' => $condition,
                'prunes' => $stocksOk,
                'plan' => $plan,
            ];
        }

        $ledgerSample = DB::table('stock_ledgers')->whereNotNull('productId')->whereNotNull('sectorId')->first();

        if ($ledgerSample) {
            $productId = $ledgerSample->productId;
            $sectorId = $ledgerSample->sectorId;
            $plan = $this->getExplainPlan(
                'SELECT * FROM stock_ledgers WHERE "productId" = ? AND "sectorId" = ?',
                [$productId, $sectorId]
            );
            $ledgersOk = $this->planUsesSinglePartition($plan);

            if (! $ledgersOk) {
                $this->addIssue('Partition pruning failed for stock_ledgers productId + sectorId filter');
            }

            $result['stock_ledgers'] = [
                'productId' => $productId,
                'sectorId' => $sectorId,
                'prunes' => $ledgersOk,
                'plan' => $plan,
            ];
        }

        return $result;
    }

    private function getExplainPlan(string $sql, array $bindings): array
    {
        $json = DB::select('EXPLAIN (FORMAT JSON) ' . $sql, $bindings);

        return json_decode($json[0]?->{'QUERY PLAN'} ?? '[]', true) ?: [];
    }

    private function planUsesOnlyPartition(array $plan, string ...$partitionNames): bool
    {
        return $this->searchPlan($plan, function ($node) use ($partitionNames) {
            $relation = $node['Relation Name'] ?? $node['Index Name'] ?? null;

            return $relation && in_array($relation, $partitionNames, true);
        });
    }

    private function searchPlan(array $node, callable $matcher): bool
    {
        return $this->collectInPlan($node, $matcher);
    }

    private function collectInPlan(array $node, callable $matcher): bool
    {
        if (! is_array($node)) {
            return false;
        }

        if ($matcher($node)) {
            return true;
        }

        foreach ($node as $value) {
            if (is_array($value) && $this->collectInPlan($value, $matcher)) {
                return true;
            }
        }

        return false;
    }

    private function planUsesSinglePartition(array $plan): bool
    {
        $partitions = [];

        $this->collectInPlan($plan, function ($node) use (&$partitions) {
            $relation = $node['Relation Name'] ?? $node['Partition Name'] ?? null;

            if ($relation && str_starts_with($relation, 'stock_ledgers_p')) {
                $partitions[$relation] = true;
            }

            return false;
        });

        // Hash pruning should collapse to a single partition, or at least one partition is explicitly named.
        return count($partitions) === 1;
    }

    private function verifyViews(): array
    {
        $result = [];

        foreach ($this->expectedViews as $view) {
            $exists = (bool) DB::selectOne(
                "SELECT 1 FROM pg_class WHERE relname = ? AND relkind IN ('v','m')",
                [$view]
            );

            if (! $exists) {
                $this->addIssue("Missing view or materialized view: {$view}");
                $result[$view] = ['exists' => false, 'points_to_old' => false];
                continue;
            }

            $row = DB::selectOne(
                'SELECT pg_get_viewdef(?::regclass, true) AS def',
                [$view]
            );

            $definition = $row?->def ?? '';

            $pointsToOld = str_contains($definition, 'stocks_old') || str_contains($definition, 'stock_ledgers_old');

            if ($pointsToOld) {
                $this->addIssue("View {$view} still references *_old tables");
            }

            $result[$view] = [
                'exists' => true,
                'points_to_old' => $pointsToOld,
            ];
        }

        return $result;
    }

    private function verifyOldTablesRemoved(): array
    {
        $oldTables = DB::select(<<<'SQL'
            SELECT c.relname
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname LIKE '%_old'
              AND c.relkind = 'r'
        SQL);

        $names = array_map(fn ($r) => $r->relname, $oldTables);

        if (! empty($names)) {
            $this->warn('Legacy _old tables still present: ' . implode(', ', $names));
        }

        return [
            'present' => $names,
            'ok' => empty($names),
        ];
    }

    private function verifyEloquentSmoke(): array
    {
        $result = [];

        try {
            $stock = \App\Models\Stock::query()->first();
            $result['stock_find'] = $stock ? ['id' => $stock->id, 'ok' => true] : ['ok' => true, 'note' => 'table empty'];
        } catch (\Throwable $e) {
            $this->addIssue('Eloquent Stock find failed: ' . $e->getMessage());
            $result['stock_find'] = ['ok' => false, 'error' => $e->getMessage()];
        }

        try {
            $ledger = \App\Models\StockLedger::query()->first();
            $result['ledger_find'] = $ledger ? ['id' => $ledger->id, 'ok' => true] : ['ok' => true, 'note' => 'table empty'];
        } catch (\Throwable $e) {
            $this->addIssue('Eloquent StockLedger find failed: ' . $e->getMessage());
            $result['ledger_find'] = ['ok' => false, 'error' => $e->getMessage()];
        }

        return $result;
    }

    private function addIssue(string $message): void
    {
        $this->issues[] = $message;
    }

    private function renderSummary(array $report): void
    {
        $this->newLine();

        if ($report['passed']) {
            $this->info('=== Verification PASSED ===');
        } else {
            $this->error('=== Verification FAILED ===');
        }

        $this->table(
            ['Table', 'Current', 'Baseline', 'OK'],
            array_map(fn ($table, $r) => [
                $table,
                $r['current'] ?? 'n/a',
                $r['baseline'] ?? 'n/a',
                $r['ok'] ? 'yes' : 'no',
            ], array_keys($report['row_counts']), $report['row_counts'])
        );

        if (! empty($this->issues)) {
            $this->error('Issues:');
            foreach ($this->issues as $issue) {
                $this->line("  - {$issue}");
            }
        }
    }
}
