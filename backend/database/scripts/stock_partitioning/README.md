# Standalone SQL playbooks for stock partitioning

These SQL snippets are emergency fallbacks. The primary, tested, and repeatable
conversion path is the Laravel migration `2026_09_07_160000_partition_stock_tables.php`
and the `scm:partition-stock-tables` / `scm:verify-stock-partitioning` Artisan
commands. Use these scripts only when you cannot run Artisan.

## Files

- `00_preflight.sql` — inspect table sizes, row counts, condition distribution,
  soft-deleted rows, and orphaned references.
- `02_verify.sql` — quick post-conversion checks (partitioned status, partition
  names, row-count sanity, composite FK and trigger existence, view definition
  scan for `*_old` tables).

## Conversion DDL

The full conversion DDL is intentionally left out of these playbooks because it
is long, order-sensitive, and depends on the exact existing indexes, constraints,
views, and partition counts in the target database.

To obtain the exact DDL for a specific database state, run the conversion command
in dry-run mode and redirect the output to a file:

```powershell
docker exec -e DB_HOST=<pg-host> -e DB_DATABASE=<target-db> -e DB_USERNAME=postgres -e DB_PASSWORD=<pass> `
  -w /workspace/backend universal-docker-world-php83-1 `
  php artisan scm:partition-stock-tables --table=all --dry-run --chunk-size=10000 --ledger-partitions=16 > conversion.sql
```

Review the generated `conversion.sql`, then run it with `psql` or through the
Artisan command.
