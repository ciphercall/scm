# Sector stock import (canonical)

Set **good** and **used** available stock from per-sector CSV into SCM. **oldProductId match first**; name rules only when legacy id fails.

## Canonical CSV

Path: [`sector-stock-import/masters/sector_stock_import.csv`](../../sector-stock-import/masters/sector_stock_import.csv)

| Column | Purpose |
|---|---|
| `sector_tab` | Sheet/tab name → sector resolution |
| `old_product_id` | Primary match (`products.oldProductId`) |
| `product_sku` | SCM `productId` when `P…` pattern |
| `product_name` | Name fallback passes |
| `good_qty` | `stockCondition=good`, set qty |
| `used_qty` | `stockCondition=used`, set qty |
| `total_qty` | Informational; if it disagrees with `good_qty + used_qty`, import **adjusts** total and logs `TOTAL_ADJUSTED` (stock write uses good/used only) |

Legacy shade CSV (`item_code`, `item_name`, `sector_tab`) is normalized automatically.

## Match priority

| Order | Rule | Label |
|---|---|---|
| 0 | `old_product_id` / `item_code` → `products.oldProductId` | `old_product_id` |
| 0b | `--old-id-map=G1044=1910` | `old_id_map` |
| 1 | `product_sku` = `products.productId` (P-codes) | `product_id_code` |
| 2–4 | unique name → sku suffix + name → elimination | `unique_name`, `sku_suffix_id`, `elimination` |

## Artisan command

```
scm:import-sector-stock {csv} {--dry-run} {--company-id=} {--sector-map=} {--old-id-map=} {--strict}
```

- Default: **lenient** — skip unmatched rows, log counts; total qty mismatches are **auto-adjusted** (not skipped)
- `--strict`: abort on any unmatched row
- `--sector-map`: required when a tab name matches both an `approved` and a `pending` sector. The resolver picks the first non-deleted match, so pass explicit ids for the approved records, e.g. `"Ashra(farm)=68;Fertilizer Plant 1=66"`.

Implementation: [`app/Console/Commands/ImportSectorStockFromCsv.php`](../app/Console/Commands/ImportSectorStockFromCsv.php)  
Matcher: [`app/Support/SectorStockProductMatcher.php`](../app/Support/SectorStockProductMatcher.php)  
Sector resolver: [`app/Support/SectorNameResolver.php`](../app/Support/SectorNameResolver.php)

## Operator workflow (collection template)

1. `python sector-stock-import\_export_scm_masters.py`
2. `python sector-stock-import\_build_sector_stock_xlsx.py`
3. Operators fill sector tabs → export xlsx
4. `python sector-stock-import\_extract_sector_collection_stock.py`
5. Dry-run → review skips → import

See [`sector-stock-import/OPERATOR_STOCK_IMPORT.md`](../../sector-stock-import/OPERATOR_STOCK_IMPORT.md).

## Alternate: SCM Store Stock Info (full workbook)

`python sector-stock-import\_extract_legacy_store_stock.py` → `masters/legacy_store_stock_import.csv` → `scm:import-sector-stock`.

Run `python sector-stock-import\_align_sector_names_from_legacy.py --apply` first so `sectors.name` matches Excel worksheet tabs exactly (no `--sector-map` needed). Feed Mill-2 sectors consolidate to id **11** `Feed Mill-2 Depot (Sadhin)` with stock zeroed; id **12** declined.

See [`sector-stock-import/README.md`](../../sector-stock-import/README.md) § SCM Store Stock Info.

## Alternate: SCM Shade/Shad tabs only

`scm:import-shade-store-stock` delegates to this command. See [SHADE_STORE_STOCK_IMPORT.md](SHADE_STORE_STOCK_IMPORT.md).

## Commands (scm-staging)

```powershell
python sector-stock-import\_extract_sector_collection_stock.py
docker cp sector-stock-import\masters\sector_stock_import.csv scm-staging-api-1:/tmp/sector_stock_import.csv
docker exec scm-staging-api-1 php artisan scm:import-sector-stock /tmp/sector_stock_import.csv --dry-run
docker exec scm-staging-api-1 php artisan scm:import-sector-stock /tmp/sector_stock_import.csv
python sector-stock-import\_verify_sector_stock.py
python sector-stock-import\_export_sector_import_skips.py
```

## Related imports

- Sheet1 good-only strict: `scm:import-sheet-stock` — [SHEET1_STOCK_IMPORT.md](SHEET1_STOCK_IMPORT.md)
- New products: `scm:import-new-products` — [NEW_PRODUCTS_SHEET_IMPORT.md](NEW_PRODUCTS_SHEET_IMPORT.md)
- Central-office transport + Family Quarter: `scm:apply-transport-family-stock` — [TRANSPORT_FAMILY_STOCK_IMPORT.md](TRANSPORT_FAMILY_STOCK_IMPORT.md)

## Central-office transport + Family Quarter (guarded absolute set)

`scm:apply-transport-family-stock` reads `database/data/Update_Transport_20.10.2026.csv` and `database/data/Family_Quarter.csv` and sets the exact good/used stock for the central office transport rows and the Family Quarter sector. Unlike `scm:import-sector-stock`, it:

- normalizes/prefix-matches product names (so `Radiator fan - For Vehicle` finds `Radiator Fan - For Vehicle - For Transport` instead of creating a duplicate);
- preserves real custody, skips products with open documents, and consolidates duplicate canonical good rows;
- writes one balancing `adjustment_in`/`adjustment_out` ledger row per changed pair;
- is idempotent by CSV hash (`--force` for a manual re-run).

The production updater dispatches it automatically from migration `2026_10_24_120000_dispatch_apply_transport_family_stock`. See the full runbook above.
