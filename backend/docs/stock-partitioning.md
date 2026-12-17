# SCM Stock Table Partitioning

This document describes the PostgreSQL declarative partitioning that was applied to the two largest/hottest stock tables: `stocks` and `stock_ledgers`.

## Why partition?

- `stocks` had grown to ~98k rows and was the single largest table in the SCM module.
- The client requested that the stock-related tables be distributed across multiple tables to reduce the load on a single table.
- PostgreSQL native declarative partitioning keeps the data on one logical table while spreading rows across child partitions.

## Partitioning design

| Table | Partition key | Strategy | Partitions |
|-------|---------------|----------|------------|
| `stocks` | `stockCondition` | LIST | `stocks_good`, `stocks_used`, `stocks_condition_default` |
| `stock_ledgers` | `productId`, `sectorId` | HASH | `stock_ledgers_p00` ... `stock_ledgers_p15` (default 16) |

### Why these keys?

- `stocks` is queried and joined heavily by `stockCondition` (`good` vs `used`). LIST partitioning lets a filter on `stockCondition` prune to a single partition.
- `stock_ledgers` is looked up by `(productId, sectorId)` for the latest ledger row. HASH partitioning by that pair spreads write load and still allows partition pruning for product/sector queries.

## What changed in the schema?

- `stocks` primary key is now `(id, stockCondition)` (a primary key on a partitioned table must include the partition key).
- `stock_ledgers` primary key is now `(id, productId, sectorId)`.
- All child tables that had a foreign key to `stocks(id)` now have a composite FK `(stockId, stockCondition)` that references `stocks(id, stockCondition)`.
- Each child table gained a matching `*Condition` column (e.g. `usedStockCondition`, `holdStockCondition`).
- PostgreSQL `BEFORE INSERT/UPDATE` triggers derive the condition column from the referenced `stocks` row automatically, so existing application code only needs to set `stockId`.
- All `stocks`/`stock_ledgers` related views were captured, dropped, and recreated against the new partitioned tables.

## No data loss

- Every `stocks.id` value is preserved.
- Soft-deleted stock rows are copied into the new partitioned table and remain soft-deleted.
- All dependent child rows and ledger rows are preserved.
- Identity sequences are reset to `MAX(id) + 1` so the next application insert receives a fresh id.

## Conversion workflow

The conversion is fully scripted and idempotent. It can be rerun on a restored/future dump.

### 1. Pre-check / baseline

```powershell
docker exec -e DB_HOST=<pg-host> -e DB_DATABASE=<source-db> -e DB_USERNAME=postgres -e DB_PASSWORD=<pass> `
  -w /workspace/backend universal-docker-world-php83-1 `
  php artisan scm:partitioning-pre-check
```

This writes a baseline JSON to `/tmp/partition-baseline.json`.

### 2. Convert

Preferred — as a Laravel migration (recommended for CI/CD and stack rebuilds):

```powershell
powershell -ExecutionPolicy Bypass -File "..\Universal Docker World\udw.ps1" `
  -Action exec -PhpVersion 8.3 -Project backend `
  php artisan migrate --force
```

Or manually (useful for testing a copy before touching staging/production):

```powershell
docker exec -e DB_HOST=<pg-host> -e DB_DATABASE=<target-db> -e DB_USERNAME=postgres -e DB_PASSWORD=<pass> `
  -w /workspace/backend universal-docker-world-php83-1 `
  php artisan scm:partition-stock-tables --table=all --chunk-size=10000 --ledger-partitions=16
```

Options:

| Option | Meaning |
|--------|---------|
| `--table=stocks` | Partition only `stocks` |
| `--table=stock_ledgers` | Partition only `stock_ledgers` |
| `--table=all` | Partition both |
| `--chunk-size=N` | Copy rows in `id` range chunks of size `N` |
| `--ledger-partitions=N` | Number of HASH partitions for `stock_ledgers` (default 16) |
| `--drop-old` | Drop the legacy `*_old` tables after verification |
| `--dry-run` | Print every SQL statement without executing |

### 3. Verify

```powershell
docker exec -e DB_HOST=<pg-host> -e DB_DATABASE=<target-db> -e DB_USERNAME=postgres -e DB_PASSWORD=<pass> `
  -w /workspace/backend universal-docker-world-php83-1 `
  php artisan scm:verify-stock-partitioning --baseline=/tmp/partition-baseline.json
```

The verifier checks:

- Row counts match the baseline for `stocks`, `stock_ledgers`, and every dependent table.
- Both tables are partitioned.
- Expected partitions exist.
- Composite foreign keys and condition-sync triggers exist.
- Partition pruning works for `stockCondition` and `(productId, sectorId)` filters.
- No views still reference `*_old` tables.

### 4. Drop old tables (after verification)

```powershell
docker exec -e DB_HOST=<pg-host> -e DB_DATABASE=<target-db> -e DB_USERNAME=postgres -e DB_PASSWORD=<pass> `
  -w /workspace/backend universal-docker-world-php83-1 `
  php artisan scm:partition-stock-tables --drop-old
```

Or the migration already runs with `--drop-old` enabled.

## Rollback

The migration's `down()` method is intentionally not implemented because the conversion re-creates tables, re-adds constraints, and re-creates views. If you need to revert, restore the pre-migration database backup or the `*_old` tables before `--drop-old` was run.

## Files involved

- `app/Console/Commands/PreCheckStockPartitioning.php` — baseline inspection.
- `app/Console/Commands/PartitionStockTables.php` — conversion entry point.
- `app/Console/Commands/VerifyStockPartitioning.php` — post-conversion verification.
- `app/Services/StockPartitioningService.php` — DDL logic shared by the command and migration.
- `database/migrations/2026_09_07_160000_partition_stock_tables.php` — migration wrapper.
- `database/scripts/stock_partitioning/` — standalone SQL playbooks.

## Notes for future dumps

When the client provides an updated production dump:

1. Restore it into a fresh database copy.
2. Run `scm:partitioning-pre-check` to generate a fresh baseline.
3. Run `php artisan migrate --force` (or `scm:partition-stock-tables`) to convert.
4. Run `scm:verify-stock-partitioning --baseline=/tmp/partition-baseline.json`.
5. Only after verification passes, consider running on the real database.
