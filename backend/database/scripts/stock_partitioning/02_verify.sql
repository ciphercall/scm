-- Post-conversion verification SQL playbook for stock partitioning
-- Run with: psql -U <user> -d <db> -f 02_verify.sql

\echo '=== Are stocks and stock_ledgers partitioned? ==='
SELECT c.relname, pt.partstrat
FROM pg_class c
JOIN pg_partitioned_table pt ON pt.partrelid = c.oid
WHERE c.relname IN ('stocks', 'stock_ledgers')
ORDER BY c.relname;

\echo '=== stock partitions ==='
SELECT p.relname AS parent, c.relname AS partition
FROM pg_inherits i
JOIN pg_class c ON c.oid = i.inhrelid
JOIN pg_class p ON p.oid = i.inhparent
WHERE p.relname = 'stocks'
ORDER BY c.relname;

\echo '=== stock_ledger partitions ==='
SELECT p.relname AS parent, c.relname AS partition
FROM pg_inherits i
JOIN pg_class c ON c.oid = i.inhrelid
JOIN pg_class p ON p.oid = i.inhparent
WHERE p.relname = 'stock_ledgers'
ORDER BY c.relname;

\echo '=== Row counts (parent only, not partitions) ==='
SELECT 'stocks' AS table_name, COUNT(*) AS rows FROM stocks
UNION ALL
SELECT 'stock_ledgers', COUNT(*) FROM stock_ledgers;

\echo '=== Composite foreign keys to stocks(id, stockCondition) ==='
SELECT conrelid::regclass AS child_table, conname, pg_get_constraintdef(oid) AS def
FROM pg_constraint
WHERE contype = 'f'
  AND conislocal = true
  AND pg_get_constraintdef(oid) LIKE '%REFERENCES stocks(id, "stockCondition")%'
ORDER BY conrelid::regclass::text;

\echo '=== Condition-sync triggers on child tables ==='
SELECT c.relname AS table_name, t.tgname, p.proname
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE NOT t.tgisinternal
  AND c.relname IN (
    'stock_ledgers',
    'stock_reservations',
    'stock_transfer_items',
    'material_issue_items',
    'wastage_items',
    'cycle_counts',
    'count_adjustment_items',
    'quarantine_items',
    'warranty_claim_items',
    'stock_custody_assignments',
    'qc_failed_items'
  )
ORDER BY c.relname, t.tgname;

\echo '=== Partition pruning: stockCondition = good ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT * FROM stocks WHERE "stockCondition" = 'good' LIMIT 1;

\echo '=== Partition pruning: productId + sectorId ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
SELECT * FROM stock_ledgers WHERE "productId" = 1 AND "sectorId" = 1 LIMIT 1;

\echo '=== Views still referencing *_old tables ==='
SELECT c.relname AS view_name, pg_get_viewdef(c.oid, true) AS def
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('v', 'm')
  AND pg_get_viewdef(c.oid, true) LIKE '%_old%'
ORDER BY c.relname;
