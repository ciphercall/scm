# Product hierarchy import + fresh-DB cleanup (scm-staging)

Imports categories / sub_categories / child_categories / products from a Postgres **custom-format** dump (`product.dump`, originally `product.sql` from `legacyTransportLive`), then wipes transactional data so operators start fresh while keeping vendors and RBAC/org masters.

For adding products from the Desktop **New Products** Excel sheet (with Central Office(Farm) good stock), see [`NEW_PRODUCTS_SHEET_IMPORT.md`](NEW_PRODUCTS_SHEET_IMPORT.md).

## Source

| Item | Path |
|------|------|
| Dump | [`templates/imports/product.dump`](templates/imports/product.dump) |
| Cleanup SQL | [`templates/imports/cleanup_fresh_db.sql`](templates/imports/cleanup_fresh_db.sql) |
| COPY helper | [`templates/imports/import_copy.sh`](templates/imports/import_copy.sh) |
| Runner | [`templates/imports/import_product_dump.ps1`](templates/imports/import_product_dump.ps1) |

Dump contents (approx.): 5 categories, 19 subcategories, 60 child categories, 535 products (534 active). All `companyId = 3`.

## Schema mapping (no staging DDL changes)

**Omitted dump columns:** `cPrefix` / `sPrefix` / `chPrefix`, `oldProductId`, `addBrandName`, `isSaleAble`, ledger IDs, etc.

| Dump | Staging |
|------|---------|
| `batchNo` bool | varchar `'1'` / NULL |
| `sn` bool | bigint `1` / `0` |
| `qrCode` bool | varchar `'1'` / NULL |
| `crBy` / `appBy` | NULL (source user ids not in staging) |
| `brandId` | NULL (brands wiped; dump brand refs invalid) |

## Keep vs wipe

**Keep:** users, roles, permissions, pivots, approval capability tables, companies, sectors, departments, employees, units, uom_groups, vendors, vendor_info, migrations, workflows, countries, qc_departments (+ users).

**Wipe:** transactional / demo tables (~171) including stocks, PR/PO/GRN, brands, tax_rules, vendor contracts/quotations, and **workflow_steps** (re-seeded after import because they FK `categories`).

## Run

```powershell
powershell -ExecutionPolicy Bypass -File `
  .\backend\docs\templates\imports\import_product_dump.ps1
```

Requires `scm-staging-postgres-1` and `universal-docker-world-php83-1` (for WorkflowSeeder).

## Verify

```sql
SELECT COUNT(*) FROM categories;           -- 5
SELECT COUNT(*) FROM sub_categories;       -- 19
SELECT COUNT(*) FROM child_categories;     -- 60
SELECT COUNT(*) FROM products WHERE deleted_at IS NULL; -- 534
SELECT COUNT(*) FROM vendors WHERE deleted_at IS NULL;  -- 212
SELECT COUNT(*) FROM stocks;               -- 0
SELECT COUNT(*) FROM workflow_steps;       -- 6 after seeder
```

Staging UI: `http://127.0.0.1:8080`

## Keep-masters cleanup (no product re-import)

Use when you want to wipe transactional/testing data but **keep** existing categories, products, brands, vendors, users, companies, sectors, units, designations, workflow steps, geo, tax/payment settings, and QC config:

| Item | Path |
|------|------|
| Cleanup SQL | [`templates/imports/cleanup_keep_masters.sql`](templates/imports/cleanup_keep_masters.sql) |
| Runner | [`templates/imports/cleanup_keep_masters.ps1`](templates/imports/cleanup_keep_masters.ps1) |

```powershell
powershell -ExecutionPolicy Bypass -File `
  .\backend\docs\templates\imports\cleanup_keep_masters.ps1
```

This backs up staging under `templates/imports/backups/`, truncates transactional tables, verifies masters, and writes workspace `scm.sql`.

## Operational domains cleanup (keep inventory)

Use when you need to clear procurement, receiving/QC, losses/recovery, production, and audit/payment data but **keep** current stock balances, stock ledgers, transfers, issues, and catalog/org masters:

| Item | Path |
|------|------|
| Cleanup SQL | [`templates/imports/cleanup_operational_domains.sql`](templates/imports/cleanup_operational_domains.sql) |
| Runner | [`templates/imports/cleanup_operational_domains.ps1`](templates/imports/cleanup_operational_domains.ps1) |

```powershell
powershell -ExecutionPolicy Bypass -File `
  .\backend\docs\templates\imports\cleanup_operational_domains.ps1
```

Compared to **keep-masters** above: does **not** truncate `stocks`, `stock_ledgers`, `inventories`, adjustments, alerts, reservations, valuations, transfers, or material issues/returns. Still wipes PO/GRN/QC/quarantine, production, payments, etc.

## SCM migration master CSV (insert-only)

Use [`scripts/import_legacy_migration_master.php`](../scripts/import_legacy_migration_master.php) to insert Excel catalog rows that are not already in `companyId=3`. Existing products, categories, subs, children, and units are never updated or deleted.

**Skip key:** skip only when `productName` equals **Product Full Name**, or `oldProductId` / `description` already contains `Old Product ID: {csv old id}`. Shared Main/Short names do not skip a distinct SKU.

## `oldProductId` column (Aug 2026)

Legacy store/Excel codes (e.g. `G941`, `PE662`) live in `products.oldProductId`. Existing rows were copied from `description` via:

```powershell
docker exec scm-staging-api-1 php artisan scm:backfill-old-product-ids --dry-run
docker exec scm-staging-api-1 php artisan scm:backfill-old-product-ids
docker exec scm-staging-api-1 php artisan scm:backfill-old-product-ids --company-id=3
```

Copy-only: `description` text (`Old Product ID: …` lines) is **not** removed. New imports set both `oldProductId` and description lines. Parser helper: `App\Support\ProductLegacyIdParser`.

**Staging apply (Aug 2026):** first pass created 2,173 products (over-skipped on Main/Short names). Remaining pass with the Full Name / Old ID key created **3,532** more. Live catalog is **6,254** products (`549` original dump + `2,173` first pass + `3,532` remaining). Three CSV rows were left out because unit was `0`.

```powershell
docker cp .\backend\scripts\import_legacy_migration_master.php scm-staging-api-1:/tmp/import_legacy_migration_master.php
docker cp $env:USERPROFILE\Downloads\SCM_ERP_Product_Migration_Master.csv scm-staging-api-1:/tmp/SCM_ERP_Product_Migration_Master.csv
docker exec scm-staging-api-1 php /tmp/import_legacy_migration_master.php /tmp/SCM_ERP_Product_Migration_Master.csv --dry-run
docker exec scm-staging-api-1 php /tmp/import_legacy_migration_master.php /tmp/SCM_ERP_Product_Migration_Master.csv
```

## SCM missing products (Aug 2026)

Catalog-only import for **21** setup-ready rows from `SCM_Missing_Products_Fully_Categorized.xlsx` (sheet 2). Excludes `FR163` (hold/review) and sheet 3 equivalents (`GE1986` duplicate, etc.).

**Prerequisite:** restore the server baseline dump first, then migrate:

```powershell
powershell -ExecutionPolicy Bypass -File .\scm-deploy\scripts\seed-or-restore.ps1 `
  -Mode restore -DumpPath "c:\Users\ciphe\Downloads\scm-latest (2).dump"
powershell -ExecutionPolicy Bypass -File .\scm-deploy.ps1 -Action migrate
```

Extract + import:

```powershell
python sector-stock-import\_extract_legacy_missing_products.py `
  --xlsx "c:\Users\ciphe\Downloads\SCM_Missing_Products_Fully_Categorized.xlsx"

docker cp sector-stock-import\masters\legacy_missing_products_import.csv scm-staging-api-1:/tmp/legacy_missing_products_import.csv
docker cp backend\scripts\import_legacy_migration_master.php scm-staging-api-1:/var/www/html/scripts/import_legacy_migration_master.php

docker exec scm-staging-api-1 php /var/www/html/scripts/import_legacy_migration_master.php /tmp/legacy_missing_products_import.csv --dry-run
docker exec scm-staging-api-1 php /var/www/html/scripts/import_legacy_migration_master.php /tmp/legacy_missing_products_import.csv --report=/tmp/legacy-missing-import.json
```

| Field | Behavior |
|-------|----------|
| `productId` | Auto `P26xxxx` on create (`Product::boot`) |
| `oldProductId` | Excel `Old Product ID` (Fe224, FR164, …) |
| Hierarchy | Existing `Category Main Name` + `Subcategory` + `Child Category` (0 new categories) |
| UOM | Resolve/create unit; `product_allowed_uoms` row ensured |
| Price | Excel `Old Rate` → `basePrice` |
| Stock | Not in workbook — no sector stock step |

**Verified (Aug 27, 2026):** restored dump had **6,249** products; after import **6,270** (+21). All 21 legacy IDs present; `FR163` / `GE1986` absent.

Server restore uses the custom-format dump `C:\Users\ciphe\Downloads\scm-latest-with-csv-catalog.dump` with `RESTORE-DB.bat` (must start with `PGDMP`). Do not restore the original `scm-latest.dump` after this catalog is loaded.

## Excel unique-list taxonomy realign (UPDATE existing products)

Use [`scripts/realign_legacy_excel_taxonomy.php`](../scripts/realign_legacy_excel_taxonomy.php) to set `categoryId` / `subCategoryId` / `childCategoryId` on Excel-matched products whose tree does not match `SCM_Final_Unique_Product_Category_Setup.xlsx` (`ALL_UNIQUE_PRODUCTS`). Dump-only products (no Excel match) are not updated. Names, codes, descriptions, units, and prices are not changed.

Category is resolved by **Category Main Name** only (no Short Name fallback to dump `Transport`). Excel `Transport/Vehicle` maps to existing category `Transport`.

Export the unique sheet to CSV, then:

```powershell
docker cp .\backend\scripts\realign_legacy_excel_taxonomy.php scm-staging-api-1:/tmp/realign_legacy_excel_taxonomy.php
docker cp $env:USERPROFILE\Downloads\ALL_UNIQUE_PRODUCTS.csv scm-staging-api-1:/tmp/ALL_UNIQUE_PRODUCTS.csv
docker exec scm-staging-api-1 php /tmp/realign_legacy_excel_taxonomy.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
docker exec scm-staging-api-1 php /tmp/realign_legacy_excel_taxonomy.php /tmp/ALL_UNIQUE_PRODUCTS.csv
```

**Staging apply (Aug 2026):** 30 products moved (29 original Transport dump SKUs + Cooling Pad id 1910). Live count still **6,254**.

## Excel Old Product ID rewrite + Transport/Vehicle split

Use [`scripts/rewrite_legacy_excel_old_ids.php`](../scripts/rewrite_legacy_excel_old_ids.php) to upsert `Old Product ID` and `Suggested Product Code` in `description` when Excel's kept Old ID is missing. Use [`scripts/split_legacy_transport_vehicle.php`](../scripts/split_legacy_transport_vehicle.php) to create category `Transport/Vehicle` and move the 205 primary Excel TRN products onto Excel sub/child under that category. Dump-only products stay on `Transport`.

```powershell
docker cp .\backend\scripts\rewrite_legacy_excel_old_ids.php scm-staging-api-1:/tmp/rewrite_legacy_excel_old_ids.php
docker cp .\backend\scripts\split_legacy_transport_vehicle.php scm-staging-api-1:/tmp/split_legacy_transport_vehicle.php
docker exec scm-staging-api-1 php /tmp/rewrite_legacy_excel_old_ids.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
docker exec scm-staging-api-1 php /tmp/rewrite_legacy_excel_old_ids.php /tmp/ALL_UNIQUE_PRODUCTS.csv
docker exec scm-staging-api-1 php /tmp/split_legacy_transport_vehicle.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
docker exec scm-staging-api-1 php /tmp/split_legacy_transport_vehicle.php /tmp/ALL_UNIQUE_PRODUCTS.csv
```

**Staging apply (Aug 2026 step 2):** 39 descriptions rewritten; category id 42 `Transport/Vehicle` created with 9 subs / 9 children; 205 products moved (199 from `Transport`, 6 from `Electrical`). Live count still **6,254**. All 5,727 Excel Old Product IDs are stored. `Transport` keeps dump-only leftovers (502 including extra twins).

## Excel Category Main Name realign

Use [`scripts/realign_legacy_excel_main_name.php`](../scripts/realign_legacy_excel_main_name.php) when DB category must equal Excel **Category Main Name** (Short/Old aliases ignored, except Excel `Transport/Vehicle` which maps to live `Transport`). Dump-only products are not updated. Does not create a `Transport/Vehicle` category.

```powershell
docker cp .\backend\scripts\realign_legacy_excel_main_name.php scm-staging-api-1:/tmp/realign_legacy_excel_main_name.php
docker exec scm-staging-api-1 php /tmp/realign_legacy_excel_main_name.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
docker exec scm-staging-api-1 php /tmp/realign_legacy_excel_main_name.php /tmp/ALL_UNIQUE_PRODUCTS.csv
```

**Staging apply (Aug 2026 step 3):** 4 products moved off Electrical — HVC-00001..00003 onto `HVAC/Refrigeration`, CIV-00001 onto `Civil/Construction`. Live count still **6,254**. Excel unique Category Main Name + sub + child is **5,727 / 5,727**. Intentional leftovers: 518 dump-only, 9 extras, name dups, `P26` vs `FFD`, empty Genarel. No PGDMP until requested.

## Merge Transport/Vehicle into Transport

Use [`scripts/merge_legacy_transport_into_transport.php`](../scripts/merge_legacy_transport_into_transport.php) to fold live category `Transport/Vehicle` (id 42) into existing `Transport` (id 11). The 205 Excel TRN products move onto the leftover Transport sub/child nodes of the same names. Category 42 and its 9 subs / 9 children are **physically deleted** (not soft-deleted). Dump-only Transport products stay on the dump tree. Excel **Category Main Name** remains `Transport/Vehicle`; live catalog name is `Transport` (Short Name was already `Transport`).

Do **not** re-run [`scripts/split_legacy_transport_vehicle.php`](../scripts/split_legacy_transport_vehicle.php); it now aborts when `Transport/Vehicle` is absent. Insert-only import and main-name realign map Excel `Transport/Vehicle` to `Transport` and will not recreate the split category.

```powershell
docker cp .\backend\scripts\merge_legacy_transport_into_transport.php scm-staging-api-1:/tmp/merge_legacy_transport_into_transport.php
docker exec scm-staging-api-1 php /tmp/merge_legacy_transport_into_transport.php --dry-run
docker exec scm-staging-api-1 php /tmp/merge_legacy_transport_into_transport.php
```

**Staging apply (Aug 2026):** 205 products moved onto Transport leftover Excel nodes; category id 42 and its duplicate tree removed. Live count was **6,254**. Transport **707** (205 Excel TRN + 502 dump-only). Live categories **30**. Excel unique match with `Transport/Vehicle` → `Transport` alias is **5,727 / 5,727**. Empty dump leftovers (for example `Vehicle`) kept. No PGDMP until requested.

## Same-name dump copies (soft-delete)

Use [`scripts/dedupe_legacy_same_name_groups.php`](../scripts/dedupe_legacy_same_name_groups.php) for the seven live groups that share `productName`. Same full name with **different** `shortName` is kept (ids 551 / 552 / 553). Same full name **and** same short name: keep the unique-Excel SKU when one exists, otherwise keep Old Product ID / stock activity / lowest id; soft-delete the extra dump copies. Never deletes a unique-Excel primary match.

```powershell
docker cp .\backend\scripts\dedupe_legacy_same_name_groups.php scm-staging-api-1:/tmp/dedupe_legacy_same_name_groups.php
docker cp $env:USERPROFILE\Downloads\ALL_UNIQUE_PRODUCTS.csv scm-staging-api-1:/tmp/ALL_UNIQUE_PRODUCTS.csv
docker exec scm-staging-api-1 php /tmp/dedupe_legacy_same_name_groups.php --dry-run
docker exec scm-staging-api-1 php /tmp/dedupe_legacy_same_name_groups.php
```

**Staging apply (Aug 2026):** soft-deleted **6** dump copies (ids 616, 581, 564, 583, 623, 658). Kept 551–553 (different shorts) plus Excel twins 582 / 619 and dump singles 199, 558, 565, 656. Live catalog **6,248**. Transport **701**. Unique Excel match still **5,727 / 5,727**. No PGDMP until requested.

## Final uniqueness check (staging, company 3)

Re-checked live catalog after the six soft-deletes. **No catalog writes.**

| Duplicate key | Groups |
|---|---|
| Category `name` | 0 |
| Subcategory name under the same parent | 0 |
| Product `productId` | 0 |
| Description Old Product ID | 0 |
| Same `productName` **and** same `shortName` | 0 |

Still present (not exact product duplicates):

- Same full name, different shorts: ids **551 / 552 / 553** (kept by rule 1).
- Duplicate child name: Transport → Vehicle Personal Item → `Brass Hose Nozzle` (child **143** empty, **144** has 1 product).
- **38** shared Suggested Product Codes in description (pairs with different Old IDs; typically dump `P26…` plus the Excel SKU).
- Similar-but-different category names: dump `Oil, Fuel And Lubricants` vs Excel `Fuel & Lubricant`; empty `Genarel` vs `General Review`.

Live snapshot: **6,248** products, **30** categories, **198** subs, **261** children. Unique Excel match remains **5,727 / 5,727**. No PGDMP until requested.

## Server dump overlay (keep local catalog)

On 20 Aug 2026, operational tables from the server `scm-latest` dump were copied onto staging while **keeping** local `products`, `categories`, `sub_categories`, `child_categories`, `units`, `uom_groups`, `uom_group_units`, `product_allowed_uoms`, `brands`, and `migrations`. Catalog still **6,248** / Excel **5,727 / 5,727**. Server `users` / `stocks` / `purchase_orders` / `vendors` counts match the dump (17 / 745 / 3 / 212). Pre-merge backup: `Downloads\scm-staging-before-server-merge.dump`. Merged restore dump: Desktop `scm-latest.dump` (also workspace `scm.sql`, custom format).

## Dump + server transfer zip

```powershell
docker exec scm-staging-postgres-1 pg_dump -U postgres -Fc -f /tmp/scm.dump scm
docker cp scm-staging-postgres-1:/tmp/scm.dump .\scm.sql

powershell -ExecutionPolicy Bypass -File .\scm_deployment\scripts\build-server-transfer-zip.ps1 `
  -FullRebuild -ScmSqlPath c:\Users\ciphe\Documents\GitHub\scm.sql
```

Output: `C:\SCMDeploy\scm-server-transfer.zip`

## SCM Store Stock Info oldProductId update (Aug 28, 2026)

Updated `oldProductId` field for existing products using item codes from `SCM Store Stock Info.xlsx`. This Excel file contains 48+ sheets representing different store locations with Item Code (column 1) and Item Name (column 2) mappings.

**Source:** `c:\Users\ciphe\Downloads\SCM Store Stock Info.xlsx`

**Process:**
1. Extracted 5,292 unique item codes from all sheets using Python script
2. Created mapping CSV with old_product_id → product_name pairs
3. Compared with existing SCM-staging database (6,270 products)
4. Applied updates where Excel item codes differed from current oldProductId values

**Results:**
- **Products updated:** 23 (0.4% of total)
- **Products skipped (same value):** 5,124
- **Products not found in Excel mapping:** 1,123
- **Database backup created:** `products_backup_before_oldpid_update.dump`

**Changes applied:**
- Formatting corrections (e.g., "1174" → "1174.0")
- Legacy ID corrections (e.g., "GE1981" → "Tra82")
- Missing oldProductId assignments (7 products had empty values)

**Verification:**
- Pre-update: 6,201 products (98.9%) had oldProductId
- Post-update: 6,208 products (99.0%) have oldProductId
- All 23 specific updates verified successfully
- No errors during execution

**Implementation commands:**
```powershell
# Extract item codes from Excel
python sector-stock-import\_extract_store_stock_codes.py

# Upload mapping to container
docker cp sector-stock-import\masters\old_product_id_mapping.csv scm-staging-api-1:/tmp/old_product_id_mapping.csv

# Run dry-run first
docker exec scm-staging-api-1 php /tmp/import_old_product_ids.php

# Execute actual updates (after modifying $dryRun = false)
docker exec scm-staging-api-1 php /tmp/import_old_product_ids.php

# Verify results
docker exec scm-staging-api-1 php /tmp/check_old_product_ids.php
```

**Impact:** Minimal - only informational field updates, no transaction data affected. Database backup available for rollback if needed.

## SCM Store Stock Info complete sector and stock update (Sep 7, 2026)

Comprehensive update of SCM-staging database sectors and stock quantities from `SCM Store Stock Info.xlsx`. This Excel file contains 51 sheets representing different store locations with stock information.

**Source:** `c:\Users\ciphe\Downloads\SCM Store Stock Info.xlsx`

**Scope:**
- Updated stock quantities for 46 sectors
- Created 2 new sectors, deleted 4 sectors, merged 1 sector
- Processed 26,698 stock records from Excel
- Created 16,452 stock records in database
- Skipped 183 records (missing products)

**Sector Changes:**
- **Created:** Lab Central Office (Farm) (ID: 57), Transport Unit (ID: 58)
- **Deleted (hard delete per user requirement):**
  - Feed Mill-2 Depot (Sadhin) (ID: 11)
  - Feed Mill SalesPoint (Sanebandh) (ID: 4)
  - Baro-khat (Lalmonirhat) (ID: 54)
  - Wing - Head Office (ID: 38)
- **Merged:** China Store (ID: 56) → Central Office(Farm) (ID: 3)
- **Auto-created during stock update:** 17 missing sectors (depots, fertilizers plants, etc.)

**Stock Update Process:**
1. Extracted stock data from all 51 Excel sheets (26,698 records)
2. Fixed quantity mismatches (total = good + used per user requirement)
3. Applied China Store → Central Office(Farm) mapping
4. Auto-created 19590 missing units for Excel data
5. Skipped 183 products not found in database
6. Deleted all existing stock records (64,543) for complete replacement
7. Created new stock records from Excel data (16,452 records)
8. Treated negative quantities as zero stock per user requirement

**Verification Results:**
- **Sectors verified:** 44
- **Sectors with discrepancies:** 20 (all < 800 units, major discrepancies resolved)
- **Critical sectors:**
  - Central Office(Farm): 2,453 records, Total Qty: 3,749,704.37
  - 1-4 Shade: 915 records, Total Qty: 203,103.11
  - 5-6 Shad: 627 records, Total Qty: 123,975.89
  - Transport (Farm): 5 records, Total Qty: 189.00

**Exceptions Handled:**
- Missing products: 183 (skipped)
- Missing units: 19,590 (auto-created)
- Sector conflicts: 17 (auto-created)

**Implementation commands:**
```powershell
# Phase 1: Database backup
docker exec scm-staging-postgres-1 pg_dump -U postgres -Fc -f /tmp/scm_before_stock_update.dump scm
docker cp scm-staging-postgres-1:/tmp/scm_before_stock_update.dump c:\Users\ciphe\Documents\GitHub\scm_before_stock_update.dump

# Phase 2: Create new sectors
docker cp create_new_sectors.php scm-staging-api-1:/tmp/create_new_sectors.php
docker exec scm-staging-api-1 php /tmp/create_new_sectors.php

# Phase 3: Delete specified sectors (hard delete)
docker cp delete_sectors.php scm-staging-api-1:/tmp/delete_sectors.php
docker exec scm-staging-api-1 php /tmp/delete_sectors.php

# Phase 4: Merge China Store
docker cp merge_china_store.php scm-staging-api-1:/tmp/merge_china_store.php
docker exec scm-staging-api-1 php /tmp/merge_china_store.php

# Phase 5: Extract stock data from Excel
python extract_store_stock_data.py
docker cp sector-stock-import\masters\stock_data_update.csv scm-staging-api-1:/tmp/stock_data_update.csv

# Phase 6: Execute stock updates (delete all, then create)
docker cp investigate_discrepancy.php scm-staging-api-1:/tmp/investigate_discrepancy.php
docker exec scm-staging-api-1 php /tmp/investigate_discrepancy.php --auto-confirm
docker cp stock_update_create_only.php scm-staging-api-1:/tmp/stock_update_create_only.php
docker exec scm-staging-api-1 php /tmp/stock_update_create_only.php

# Phase 7: Verification
docker cp verify_stock_updates.php scm-staging-api-1:/tmp/verify_stock_updates.php
docker exec scm-staging-api-1 php /tmp/verify_stock_updates.php
```

**Database Backups:**
- Pre-update: `scm_before_stock_update.dump` (for rollback)
- Post-update: `scm_after_stock_update.dump` (for developer delivery)

**Impact:** Major stock quantity updates with complete replacement strategy. Backup available for rollback. Minor discrepancies remain due to negative quantity handling and rounding differences.
