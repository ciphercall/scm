# Product Data-Entry Sheet

Flat Google Sheets / Excel template for bulk product master data entry (Category → SubCategory → ChildCategory → Brand → Product), with master-tab dropdowns and **Google Sheets cascading** for subcategory / child category.

## File

- Template: [`templates/SCM_Product_Data_Entry_Template.xlsx`](templates/SCM_Product_Data_Entry_Template.xlsx)
- If that file is open/locked while regenerating, use [`templates/SCM_Product_Data_Entry_Template_DROPDOWNS.xlsx`](templates/SCM_Product_Data_Entry_Template_DROPDOWNS.xlsx) until you close Excel and re-run the generator.
- Regenerator: [`templates/generate_product_data_entry_template.py`](templates/generate_product_data_entry_template.py)
- Cascading script: [`templates/scm_product_cascade_dropdowns.gs`](templates/scm_product_cascade_dropdowns.gs)

## Workbook sheets

| Sheet | Purpose |
|-------|---------|
| **Products** | One row per product. Yellow headers with ` *` = required. Green rows = samples. `categoryName` / `subCategoryName` / `childCategoryName` start **blank** until the operator selects them. |
| **Categories** | Master: `categoryName` (col A), `companyName`, `note`. Feeds Products `categoryName` dropdown. |
| **SubCategories** | Master: `subCategoryName` (col A), `categoryName` (parent). Source for cascading sub lists. |
| **ChildCategories** | Master: `childCategoryName` (col A), `subCategoryName` (parent). Source for cascading child lists. |
| **Brands** | Master: `brandName` (col A), `categoryName` (parent). Full-list dropdown on Products. |
| **Lookups** | `companyName`, `unitName`, `productType`, `uomGroupName`, Yes/No. |
| **Instructions** | Fill rules + Sheets cascade install steps |

## Cascading dropdowns (Google Sheets)

Category → SubCategory → ChildCategory filtering runs **in Google Sheets** via Apps Script (not in Excel).

### Setup

1. Maintain hierarchy on **Categories** / **SubCategories** / **ChildCategories** (A = name, B = parent).
2. **File → Import** the `.xlsx` into Google Sheets (Replace spreadsheet).
3. **Extensions → Apps Script** → delete default code → paste [`scm_product_cascade_dropdowns.gs`](templates/scm_product_cascade_dropdowns.gs) → **Save**.
4. Reload the spreadsheet → menu **SCM → Apply cascading dropdowns** (authorize once).

### Operator behavior

1. Select **categoryName** → **subCategoryName** dropdown shows only subs whose parent category matches.
2. Select **subCategoryName** → **childCategoryName** dropdown shows only children whose parent subcategory matches.
3. Changing category clears subcategory/child when they no longer match; changing subcategory clears an invalid child.

Excel keeps list dropdowns for company / category / brand / unit only. Subcategory and child have **no** Excel full-list dropdown (use Sheets + script).

## Other dropdowns

| Products column | Source |
|-----------------|--------|
| `companyName` | `Lookups!$A$2:$A$200` |
| `categoryName` | `Categories!$A$2:$A$200` |
| `brandName` | `Brands!$A$2:$A$200` |
| `unitName` | `Lookups!$B$2:$B$200` |

Add names in column A of the master / Lookups tabs (rows through 200); list dropdowns pick them up.

## Column set (operator-core)

Matches the Product create form fields used by operators. Advanced SCM fields (QC JSON, warranty policy, costing, ABC, dimensions, preferred vendor, images) are intentionally excluded.

**Required** (headers show ` *`): `companyName`, `categoryName`, `subCategoryName`, `childCategoryName`, `brandName`, `productName`, `unitName`, `basePrice`

On load, `categoryName`, `subCategoryName`, and `childCategoryName` are left empty so operators must select them explicitly (dropdowns / Sheets cascade).

**Optional:** `shortName`, `productType`, stock/size fields, feature flags (`Yes`/`No`), `uomGroupName`, `allowedUomNames` (pipe-separated)

**Sample-only:** `dbProductId`, `dbId` — filled on sample rows; leave blank for new products (`productId` is auto-generated on create).

### Excluded (not in live DB / not for this sheet)

- `isSaleAble` — sent by the frontend but **not present** on the live `products` table
- `oldProductId` — **live column** on `products` (legacy Excel/store code); optional on create/update via API and product forms
- `cPrefix` / `sPrefix` / `chPrefix` — UI-facing; not persisted by current Category/Sub/Child API resources
- Images, status (create defaults to `pending`)

## Hierarchy mapping for import

```
Company (nameEn)
  └── Category (name)
        ├── Brand (name, scoped to category)
        └── SubCategory (subCategoryName)
              └── ChildCategory (childCategoryName)
                    └── Product (productName + denormalized category/sub/child/brand/unit IDs)
```

Same hierarchy names on multiple product rows mean the same master entity. The future import script should:

1. Resolve Company by `nameEn`
2. Create/reuse Category under that company
3. Create/reuse SubCategory under category
4. Create/reuse ChildCategory under subcategory
5. Create/reuse Brand under category
6. Resolve Unit (and optional UOM group / allowed UOMs) by name
7. Insert Product with resolved IDs

## Regenerating sample rows

Samples were exported from **scm-staging** `scm`. Close the `.xlsx` in Excel before regenerating.

```powershell
$base = "c:\Users\ciphe\Documents\GitHub\backend\docs\templates"
$pg = "scm-staging-postgres-1"   # or universal-docker-world-postgres-1

Get-Content -Raw "$base\_export_sample_products.sql" | docker exec -i $pg psql -U postgres -d scm -f - | Out-File -Encoding utf8 "$base\_sample_products.csv"
Get-Content -Raw "$base\_export_companies.sql" | docker exec -i $pg psql -U postgres -d scm -t -A -f - | Out-File -Encoding utf8 "$base\_companies.txt"
Get-Content -Raw "$base\_export_units.sql" | docker exec -i $pg psql -U postgres -d scm -t -A -f - | Out-File -Encoding utf8 "$base\_units.txt"
Get-Content -Raw "$base\_export_product_types.sql" | docker exec -i $pg psql -U postgres -d scm -t -A -f - | Out-File -Encoding utf8 "$base\_product_types.txt"
Get-Content -Raw "$base\_export_uom_groups.sql" | docker exec -i $pg psql -U postgres -d scm -t -A -f - | Out-File -Encoding utf8 "$base\_uom_groups.txt"

python "$base\generate_product_data_entry_template.py"
```

## Out of scope

- Cascading brand by category
- Excel-native INDIRECT named-range cascades
- Embedding Apps Script inside the `.xlsx` (paste after Import)
- Programmatic DB import artisan command
