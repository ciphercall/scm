<?php

namespace App\Services;

use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

/**
 * Converts the hot `stocks` and `stock_ledgers` tables into PostgreSQL
 * declarative partitioned tables without changing any application code.
 *
 * Strategy (mirrors docs/plan):
 *  - `stocks`         -> PARTITION BY LIST ("stockCondition") with
 *                        stocks_good / stocks_used / stocks_condition_default.
 *  - `stock_ledgers`  -> PARTITION BY HASH ("productId", "sectorId") with a
 *                        configurable number of partitions.
 *
 * Because a PRIMARY KEY / UNIQUE constraint on a partitioned table must
 * contain the full partition key, the new primary keys are composite:
 *  - stocks        : (id, "stockCondition")
 *  - stock_ledgers : (id, "productId", "sectorId")
 *
 * Every child table that used to point at `stocks(id)` therefore needs a
 * composite foreign key ("stockId", "stockCondition"). To keep the Laravel
 * code untouched we:
 *   1. Add a `stockCondition`-style column next to each stock FK column.
 *   2. Back-fill it from the parent `stocks` row.
 *   3. Replace the single-column FK with a composite FK.
 *   4. Install a BEFORE INSERT/UPDATE trigger that derives the condition
 *      column from `stocks`, so the application only ever sets `stockId`.
 *
 * PostgreSQL views bind to table OIDs, so after the rename they would still
 * point at the renamed `*_old` tables. All views/materialized views that
 * reference `stocks` or `stock_ledgers` are captured with pg_get_viewdef()
 * before the rename, dropped, and recreated afterwards (regular views first,
 * then materialized views, then each matview's indexes).
 *
 * The whole process is idempotent: an already partitioned table is skipped,
 * leftover `*_new` tables are dropped, and every DDL statement is written in
 * an `IF EXISTS` / `IF NOT EXISTS` style where PostgreSQL allows it.
 *
 * NOTE: the rename + constraint swaps should run inside a maintenance window
 * (or on a restored copy of the real database) because `stocks` /
 * `stock_ledgers` are briefly without foreign-key enforcement while the
 * child tables are switched over.
 */
class StockPartitioningService
{
    /**
     * Child tables that reference `stocks.id` and need a composite FK plus a
     * condition column. Each pair is [stock column, condition column].
     *
     * Must stay in sync with
     * App\Console\Commands\PreCheckStockPartitioning::$childTableMap.
     *
     * @var array<string, array<int, array{0: string, 1: string}>>
     */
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
        // Already carries a `stockCondition` column (default 'good'); the
        // values are still re-synced from `stocks` before the composite FK.
        'stock_custody_assignments' => [
            ['stockId', 'stockCondition'],
        ],
        'qc_failed_items' => [
            ['stockId', 'stockCondition'],
        ],
    ];

    /** Column type matching `stocks."stockCondition"` (string(20)). */
    private const CONDITION_COLUMN_TYPE = 'VARCHAR(20)';

    /** Suffix appended to objects that belong to the renamed legacy tables. */
    private const LEGACY_SUFFIX = '_legacy';

    /** Resolved database connection name (null = default connection). */
    private ?string $connection;

    /** When true every DDL/DML statement is only printed, never executed. */
    private bool $dryRun;

    /** Optional callback used by the Artisan command for console output. */
    private $logger;

    /** Every statement we generated, in execution order (also in dry-run). */
    private array $statements = [];

    /**
     * @param  callable|null  $logger  function(string $level, string $message)
     */
    public function __construct(?string $connection = null, bool $dryRun = false, ?callable $logger = null)
    {
        $this->connection = $connection;
        $this->dryRun = $dryRun;
        $this->logger = $logger;
    }

    /**
     * All SQL statements produced so far (executed or only planned).
     *
     * @return array<int, string>
     */
    public function getStatements(): array
    {
        return $this->statements;
    }

    // ---------------------------------------------------------------------
    // Public API
    // ---------------------------------------------------------------------

    /**
     * Convert `stocks` into a LIST-partitioned table on "stockCondition".
     *
     * @return array<string, mixed> summary (skipped flag, rows copied, ...)
     */
    public function partitionStocks(int $chunkSize = 10000): array
    {
        $this->assertPostgres();

        $summary = ['table' => 'stocks', 'skipped' => false, 'rows_copied' => 0];

        // ---- Guard clauses (idempotency) --------------------------------
        if ($this->isPartitioned('stocks')) {
            $this->log('"stocks" is already a partitioned table - skipping conversion.', 'warn');
            $summary['skipped'] = true;

            return $summary;
        }

        if (! $this->tableExists('stocks')) {
            throw new RuntimeException('Table "stocks" does not exist on this connection.');
        }

        if ($this->tableExists('stocks_old')) {
            throw new RuntimeException(
                '"stocks_old" already exists - a previous conversion looks incomplete. '
                . 'Verify row counts and drop it manually (or rerun with --drop-old) before continuing.'
            );
        }

        // ---- 0. Snapshot every view that touches stocks/stock_ledgers ----
        // Views bind to table OIDs; without recreation they would keep
        // reading from "stocks_old" after the rename.
        $views = $this->captureViews(['stocks', 'stock_ledgers']);
        $this->log('Captured ' . count($views) . ' view(s)/materialized view(s) for recreation.');

        // ---- 1. Drop leftovers from a previous failed run -----------------
        if ($this->tableExists('stocks_new')) {
            $this->log('Dropping leftover "stocks_new" from a previous run.', 'warn');
            $this->run('DROP TABLE IF EXISTS "stocks_new" CASCADE');
        }

        // ---- 2. Clone the schema as a partitioned table -------------------
        // INCLUDING CONSTRAINTS copies CHECK constraints (e.g. the enum
        // checks Laravel generated) and NOT NULLs; INCLUDING DEFAULTS copies
        // column defaults (the id default is overridden right after).
        // EXCLUDING INDEXES leaves PK/unique/plain indexes to us so they can
        // be rebuilt with the partition key included.
        $this->run(
            'CREATE TABLE "stocks_new" (LIKE "stocks" INCLUDING CONSTRAINTS INCLUDING DEFAULTS EXCLUDING INDEXES) '
            . 'PARTITION BY LIST ("stockCondition")',
            'Create partitioned clone of "stocks"'
        );

        // ---- 3. Dedicated sequence + id default ---------------------------
        $this->run('CREATE SEQUENCE IF NOT EXISTS "stocks_new_id_seq"');
        $this->run('ALTER TABLE "stocks_new" ALTER COLUMN "id" SET DEFAULT nextval(\'stocks_new_id_seq\')');
        $this->run('ALTER TABLE "stocks_new" ALTER COLUMN "id" SET NOT NULL');

        // ---- 4. Outbound FKs (products, sectors, companies, units, ...) ---
        // LIKE never copies foreign keys, so they are replayed manually.
        // Anything referencing stocks/stock_ledgers themselves is excluded -
        // that is handled by the composite-FK step.
        $this->copyForeignKeys('stocks', 'stocks_new', ['stocks', 'stock_ledgers']);

        // ---- 5. Partitions ------------------------------------------------
        $this->run('CREATE TABLE "stocks_good" PARTITION OF "stocks_new" FOR VALUES IN (\'good\')');
        $this->run('CREATE TABLE "stocks_used" PARTITION OF "stocks_new" FOR VALUES IN (\'used\')');
        // Safety net for any other/present-or-future stockCondition value.
        $this->run('CREATE TABLE "stocks_condition_default" PARTITION OF "stocks_new" DEFAULT');

        // ---- 6. Copy data in id-range chunks ------------------------------
        // Constraints/indexes are deliberately added AFTER the bulk copy:
        // rows land in the right partition without per-row index maintenance.
        $summary['rows_copied'] = $this->copyDataInChunks('stocks', 'stocks_new', $chunkSize);
        $this->resetSequence('stocks_new_id_seq', 'stocks_new');

        // The partition key is nullable on the legacy schema; normalize NULLs
        // to the column's own default ('good') before the composite PK forces
        // NOT NULL. The UPDATE transparently moves rows into stocks_good.
        $this->run(
            'UPDATE "stocks_new" SET "stockCondition" = \'good\' WHERE "stockCondition" IS NULL',
            'Normalize NULL stockCondition values to the column default'
        );

        // ---- 7. Composite PK + business unique key ------------------------
        // The PK must contain the partition key -> (id, "stockCondition").
        // `id` stays the leading column so Stock::find($id) keeps working.
        $this->run('ALTER TABLE "stocks_new" ADD PRIMARY KEY ("id", "stockCondition")');

        // The unique index backing the old constraint owns the name in the
        // schema-wide index namespace; move it aside so the new constraint
        // can keep the canonical name the application relies on.
        $this->renameIndexToLegacy('unique_stock_location_pool');
        $this->run(
            'ALTER TABLE "stocks_new" ADD CONSTRAINT "unique_stock_location_pool" UNIQUE '
            . '("productId", "sectorId", "batchNo", "lotNo", "stockCondition", "stockPool")'
        );

        // Non-unique secondary indexes are (re)built after the bulk copy -
        // far cheaper than maintaining them row-by-row.
        $this->copyNonUniqueIndexes('stocks', 'stocks_new');
        $this->run('ANALYZE "stocks_new"');

        // ---- 8. Child tables: condition columns + data + drop old FKs -----
        $this->prepareChildTables();

        // Warn about FKs to `stocks` that are NOT in the known child map;
        // they will keep pointing at `stocks_old` after the rename.
        $this->warnUncoveredStockReferences();

        // ---- 9. Drop views before the rename -------------------------------
        $this->dropViews($views);

        // ---- 10. Swap the tables ------------------------------------------
        $this->renameParent('stocks');

        // ---- 11. Composite FKs + auto-fill triggers on child tables -------
        $this->applyChildIntegrity();

        // ---- 12. Recreate views (regular first, then matviews) ------------
        $this->recreateViews($views);

        // ---- 13. Canonical sequence name ----------------------------------
        $this->finalizeSequences('stocks');

        $this->log('"stocks" conversion finished.', 'info');

        return $summary;
    }

    /**
     * Convert `stock_ledgers` into a HASH-partitioned table on
     * ("productId", "sectorId").
     *
     * @return array<string, mixed> summary (skipped flag, rows copied, ...)
     */
    public function partitionStockLedgers(int $chunkSize = 10000, int $partitionCount = 16): array
    {
        $this->assertPostgres();

        $partitionCount = max(1, min(1024, $partitionCount));
        $summary = [
            'table' => 'stock_ledgers',
            'skipped' => false,
            'rows_copied' => 0,
            'partitions' => $partitionCount,
        ];

        // ---- Guard clauses ------------------------------------------------
        if ($this->isPartitioned('stock_ledgers')) {
            $this->log('"stock_ledgers" is already a partitioned table - skipping conversion.', 'warn');
            $summary['skipped'] = true;

            return $summary;
        }

        if (! $this->tableExists('stock_ledgers')) {
            throw new RuntimeException('Table "stock_ledgers" does not exist on this connection.');
        }

        if ($this->tableExists('stock_ledgers_old')) {
            throw new RuntimeException(
                '"stock_ledgers_old" already exists - a previous conversion looks incomplete. '
                . 'Verify row counts and drop it manually (or rerun with --drop-old) before continuing.'
            );
        }

        // stock_ledgers is itself a child of `stocks`: the condition column,
        // back-fill and old-FK removal must happen BEFORE the clone so the
        // LIKE statement carries the column (and its data) into the new table.
        $this->prepareChildTable('stock_ledgers', [['stockId', 'stockCondition']]);

        // Other tables may hold single-column FKs into stock_ledgers(id)
        // (e.g. work_order_stock_movements.stockLedgerId). Those cannot be
        // expressed against the composite PK and will keep pointing at
        // stock_ledgers_old - flag them loudly for manual follow-up.
        $this->warnInboundForeignKeys('stock_ledgers');

        $views = $this->captureViews(['stocks', 'stock_ledgers']);
        $this->log('Captured ' . count($views) . ' view(s)/materialized view(s) for recreation.');

        if ($this->tableExists('stock_ledgers_new')) {
            $this->log('Dropping leftover "stock_ledgers_new" from a previous run.', 'warn');
            $this->run('DROP TABLE IF EXISTS "stock_ledgers_new" CASCADE');
        }

        // ---- Clone schema as hash-partitioned table -----------------------
        $this->run(
            'CREATE TABLE "stock_ledgers_new" (LIKE "stock_ledgers" INCLUDING CONSTRAINTS INCLUDING DEFAULTS EXCLUDING INDEXES) '
            . 'PARTITION BY HASH ("productId", "sectorId")',
            'Create partitioned clone of "stock_ledgers"'
        );

        // ---- Sequence + id default ----------------------------------------
        $this->run('CREATE SEQUENCE IF NOT EXISTS "stock_ledgers_new_id_seq"');
        $this->run('ALTER TABLE "stock_ledgers_new" ALTER COLUMN "id" SET DEFAULT nextval(\'stock_ledgers_new_id_seq\')');
        $this->run('ALTER TABLE "stock_ledgers_new" ALTER COLUMN "id" SET NOT NULL');

        // ---- Outbound FKs (products, sectors, companies, units, users, ...) -
        // The stockId -> stocks reference is deliberately excluded; it is
        // re-created as a composite FK after the rename.
        $this->copyForeignKeys('stock_ledgers', 'stock_ledgers_new', ['stocks', 'stock_ledgers']);

        // ---- Hash partitions -----------------------------------------------
        for ($i = 0; $i < $partitionCount; $i++) {
            $name = sprintf('stock_ledgers_p%02d', $i);
            $this->run(sprintf(
                'CREATE TABLE "%s" PARTITION OF "stock_ledgers_new" FOR VALUES WITH (MODULUS %d, REMAINDER %d)',
                $name,
                $partitionCount,
                $i
            ));
        }

        // ---- Copy data ------------------------------------------------------
        // Constraints/indexes are built after the bulk copy for speed.
        $summary['rows_copied'] = $this->copyDataInChunks('stock_ledgers', 'stock_ledgers_new', $chunkSize);
        $this->resetSequence('stock_ledgers_new_id_seq', 'stock_ledgers_new');

        // ---- Composite PK --------------------------------------------------
        $this->run('ALTER TABLE "stock_ledgers_new" ADD PRIMARY KEY ("id", "productId", "sectorId")');

        // ---- sourceKey uniqueness must include the partition key ----------
        $this->renameIndexToLegacy('stock_ledgers_sourcekey_unique');
        $this->run(
            'ALTER TABLE "stock_ledgers_new" ADD CONSTRAINT "stock_ledgers_sourcekey_unique" '
            . 'UNIQUE ("sourceKey", "productId", "sectorId")'
        );

        $this->copyNonUniqueIndexes('stock_ledgers', 'stock_ledgers_new');
        $this->run('ANALYZE "stock_ledgers_new"');

        // ---- Swap -----------------------------------------------------------
        $this->dropViews($views);
        $this->renameParent('stock_ledgers');

        // Composite (or fallback single-column) FK back to stocks + trigger.
        $this->applyChildIntegrityFor('stock_ledgers', [['stockId', 'stockCondition']]);

        // Hot-path index for StockLedgerService::recordTransaction()
        // (latest ledger for a product/sector pair).
        $this->run(
            'CREATE INDEX IF NOT EXISTS "idx_stock_ledgers_product_sector_id" '
            . 'ON "stock_ledgers" ("productId", "sectorId", "id" DESC)'
        );

        $this->recreateViews($views);
        $this->finalizeSequences('stock_ledgers');

        $this->log('"stock_ledgers" conversion finished.', 'info');

        return $summary;
    }

    /**
     * Drop `stocks_old` / `stock_ledgers_old` once the new tables are
     * verified. Counts are compared first; a mismatch aborts the drop.
     *
     * @return array<int, string> names of tables that were dropped
     */
    public function dropLegacyTables(): array
    {
        $dropped = [];

        foreach (['stocks', 'stock_ledgers'] as $table) {
            $legacy = $table . '_old';

            if (! $this->tableExists($legacy)) {
                continue;
            }

            if (! $this->tableExists($table)) {
                $this->log("Cannot drop \"{$legacy}\" - \"{$table}\" does not exist.", 'error');

                continue;
            }

            // Refuse to drop while other tables still hold FKs into the
            // legacy table - dropping would silently break referential checks.
            $blockers = $this->inboundForeignKeys($legacy);
            if ($blockers !== []) {
                $this->log(
                    "Cannot drop \"{$legacy}\" - foreign keys still reference it: "
                    . implode(', ', array_map(
                        fn ($b) => "{$b->table_name}.{$b->column_name} ({$b->constraint_name})",
                        $blockers
                    )),
                    'error'
                );

                continue;
            }

            $oldCount = $this->rowCount($legacy);
            $newCount = $this->rowCount($table);

            if ($oldCount !== $newCount) {
                $this->log(
                    "Row count mismatch for \"{$table}\" (new={$newCount}, legacy={$oldCount}) - "
                    . "keeping \"{$legacy}\" for investigation.",
                    'error'
                );

                continue;
            }

            $this->log("Dropping \"{$legacy}\" ({$oldCount} rows verified against \"{$table}\").");
            // Plain DROP TABLE - anything still depending on it should abort
            // the statement rather than cascade away silently.
            $this->run("DROP TABLE \"{$legacy}\"");
            $dropped[] = $legacy;

            // Make sure the new sequence ends up with the canonical name now
            // that the legacy table (and its owned sequence) is gone.
            $this->finalizeSequences($table);
        }

        return $dropped;
    }

    // ---------------------------------------------------------------------
    // Child-table integrity
    // ---------------------------------------------------------------------

    /**
     * For every mapped child table: add the condition column(s), back-fill
     * them from `stocks`, and drop the old single-column FKs to `stocks`.
     * Runs BEFORE the stocks rename while `stocks` is still the live table.
     */
    private function prepareChildTables(): void
    {
        foreach ($this->childTableMap as $table => $pairs) {
            $this->prepareChildTable($table, $pairs);
        }
    }

    /**
     * Add condition column(s) to one child table, back-fill them from
     * `stocks`, and drop the legacy single-column stock FKs.
     *
     * @param  array<int, array{0: string, 1: string}>  $pairs
     */
    private function prepareChildTable(string $table, array $pairs): void
    {
        if (! $this->tableExists($table)) {
            $this->log("Child table \"{$table}\" does not exist - skipping.", 'warn');

            return;
        }

        // Without `stocks` there is nothing to back-fill from and nothing the
        // single-column FKs could reference - only the columns can be added.
        $stocksAvailable = $this->tableExists('stocks');
        if (! $stocksAvailable) {
            $this->log('"stocks" is not present - condition columns will be added but not populated.', 'warn');
        }

        foreach ($pairs as [$stockColumn, $conditionColumn]) {
            if (! $this->columnExists($table, $stockColumn)) {
                $this->log("\"{$table}\".\"{$stockColumn}\" not found - skipping pair.", 'warn');

                continue;
            }

            // 1. Add the condition column if it is missing.
            if (! $this->columnExists($table, $conditionColumn)) {
                $this->run(
                    "ALTER TABLE \"{$table}\" ADD COLUMN \"{$conditionColumn}\" " . self::CONDITION_COLUMN_TYPE . ' NULL',
                    "Add \"{$conditionColumn}\" to \"{$table}\""
                );
            }

            if (! $stocksAvailable) {
                continue;
            }

            // 2. Back-fill from the parent stocks row. "stocks" here is still
            //    the original (unrenamed) table.
            $this->run(
                "UPDATE \"{$table}\" AS c SET \"{$conditionColumn}\" = s.\"stockCondition\" "
                . "FROM \"stocks\" AS s "
                . "WHERE c.\"{$stockColumn}\" = s.\"id\" "
                . "AND c.\"{$conditionColumn}\" IS DISTINCT FROM s.\"stockCondition\"",
                "Back-fill \"{$table}\".\"{$conditionColumn}\" from stocks"
            );

            // Rows without a stock reference must have a NULL condition so the
            // composite FK behaves exactly like the old nullable single FK.
            $this->run(
                "UPDATE \"{$table}\" SET \"{$conditionColumn}\" = NULL "
                . "WHERE \"{$stockColumn}\" IS NULL AND \"{$conditionColumn}\" IS NOT NULL"
            );

            // 3. Drop the legacy single-column FK on the stock column plus any
            //    composite FK left behind by a previous partial run.
            foreach ($this->singleColumnFksTo($table, 'stocks') as $fk) {
                if ($fk->column_name === $stockColumn && $fk->referenced_column === 'id') {
                    $this->run("ALTER TABLE \"{$table}\" DROP CONSTRAINT IF EXISTS \"{$fk->constraint_name}\"");
                }
            }
            $this->run("ALTER TABLE \"{$table}\" DROP CONSTRAINT IF EXISTS \"{$this->compositeFkName($table, $stockColumn)}\"");
        }
    }

    /**
     * After the rename: add composite FKs to the new `stocks` and install the
     * auto-fill triggers on every mapped child table.
     */
    private function applyChildIntegrity(): void
    {
        foreach ($this->childTableMap as $table => $pairs) {
            // stock_ledgers is handled by its own conversion when --table=all
            // (it is rebuilt from scratch); the composite FK added here is on
            // the soon-to-be-legacy table, which is harmless and keeps the
            // window FK-safe if the ledgers step is not run afterwards.
            $this->applyChildIntegrityFor($table, $pairs);
        }
    }

    /**
     * Add the composite FK ("stockCol", "condCol") -> stocks(id, "stockCondition")
     * and create the BEFORE INSERT/UPDATE trigger that derives the condition
     * column from `stocks`.
     *
     * @param  array<int, array{0: string, 1: string}>  $pairs
     */
    private function applyChildIntegrityFor(string $table, array $pairs): void
    {
        if (! $this->tableExists($table)) {
            return;
        }

        if (! $this->tableExists('stocks')) {
            $this->log('"stocks" is not present - skipping FK/trigger wiring for "' . $table . '".', 'warn');

            return;
        }

        // A composite FK requires UNIQUE(id, "stockCondition") on stocks -
        // only true once stocks is partitioned. Fall back to a plain FK so we
        // never leave a child table without referential checks.
        $canComposite = $this->hasUniqueConstraintOn('stocks', ['id', 'stockCondition']);

        if (! $canComposite) {
            $this->log(
                '"stocks" has no UNIQUE(id, "stockCondition") (not partitioned yet) - '
                . 'composite FKs on "' . $table . '" will be added as plain "stockId" FKs instead.',
                'warn'
            );
        }

        $validPairs = array_filter(
            $pairs,
            fn ($pair) => $this->columnExists($table, $pair[0]) && $this->columnExists($table, $pair[1])
        );

        if ($validPairs === []) {
            return;
        }

        foreach ($validPairs as [$stockColumn, $conditionColumn]) {
            if ($canComposite) {
                $fkName = $this->compositeFkName($table, $stockColumn);
                $this->run("ALTER TABLE \"{$table}\" DROP CONSTRAINT IF EXISTS \"{$fkName}\"");
                $this->run(
                    "ALTER TABLE \"{$table}\" ADD CONSTRAINT \"{$fkName}\" "
                    . "FOREIGN KEY (\"{$stockColumn}\", \"{$conditionColumn}\") "
                    . "REFERENCES \"stocks\" (\"id\", \"stockCondition\")",
                    "Composite FK {$table}.{$stockColumn} -> stocks(id, stockCondition)"
                );
            } else {
                // Plain fallback FK (same semantics as the original).
                $fkName = substr("{$table}_{$stockColumn}_foreign", 0, 63);
                $this->run("ALTER TABLE \"{$table}\" DROP CONSTRAINT IF EXISTS \"{$fkName}\"");
                $this->run(
                    "ALTER TABLE \"{$table}\" ADD CONSTRAINT \"{$fkName}\" "
                    . "FOREIGN KEY (\"{$stockColumn}\") REFERENCES \"stocks\" (\"id\")"
                );
            }
        }

        // One trigger function + trigger per table covering all stock columns.
        $this->createConditionTrigger($table, array_values($validPairs));
    }

    /**
     * Deterministic name for the composite stock FK on a child table.
     */
    private function compositeFkName(string $table, string $stockColumn): string
    {
        return substr("{$table}_{$stockColumn}_condition_foreign", 0, 63);
    }

    /**
     * Create/replace the trigger that keeps the condition column(s) in sync
     * with the referenced stocks row.
     *
     * @param  array<int, array{0: string, 1: string}>  $pairs
     */
    private function createConditionTrigger(string $table, array $pairs): void
    {
        $function = substr("trg_sync_stock_condition_{$table}", 0, 63);
        $trigger = substr("trg_{$table}_stock_condition", 0, 63);

        $body = '';
        foreach ($pairs as [$stockColumn, $conditionColumn]) {
            $body .= "    IF NEW.\"{$stockColumn}\" IS NULL THEN\n"
                . "        NEW.\"{$conditionColumn}\" := NULL;\n"
                . "    ELSE\n"
                . "        SELECT s.\"stockCondition\" INTO NEW.\"{$conditionColumn}\"\n"
                . "        FROM \"stocks\" AS s\n"
                . "        WHERE s.\"id\" = NEW.\"{$stockColumn}\";\n"
                . "        IF NOT FOUND THEN\n"
                . "            RAISE EXCEPTION 'stocks row % not found for {$table}.{$stockColumn}', NEW.\"{$stockColumn}\";\n"
                . "        END IF;\n"
                . "    END IF;\n";
        }

        // nowdoc: keeps the plpgsql $func$ dollar-quoting literal.
        $sql = sprintf(<<<'SQL'
CREATE OR REPLACE FUNCTION "%s"()
RETURNS trigger AS $func$
BEGIN
%s    RETURN NEW;
END;
$func$ LANGUAGE plpgsql;
SQL, $function, $body);

        $this->run($sql, "Trigger function for {$table}");
        $this->run("DROP TRIGGER IF EXISTS \"{$trigger}\" ON \"{$table}\"");
        $this->run(
            "CREATE TRIGGER \"{$trigger}\" BEFORE INSERT OR UPDATE ON \"{$table}\" "
            . "FOR EACH ROW EXECUTE FUNCTION \"{$function}\"()"
        );
    }

    // ---------------------------------------------------------------------
    // Schema cloning helpers
    // ---------------------------------------------------------------------

    /**
     * Replay every non-unique, non-PK index of $source onto $dest. The old
     * indexes are first renamed to <name>_legacy so the recreated indexes can
     * keep their canonical names (index names share a schema-wide namespace).
     * Unique indexes are skipped - unique constraints are added explicitly so
     * they can be widened with the partition key.
     */
    private function copyNonUniqueIndexes(string $source, string $dest): void
    {
        $indexes = $this->db()->select(
            'SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = ? AND tablename = ?',
            [$this->tableSchema($source) ?? 'public', $source]
        );

        // Unique constraints that are recreated explicitly elsewhere - they
        // must not show up in the "skipped" warning list.
        $handledUnique = ['unique_stock_location_pool', 'stock_ledgers_sourcekey_unique'];

        foreach ($indexes as $index) {
            $name = $index->indexname;
            $def = $index->indexdef;

            if (stripos($def, 'UNIQUE') !== false) {
                if (! in_array($name, $handledUnique, true)) {
                    $this->log(
                        "Skipping unique index \"{$name}\" on \"{$source}\" - unique indexes on a "
                        . 'partitioned table must include the partition key. Recreate manually if needed.',
                        'warn'
                    );
                }

                continue;
            }

            // Free the canonical index name on the legacy table.
            $this->renameIndexToLegacy($name);

            // Re-point "ON <schema>.<source>" to the new table.
            $newDef = preg_replace(
                '/\bON\s+(?:"?\w+"?\s*\.\s*)?"?' . preg_quote($source, '/') . '"?/i',
                'ON "' . $dest . '"',
                $def,
                1
            );

            if ($newDef === $def) {
                $this->log("Could not re-target index \"{$name}\" definition - skipping.", 'warn');

                continue;
            }

            $this->run($newDef, "Recreate index \"{$name}\" on \"{$dest}\"");
        }
    }

    /**
     * Replay every foreign key declared ON $source onto $dest, except FKs
     * that reference one of $excludeReferenced (those are handled by the
     * composite-FK step). Constraint names are per-table in PostgreSQL, so
     * the original names can be reused on the clone.
     *
     * @param  array<int, string>  $excludeReferenced
     */
    private function copyForeignKeys(string $source, string $dest, array $excludeReferenced): void
    {
        $fks = $this->db()->select(<<<'SQL'
            SELECT con.conname AS constraint_name,
                   ref.relname AS referenced_table,
                   pg_get_constraintdef(con.oid) AS definition
            FROM pg_constraint con
            JOIN pg_class rel ON rel.oid = con.conrelid
            JOIN pg_class ref ON ref.oid = con.confrelid
            WHERE con.contype = 'f'
              AND con.conislocal = true
              AND rel.relname = ?
            ORDER BY con.conname
        SQL, [$source]);

        foreach ($fks as $fk) {
            if (in_array($fk->referenced_table, $excludeReferenced, true)) {
                $this->log(
                    "Skipping FK \"{$fk->constraint_name}\" on \"{$source}\" -> "
                    . "\"{$fk->referenced_table}\" (handled by composite-FK step)."
                );

                continue;
            }

            $this->run(
                "ALTER TABLE \"{$dest}\" ADD CONSTRAINT \"{$fk->constraint_name}\" {$fk->definition}",
                "Copy FK \"{$fk->constraint_name}\" to \"{$dest}\""
            );
        }
    }

    /**
     * Copy $source into $dest in inclusive id-range chunks.
     * Returns the number of rows present in the source.
     */
    private function copyDataInChunks(string $source, string $dest, int $chunkSize): int
    {
        $bounds = $this->db()->selectOne(
            "SELECT MIN(\"id\") AS min_id, MAX(\"id\") AS max_id, COUNT(*) AS rows FROM \"{$source}\""
        );

        $total = (int) ($bounds->rows ?? 0);

        if ($total === 0 || $bounds->min_id === null) {
            $this->log("\"{$source}\" is empty - nothing to copy.");

            return 0;
        }

        // Same columns on both sides; intersect defensively in case the clone
        // picked up an extra column the source lacks (or vice versa).
        $columns = array_values(array_intersect(
            $this->getColumns($source),
            $this->getColumns($dest)
        ));
        $columnList = implode(', ', array_map(fn ($c) => '"' . $c . '"', $columns));

        $min = (int) $bounds->min_id;
        $max = (int) $bounds->max_id;
        $chunkSize = max(1, $chunkSize);

        for ($from = $min; $from <= $max; $from += $chunkSize) {
            $to = $from + $chunkSize - 1;
            $this->run(
                "INSERT INTO \"{$dest}\" ({$columnList}) "
                . "SELECT {$columnList} FROM \"{$source}\" "
                . "WHERE \"id\" >= {$from} AND \"id\" <= {$to} ORDER BY \"id\"",
                "Copy {$source} rows {$from}..{$to} into {$dest}"
            );
        }

        $this->log("Copied {$total} row(s) from \"{$source}\" to \"{$dest}\".");

        return $total;
    }

    /**
     * Point the new identity sequence at MAX(id) + 1.
     */
    private function resetSequence(string $sequence, string $table): void
    {
        $this->run(
            "SELECT setval('{$sequence}', COALESCE((SELECT MAX(\"id\") FROM \"{$table}\"), 0) + 1, false)",
            "Reset {$sequence} to MAX(id)+1"
        );
    }

    /**
     * Rename $table -> {$table}_old and {$table}_new -> $table.
     */
    private function renameParent(string $table): void
    {
        $this->run("ALTER TABLE \"{$table}\" RENAME TO \"{$table}_old\"");
        $this->run("ALTER TABLE \"{$table}_new\" RENAME TO \"{$table}\"");
    }

    /**
     * Make sure the new identity sequence ends up named {$table}_id_seq.
     * The old sequence is moved to {$table}_old_id_seq first (it is still
     * owned by the legacy table's id column, which keeps it functional and
     * means it is dropped automatically with the legacy table).
     */
    private function finalizeSequences(string $table): void
    {
        $new = "{$table}_new_id_seq";
        $canonical = "{$table}_id_seq";
        $legacy = "{$table}_old_id_seq";

        if (
            $this->sequenceExists($canonical)
            && ! $this->sequenceExists($legacy)
            && $this->sequenceOwnedBy($canonical, "{$table}_old")
        ) {
            $this->run("ALTER SEQUENCE \"{$canonical}\" RENAME TO \"{$legacy}\"");
        }

        if ($this->sequenceExists($new) && ! $this->sequenceExists($canonical)) {
            $this->run("ALTER SEQUENCE \"{$new}\" RENAME TO \"{$canonical}\"");
        } elseif ($this->sequenceExists($new)) {
            $this->log("Sequence \"{$canonical}\" already exists - keeping \"{$new}\".", 'warn');
        }
    }

    // ---------------------------------------------------------------------
    // View / materialized-view handling
    // ---------------------------------------------------------------------

    /**
     * Snapshot every regular view and materialized view (in the same schema
     * as the source tables) whose definition references one of $tables.
     * Definitions are captured via pg_get_viewdef() BEFORE any rename so the
     * literal table name in the stored text is still `stocks`/`stock_ledgers`.
     *
     * @param  array<int, string>  $tables
     * @return array<int, array{name: string, kind: string, definition: string, options: ?string, indexes: array<int, string>}>
     */
    private function captureViews(array $tables): array
    {
        $schema = $this->tableSchema($tables[0])
            ?? ($this->db()->selectOne('SELECT current_schema() AS s')->s ?? 'public');

        $pattern = '\\m(' . implode('|', array_map(fn ($t) => preg_quote($t, '/'), $tables)) . ')\\M';

        $rows = $this->db()->select(<<<'SQL'
            SELECT c.relname AS name,
                   c.relkind AS kind,
                   c.reloptions AS options,
                   pg_get_viewdef(c.oid) AS definition
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE c.relkind IN ('v', 'm')
              AND n.nspname = ?
              AND pg_get_viewdef(c.oid) ~ ?
            ORDER BY c.relkind, c.relname
        SQL, [$schema, $pattern]);

        $views = [];
        foreach ($rows as $row) {
            $views[$row->name] = [
                'name' => $row->name,
                'kind' => $row->kind === 'm' ? 'materialized_view' : 'view',
                'definition' => $row->definition,
                'options' => $this->normalizeRelOptions($row->options),
                'indexes' => $row->kind === 'm' ? $this->matviewIndexDefs($row->name, $schema) : [],
            ];
        }

        // Creation order = dependencies first; drop order = the reverse.
        return $this->sortViewsByDependency(array_values($views));
    }

    /**
     * Topologically sort captured views so that a view which selects from
     * another captured view is created after its dependency.
     *
     * @param  array<int, array<string, mixed>>  $views
     * @return array<int, array<string, mixed>>
     */
    private function sortViewsByDependency(array $views): array
    {
        if (count($views) < 2) {
            return $views;
        }

        $names = array_column($views, 'name');
        $list = implode(', ', array_map(fn ($n) => "'" . str_replace("'", "''", $n) . "'", $names));

        $deps = $this->db()->select(
            "SELECT DISTINCT dep.relname AS view_name, ref.relname AS depends_on
             FROM pg_rewrite rw
             JOIN pg_class dep ON dep.oid = rw.ev_class
             JOIN pg_depend d ON d.objid = rw.oid
                 AND d.classid = 'pg_rewrite'::regclass
                 AND d.refclassid = 'pg_class'::regclass
             JOIN pg_class ref ON ref.oid = d.refobjid
             WHERE dep.relname IN ({$list})
               AND ref.relname IN ({$list})
               AND dep.oid <> ref.oid"
        );

        // Kahn's algorithm.
        $inDegree = array_fill_keys($names, 0);
        $edges = [];
        foreach ($deps as $d) {
            $edges[$d->depends_on][] = $d->view_name;
            $inDegree[$d->view_name] = ($inDegree[$d->view_name] ?? 0) + 1;
        }

        $queue = array_keys(array_filter($inDegree, fn ($deg) => $deg === 0));
        $order = [];
        while ($queue !== []) {
            $node = array_shift($queue);
            $order[] = $node;
            foreach ($edges[$node] ?? [] as $next) {
                if (--$inDegree[$next] === 0) {
                    $queue[] = $next;
                }
            }
        }

        if (count($order) !== count($names)) {
            $this->log('Circular view dependency detected - falling back to discovery order.', 'warn');

            return $views;
        }

        $byName = [];
        foreach ($views as $v) {
            $byName[$v['name']] = $v;
        }

        return array_map(fn ($n) => $byName[$n], $order);
    }

    /**
     * Drop captured views, dependents first (reverse topological order).
     *
     * @param  array<int, array<string, mixed>>  $views
     */
    private function dropViews(array $views): void
    {
        foreach (array_reverse($views) as $view) {
            if ($view['kind'] === 'materialized_view') {
                $this->run("DROP MATERIALIZED VIEW IF EXISTS \"{$view['name']}\"", "Drop matview {$view['name']}");
            } else {
                $this->run("DROP VIEW IF EXISTS \"{$view['name']}\"", "Drop view {$view['name']}");
            }
        }
    }

    /**
     * Recreate captured views. Per spec: ALL regular views first (in
     * dependency order), then materialized views, then each matview's indexes
     * (unique indexes included - required for REFRESH ... CONCURRENTLY).
     *
     * @param  array<int, array<string, mixed>>  $views
     */
    private function recreateViews(array $views): void
    {
        $regular = array_values(array_filter($views, fn ($v) => $v['kind'] !== 'materialized_view'));
        $materialized = array_values(array_filter($views, fn ($v) => $v['kind'] === 'materialized_view'));

        // If a regular view (unexpectedly) depends on a materialized view it
        // will fail here - that ordering is mandated by the conversion spec.
        foreach ($regular as $view) {
            $with = $view['options'] ? " WITH ({$view['options']})" : '';
            $this->run(
                "CREATE OR REPLACE VIEW \"{$view['name']}\"{$with} AS {$view['definition']}",
                "Recreate view {$view['name']}"
            );
        }

        foreach ($materialized as $view) {
            $with = $view['options'] ? " WITH ({$view['options']})" : '';
            $this->run("DROP MATERIALIZED VIEW IF EXISTS \"{$view['name']}\"");
            $this->run(
                "CREATE MATERIALIZED VIEW \"{$view['name']}\"{$with} AS {$view['definition']} WITH DATA",
                "Recreate materialized view {$view['name']}"
            );

            foreach ($view['indexes'] as $indexDef) {
                $this->run($indexDef, "Recreate index on {$view['name']}");
            }
        }
    }

    /**
     * Index definitions belonging to a materialized view (for replay after
     * the matview is recreated).
     *
     * @return array<int, string>
     */
    private function matviewIndexDefs(string $matview, string $schema): array
    {
        $rows = $this->db()->select(
            'SELECT indexdef FROM pg_indexes WHERE schemaname = ? AND tablename = ? ORDER BY indexname',
            [$schema, $matview]
        );

        return array_map(fn ($r) => $r->indexdef, $rows);
    }

    /**
     * Convert pg_class.reloptions ('{opt=val,...}') to 'opt = val, ...'.
     */
    private function normalizeRelOptions(mixed $options): ?string
    {
        if ($options === null) {
            return null;
        }

        $raw = is_array($options) ? $options : explode(',', trim((string) $options, '{}'));
        $opts = array_filter(array_map('trim', $raw));

        return $opts === [] ? null : implode(', ', $opts);
    }

    // ---------------------------------------------------------------------
    // Introspection helpers
    // ---------------------------------------------------------------------

    private function tableExists(string $table): bool
    {
        return $this->db()->getSchemaBuilder()->hasTable($table);
    }

    private function columnExists(string $table, string $column): bool
    {
        return $this->db()->getSchemaBuilder()->hasColumn($table, $column);
    }

    private function isPartitioned(string $table): bool
    {
        return (bool) $this->db()->selectOne(<<<'SQL'
            SELECT 1 FROM pg_partitioned_table pt
            JOIN pg_class c ON c.oid = pt.partrelid
            WHERE c.relname = ?
        SQL, [$table]);
    }

    private function sequenceExists(string $sequence): bool
    {
        return (bool) $this->db()->selectOne(
            "SELECT 1 FROM pg_class WHERE relname = ? AND relkind = 'S'",
            [$sequence]
        );
    }

    private function indexExists(string $index): bool
    {
        return (bool) $this->db()->selectOne(
            "SELECT 1 FROM pg_class WHERE relname = ? AND relkind = 'i'",
            [$index]
        );
    }

    /**
     * The table that owns $sequence via an OWNED BY (deptype 'a') dependency,
     * or null when it is free-standing.
     */
    private function sequenceOwnedBy(string $sequence, string $table): bool
    {
        return (bool) $this->db()->selectOne(<<<'SQL'
            SELECT 1
            FROM pg_class s
            JOIN pg_depend d ON d.objid = s.oid
                AND d.classid = 'pg_class'::regclass
                AND d.refclassid = 'pg_class'::regclass
                AND d.deptype = 'a'
            JOIN pg_class t ON t.oid = d.refobjid
            WHERE s.relkind = 'S' AND s.relname = ? AND t.relname = ?
        SQL, [$sequence, $table]);
    }

    /**
     * Schema in which a relation lives (prefers the search-path-visible one).
     */
    private function tableSchema(string $table): ?string
    {
        $row = $this->db()->selectOne(<<<'SQL'
            SELECT n.nspname
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE c.relname = ? AND c.relkind IN ('r', 'p', 'v', 'm')
            ORDER BY pg_table_is_visible(c.oid) DESC
            LIMIT 1
        SQL, [$table]);

        return $row->nspname ?? null;
    }

    /**
     * @return array<int, string>
     */
    private function getColumns(string $table): array
    {
        $rows = $this->db()->select(<<<'SQL'
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = ? AND table_name = ?
            ORDER BY ordinal_position
        SQL, [$this->tableSchema($table) ?? 'public', $table]);

        return array_map(fn ($r) => $r->column_name, $rows);
    }

    private function rowCount(string $table): int
    {
        return (int) ($this->db()->selectOne("SELECT COUNT(*) AS c FROM \"{$table}\"")->c ?? 0);
    }

    /**
     * Single-column FKs on $table that reference $referenced.
     *
     * @return array<int, object>
     */
    private function singleColumnFksTo(string $table, string $referenced): array
    {
        return $this->db()->select(<<<'SQL'
            SELECT con.conname AS constraint_name,
                   att.attname AS column_name,
                   ratt.attname AS referenced_column
            FROM pg_constraint con
            JOIN pg_class rel ON rel.oid = con.conrelid
            JOIN pg_class ref ON ref.oid = con.confrelid
            JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
            JOIN pg_attribute ratt ON ratt.attrelid = con.confrelid AND ratt.attnum = con.confkey[1]
            WHERE con.contype = 'f'
              AND rel.relname = ?
              AND ref.relname = ?
              AND array_length(con.conkey, 1) = 1
        SQL, [$table, $referenced]);
    }

    /**
     * All FKs (any shape) that reference $table.
     *
     * @return array<int, object>
     */
    private function inboundForeignKeys(string $table): array
    {
        return $this->db()->select(<<<'SQL'
            SELECT rel.relname AS table_name,
                   att.attname AS column_name,
                   con.conname AS constraint_name
            FROM pg_constraint con
            JOIN pg_class rel ON rel.oid = con.conrelid
            JOIN pg_class ref ON ref.oid = con.confrelid
            JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY(con.conkey)
            WHERE con.contype = 'f' AND ref.relname = ?
            ORDER BY rel.relname, att.attname
        SQL, [$table]);
    }

    /**
     * True when $table has a PRIMARY KEY or UNIQUE constraint covering
     * exactly $columns (order-insensitive).
     *
     * @param  array<int, string>  $columns
     */
    private function hasUniqueConstraintOn(string $table, array $columns): bool
    {
        $rows = $this->db()->select(<<<'SQL'
            SELECT con.conkey
            FROM pg_constraint con
            JOIN pg_class rel ON rel.oid = con.conrelid
            WHERE con.contype IN ('p', 'u') AND rel.relname = ?
        SQL, [$table]);

        $wanted = $columns;
        sort($wanted);

        foreach ($rows as $row) {
            // conkey is a smallint[] of attribute numbers; resolve to names.
            $keyNums = array_map('intval', str_getcsv(trim((string) $row->conkey, '{}')));
            $cols = $this->db()->select(
                'SELECT attname FROM pg_attribute WHERE attrelid = ?::regclass AND attnum = ANY(?::smallint[])',
                [$table, '{' . implode(',', $keyNums) . '}']
            );
            $names = array_map(fn ($c) => $c->attname, $cols);
            sort($names);

            if ($names === $wanted) {
                return true;
            }
        }

        return false;
    }

    /**
     * Move an index (or the index backing a unique constraint) aside to
     * <name>_legacy so the new table can reuse the canonical name.
     */
    private function renameIndexToLegacy(string $index): void
    {
        if (! $this->indexExists($index)) {
            return;
        }

        $legacy = substr($index . self::LEGACY_SUFFIX, 0, 63);

        if ($this->indexExists($legacy)) {
            $this->log("Index \"{$legacy}\" already exists - leaving \"{$index}\" untouched.", 'warn');

            return;
        }

        $this->run("ALTER INDEX \"{$index}\" RENAME TO \"{$legacy}\"");
    }

    /**
     * Warn about single-column FKs to `stocks` on tables that are not covered
     * by the child map - they will silently keep pointing at stocks_old.
     */
    private function warnUncoveredStockReferences(): void
    {
        $fks = $this->inboundForeignKeys('stocks');
        $covered = [];
        foreach ($this->childTableMap as $table => $pairs) {
            $covered[$table] = array_map(fn ($p) => $p[0], $pairs);
        }

        foreach ($fks as $fk) {
            if (in_array($fk->column_name, $covered[$fk->table_name] ?? [], true)) {
                continue;
            }

            $this->log(
                "Unmapped FK {$fk->constraint_name} on {$fk->table_name}.{$fk->column_name} -> stocks "
                . 'will keep pointing at stocks_old. Add it to $childTableMap or fix manually.',
                'warn'
            );
        }
    }

    /**
     * Warn about FKs that reference the table being partitioned - they cannot
     * reference the composite PK and will remain bound to the *_old table.
     */
    private function warnInboundForeignKeys(string $table): void
    {
        foreach ($this->inboundForeignKeys($table) as $fk) {
            $this->log(
                "FK {$fk->constraint_name} on {$fk->table_name}.{$fk->column_name} references \"{$table}\" "
                . "- it will stay bound to \"{$table}_old\" after the rename and needs manual handling.",
                'warn'
            );
        }
    }

    // ---------------------------------------------------------------------
    // Low-level plumbing
    // ---------------------------------------------------------------------

    private function db(): ConnectionInterface
    {
        return DB::connection($this->connection);
    }

    private function assertPostgres(): void
    {
        if ($this->db()->getDriverName() !== 'pgsql') {
            throw new RuntimeException(
                'Stock partitioning requires PostgreSQL; current driver is "'
                . $this->db()->getDriverName() . '".'
            );
        }
    }

    /**
     * Record, print and (unless dry-run) execute a single SQL statement.
     * DB::unprepared() is used because several statements are PostgreSQL
     * specific DDL that cannot go through the prepared-statement layer.
     */
    private function run(string $sql, ?string $comment = null): void
    {
        $sql = trim($sql);
        if ($sql === '') {
            return;
        }

        if ($comment !== null) {
            $this->log($comment);
        }

        $this->statements[] = $sql;
        $this->log($sql . ';', 'sql');

        if ($this->dryRun) {
            return;
        }

        try {
            $this->db()->unprepared($sql);
        } catch (Throwable $e) {
            throw new RuntimeException(
                "Statement failed while partitioning:\n{$sql}\n\n{$e->getMessage()}",
                0,
                $e
            );
        }
    }

    private function log(string $message, string $level = 'info'): void
    {
        if ($this->logger !== null) {
            ($this->logger)($level, $message);

            return;
        }

        match ($level) {
            'warn' => Log::warning('[StockPartitioning] ' . $message),
            'error' => Log::error('[StockPartitioning] ' . $message),
            'sql' => Log::debug('[StockPartitioning] ' . $message),
            default => Log::info('[StockPartitioning] ' . $message),
        };
    }
}
