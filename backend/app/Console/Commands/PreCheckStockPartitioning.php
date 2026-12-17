<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;

class PreCheckStockPartitioning extends Command
{
    protected $signature = 'scm:partitioning-pre-check
                            {--output= : Path to write a JSON baseline report}
                            {--connection= : Database connection to use}';

    protected $description = 'Inspect stocks and stock_ledgers and produce a partitioning baseline report';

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

    private array $checkViews = [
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

    public function handle(): int
    {
        if ($this->option('connection')) {
            DB::setDefaultConnection($this->option('connection'));
        }

        $this->info('Running stock partitioning pre-check...');

        $report = [
            'generated_at' => now()->toIso8601String(),
            'database' => DB::getDatabaseName(),
            'stocks' => $this->inspectStocks(),
            'stock_ledgers' => $this->inspectStockLedgers(),
            'child_tables' => $this->inspectChildTables(),
            'foreign_keys' => $this->inspectForeignKeys(),
            'views' => $this->inspectViews(),
            'recommendations' => $this->recommendations(),
        ];

        if ($this->option('output')) {
            $path = $this->option('output');
            File::makeDirectory(dirname($path), 0755, true, true);
            File::put($path, json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
            $this->info("Baseline written to {$path}");
        }

        $this->renderSummary($report);

        return self::SUCCESS;
    }

    private function inspectStocks(): array
    {
        $size = DB::selectOne(<<<'SQL'
            SELECT pg_size_pretty(pg_total_relation_size('stocks')) AS total_size,
                   pg_size_pretty(pg_relation_size('stocks')) AS table_size,
                   pg_total_relation_size('stocks') AS total_bytes
        SQL);

        $rowCount = (int) DB::table('stocks')->count();

        $conditions = DB::table('stocks')
            ->select('stockCondition', DB::raw('COUNT(*) AS rows'))
            ->groupBy('stockCondition')
            ->orderByDesc('rows')
            ->get();

        $isPartitioned = (bool) DB::selectOne(<<<'SQL'
            SELECT 1 FROM pg_partitioned_table pt
            JOIN pg_class c ON c.oid = pt.partrelid
            WHERE c.relname = 'stocks'
        SQL);

        return [
            'row_count' => $rowCount,
            'total_size' => $size->total_size ?? null,
            'table_size' => $size->table_size ?? null,
            'total_bytes' => (int) ($size->total_bytes ?? 0),
            'is_partitioned' => $isPartitioned,
            'condition_distribution' => $conditions->toArray(),
        ];
    }

    private function inspectStockLedgers(): array
    {
        $size = DB::selectOne(<<<'SQL'
            SELECT pg_size_pretty(pg_total_relation_size('stock_ledgers')) AS total_size,
                   pg_size_pretty(pg_relation_size('stock_ledgers')) AS table_size,
                   pg_total_relation_size('stock_ledgers') AS total_bytes
        SQL);

        $rowCount = (int) DB::table('stock_ledgers')->count();

        $productSectorCount = (int) DB::table('stock_ledgers')
            ->select(DB::raw('COUNT(DISTINCT ("productId", "sectorId")) AS cnt'))
            ->value('cnt');

        $dateRange = DB::table('stock_ledgers')
            ->selectRaw('MIN("transactionDate") AS min_date, MAX("transactionDate") AS max_date')
            ->first();

        $isPartitioned = (bool) DB::selectOne(<<<'SQL'
            SELECT 1 FROM pg_partitioned_table pt
            JOIN pg_class c ON c.oid = pt.partrelid
            WHERE c.relname = 'stock_ledgers'
        SQL);

        return [
            'row_count' => $rowCount,
            'total_size' => $size->total_size ?? null,
            'table_size' => $size->table_size ?? null,
            'total_bytes' => (int) ($size->total_bytes ?? 0),
            'is_partitioned' => $isPartitioned,
            'distinct_product_sector_pairs' => $productSectorCount,
            'date_range' => [
                'min' => $dateRange->min_date ?? null,
                'max' => $dateRange->max_date ?? null,
            ],
        ];
    }

    private function inspectChildTables(): array
    {
        $result = [];

        foreach ($this->childTableMap as $table => $columns) {
            if (! Schema::hasTable($table)) {
                $result[$table] = ['exists' => false];
                continue;
            }

            $rowCount = (int) DB::table($table)->count();

            $missing = [];
            foreach ($columns as [$stockColumn, $conditionColumn]) {
                if (! Schema::hasColumn($table, $conditionColumn)) {
                    $missing[] = $conditionColumn;
                }
            }

            $result[$table] = [
                'exists' => true,
                'row_count' => $rowCount,
                'missing_condition_columns' => $missing,
                'condition_columns' => array_map(fn ($c) => $c[1], $columns),
            ];
        }

        return $result;
    }

    private function inspectForeignKeys(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT
                tc.table_name AS table_name,
                kcu.column_name AS column_name,
                ccu.table_name AS foreign_table_name,
                ccu.column_name AS foreign_column_name,
                tc.constraint_name
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
            JOIN information_schema.constraint_column_usage ccu
                ON ccu.constraint_name = tc.constraint_name
            WHERE tc.constraint_type = 'FOREIGN KEY'
              AND ccu.table_name IN ('stocks', 'stock_ledgers')
            ORDER BY tc.table_name, kcu.column_name
        SQL);

        return array_map(fn ($r) => (array) $r, $rows);
    }

    private function inspectViews(): array
    {
        $views = DB::select(<<<'SQL'
            SELECT viewname, 'view' AS kind
            FROM pg_views
            WHERE schemaname = 'public'
              AND (definition LIKE '%stocks%' OR definition LIKE '%stock_ledgers%')
            UNION ALL
            SELECT matviewname AS viewname, 'materialized_view' AS kind
            FROM pg_matviews
            WHERE schemaname = 'public'
              AND (definition LIKE '%stocks%' OR definition LIKE '%stock_ledgers%')
            ORDER BY viewname
        SQL);

        $result = [];
        foreach ($views as $view) {
            $result[] = [
                'name' => $view->viewname,
                'kind' => $view->kind,
            ];
        }

        foreach ($this->checkViews as $name) {
            $exists = (bool) DB::selectOne(
                "SELECT 1 FROM pg_class WHERE relname = ? AND relkind IN ('v','m')",
                [$name]
            );
            if (! $exists) {
                continue;
            }
            if (! collect($result)->contains('name', $name)) {
                $result[] = ['name' => $name, 'kind' => 'unknown'];
            }
        }

        return $result;
    }

    private function recommendations(): array
    {
        $stocks = $this->inspectStocks();
        $ledgers = $this->inspectStockLedgers();

        $stocksPartitions = [];
        foreach ($stocks['condition_distribution'] as $row) {
            $stocksPartitions[] = $row->stockCondition;
        }

        $ledgerPartitionCount = 64;
        if ($ledgers['row_count'] < 10000) {
            $ledgerPartitionCount = 16;
        } elseif ($ledgers['row_count'] > 1000000) {
            $ledgerPartitionCount = 128;
        }

        return [
            'stocks_partition_values' => $stocksPartitions,
            'stocks_default_partition' => true,
            'stock_ledgers_partition_count' => $ledgerPartitionCount,
            'stock_ledgers_partition_key' => ['productId', 'sectorId'],
        ];
    }

    private function renderSummary(array $report): void
    {
        $this->newLine();
        $this->info('=== Pre-check summary ===');
        $this->table(
            ['Table', 'Rows', 'Size', 'Partitioned'],
            [
                [
                    'stocks',
                    number_format($report['stocks']['row_count']),
                    $report['stocks']['total_size'],
                    $report['stocks']['is_partitioned'] ? 'yes' : 'no',
                ],
                [
                    'stock_ledgers',
                    number_format($report['stock_ledgers']['row_count']),
                    $report['stock_ledgers']['total_size'],
                    $report['stock_ledgers']['is_partitioned'] ? 'yes' : 'no',
                ],
            ]
        );

        $this->info('stocks condition distribution:');
        foreach ($report['stocks']['condition_distribution'] as $row) {
            $this->line("  - {$row->stockCondition}: " . number_format($row->rows));
        }

        $this->info('Recommended ledger partition count: ' . $report['recommendations']['stock_ledgers_partition_count']);
    }
}
