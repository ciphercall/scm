-- Preflight SQL playbook for stock partitioning
-- Run with: psql -U <user> -d <db> -f 00_preflight.sql

\echo '=== Table sizes and row counts ==='
SELECT
    relname AS table_name,
    n_live_tup AS row_count,
    pg_size_pretty(pg_total_relation_size(relid)) AS total_size
FROM pg_stat_user_tables
WHERE relname IN ('stocks', 'stock_ledgers')
ORDER BY relname;

\echo '=== stocks condition distribution ==='
SELECT "stockCondition", COUNT(*) AS rows
FROM stocks
GROUP BY "stockCondition"
ORDER BY rows DESC;

\echo '=== NULL stockCondition in stocks ==='
SELECT COUNT(*) AS null_condition
FROM stocks
WHERE "stockCondition" IS NULL;

\echo '=== Soft-deleted stock rows ==='
SELECT COUNT(*) AS soft_deleted
FROM stocks
WHERE deleted_at IS NOT NULL;

\echo '=== stock_ledgers row count by product/sector hash ==='
SELECT (
    SELECT COUNT(*)
    FROM stock_ledgers
    WHERE "productId" IS NOT NULL AND "sectorId" IS NOT NULL
) AS hashable_rows,
(
    SELECT COUNT(*)
    FROM stock_ledgers
    WHERE "productId" IS NULL OR "sectorId" IS NULL
) AS non_hashable_rows;

\echo '=== Recommended hash partition count ==='
SELECT
    CASE
        WHEN total < 1000 THEN 4
        WHEN total < 10000 THEN 8
        WHEN total < 100000 THEN 16
        ELSE 32
    END AS recommended_hash_partitions
FROM (
    SELECT COUNT(*) AS total FROM stock_ledgers
) t;
