# Shade / Shed store stock import (scm-staging)

Set **good** and **used** available stock from workbook tabs **`1-4 Shade`** and **`5-6 Shad`** into **scm-staging** (`scm`). Fuzzy sector matching handles operator spelling (`Shade` / `Shad` / `Sheed` → DB `Shed`). Does **not** create products or change masters.

## Source

| Item | Value |
|------|--------|
| Workbook | `SCM Store Stock Info (1).xlsx` (Downloads) |
| Sheets | `1-4 Shade`, `5-6 Shad` only |
| Extracted CSV | [`sector-stock-import/masters/shade_store_stock_import.csv`](../../sector-stock-import/masters/shade_store_stock_import.csv) |

| Excel column | DB mapping |
|---|---|
| Item Code | Primary match key (`products.oldProductId`); fallback `products.productId` (P-codes) and name rules |
| Item Name | Match key only when `oldProductId` / map / `productId` fail (`products.productName`, case-insensitive) |
| Store Stock | `stockCondition=good`, `stockPool=available` — **set** qty |
| Store Stock (Use) | `stockCondition=used`, `stockPool=available` — **set** qty |
| Total Stock | Informational; extract sets `total_qty = good + used`; import adjusts if CSV total disagrees |

## Sector fuzzy matching

Excel tab `1-4 Shade` maps to DB sector `1-4 Shed` (id 29). Tab `5-6 Shad` maps to `5-6 Shed` (id 30) after restore.

Resolver ([`app/Support/ShadeStoreSectorResolver.php`](../app/Support/ShadeStoreSectorResolver.php)):

1. Extract range token (`1-4` → digits `14`, `5-6` → `56`)
2. Normalize names: `shade|shad|sheed|shed` → `shed`, strip non-alphanumeric
3. Score sectors: +10 range digits, +5 `shed`, +2 `store`
4. Pick highest score (≥10 required); abort on tie or no match
5. Override: `--sector-map="1-4 Shade=29;5-6 Shad=30"`

## Product match rules

**Priority:** `oldProductId` first; name rules only when legacy code does not match.

| Order | Rule | Label |
|---|---|---|
| 0 | `item_code` = `products.oldProductId` (trim, case-insensitive) | `old_product_id` |
| 0b | `--old-id-map=G1044=1910` (excel code → `products.id`) | `old_id_map` |
| 1 | `item_code` = `products.productId` when code looks like SCM `P…` id | `product_id_code` |
| 2 | Unique name (case-insensitive) | `unique_name` |
| 3 | SKU trailing digits = `products.id` + name match | `sku_suffix_id` |
| 4 | Elimination (one free product with that name) | `elimination` |

Unmatched product rows are skipped and logged (`db_old_id_hits`, `db_name_hits`). Rows where `total ≠ good + used` are **adjusted** to `good + used` and imported (`TOTAL_ADJUSTED` in dry-run output).

Re-analyze unmatched rows:

```powershell
python sector-stock-import\_reanalyze_shade_unmatched.py
```

Output: [`sector-stock-import/masters/shade_store_unmatched_reanalysis.xlsx`](../../sector-stock-import/masters/shade_store_unmatched_reanalysis.xlsx)

## Commands

```powershell
# 1) Extract CSV from workbook
python sector-stock-import\_extract_shade_store_stock.py --xlsx "%USERPROFILE%\Downloads\SCM Store Stock Info (1).xlsx"

# 2) Dry-run then import (scm-staging image includes command after build)
docker exec scm-staging-api-1 php artisan scm:import-shade-store-stock /tmp/shade_store_stock_import.csv --dry-run
docker cp sector-stock-import\masters\shade_store_stock_import.csv scm-staging-api-1:/tmp/shade_store_stock_import.csv
docker exec scm-staging-api-1 php artisan scm:import-shade-store-stock /tmp/shade_store_stock_import.csv

# 3) Verify CSV vs DB
python sector-stock-import\_verify_shade_store_stock.py
```

Artisan: `scm:import-shade-store-stock` (delegates to `scm:import-sector-stock`)  
Implementation: [`app/Console/Commands/ImportShadeStoreStockFromCsv.php`](../app/Console/Commands/ImportShadeStoreStockFromCsv.php)  
Canonical docs: [SECTOR_STOCK_IMPORT.md](SECTOR_STOCK_IMPORT.md)

## Restore + backup (staging)

```powershell
# Backup before restore
docker exec scm-staging-postgres-1 pg_dump -U postgres -Fc -f /tmp/scm-pre-shade.dump scm
docker cp scm-staging-postgres-1:/tmp/scm-pre-shade.dump .\scm-deploy\backups\scm-staging-pre-shade-YYYYMMDD.dump

# Restore production dump then migrate
powershell -ExecutionPolicy Bypass -File .\scm-deploy\scripts\seed-or-restore.ps1 -Mode restore -DumpPath "c:\Users\ciphe\Downloads\scm-latest (1).dump"
```

## Verify (example)

```sql
SELECT p."productName", sec.name, s."stockCondition", s.quantity
FROM stocks s
JOIN products p ON p.id = s."productId"
JOIN sectors sec ON sec.id = s."sectorId"
WHERE s."sectorId" IN (29, 30)
  AND s."stockPool" = 'available' AND s.deleted_at IS NULL
  AND p."productName" IN ('Bed Sheet Single', 'Blankett Lep')
ORDER BY sec.name, p."productName", s."stockCondition";
```

Expected: 1-4 Shed Bed Sheet Single good=7 used=35; Blankett Lep good=11 used=34; 5-6 Shed Bed Sheet Single good=9 used=12; Blankett Lep good=3 used=12.

## Last run (2026-08-27)

- Full workbook import via `legacy_store_stock_import.csv`: **20,201** product rows synced across **22** tabs with data; **35** unmatched (see `legacy_store_stock_import_skips.xlsx`)
- Staging DB: sector id **42** renamed `Feed Mill 3` → `Feed Mill-3 (Mono)` (approved); `scm:backfill-old-product-ids` before import
- Pre-import backup: `scm-deploy/backups/scm-staging-pre-legacy-stock-20260827.dump`

## Previous run (2026-08-27)

- `oldProductId` match pass added as **first** priority before name rules
- Re-analysis: 32 of 37 prior skips resolve via `oldProductId`; 5 rows remain (Fe224, G1044×2, GE1677×2)
- After matcher update, dry-run `skipped_unmatched` expected **5** (without manual map)
- Total qty: **good + used** drive stock sync; **6** rows with Excel total mismatch are adjusted and imported (`total_qty_adjusted=6`, `synced_or_would_sync=2485`)

## Previous run (2026-08-26)

- Restored `scm-latest (1).dump`, migrated
- Imported **2446** product rows (37 unmatched products, 6 total-column skips)
- Bulk verify: **2444** product-sector pairs matched DB (last CSV row wins per product per sector)
