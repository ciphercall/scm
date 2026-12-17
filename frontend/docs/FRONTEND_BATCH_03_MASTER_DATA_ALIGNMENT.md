# Frontend Batch 03: Master Data Alignment

## Overview

This batch aligns existing frontend master-data modules to the current SCM backend direction before heavy transaction modules are added.

**Backend alignment:** backend product and vendor enhancement batch, March 2026 vendor and sector revisions

April 21, 2026 follow-up:

- the frontend `BrandService` now targets a live backend `/api/v2/brands` resource with optional `categoryId` scoping instead of an assumed contract
- product create and update now submit a category-scoped `brandId`; the active forms only load brands from the selected category, inline brand creation requires that category context, and the backend preserves compatibility with legacy `brand` strings inside the same category scope
- the brand registry page now manages category ownership directly, so brand create and update carry `categoryId` and the visible registry can be filtered by category
- shared SCM product-label helpers now append brand names across the active procurement, stock, quarantine, repair, scrap, valuation, and scorecard selectors

## Scope

- vendor screens
- product screens
- sector language alignment
- optional project handling and exclusion of legacy SBU or cost-center dependencies from core SCM flows
- tax, freight, QC parameter integration readiness

## Current frontend baseline

Already present:

- vendor pages and `VendorService`
- product pages and `ProductService`
- sector pages and `SectorService`
- legacy SBU and cost-center pages
- tax rules, freight rules, and QC parameter master pages

## Required adjustments

1. Treat vendor pages as the canonical SCM supplier UI.
2. Do not reuse dealer pages for procurement-facing workflows.
3. Expand product forms and details to expose SCM fields from backend docs: batch, expiry, serial, warranty, reorder, safety stock, lead time, storage condition, QC required, and costing-related metadata.
4. Show sectors as operational store locations; avoid warehouse labeling in new UI copy.
5. Do not require SBU or cost-center inputs in SCM transactions; if legacy admin pages remain, treat them as outside the current procurement contract.
6. When a user selects a sector in an SCM form or filter, the owning company should auto-populate and the visible sector list should stay company-scoped.
7. Do not create or imply a separate SCM branch master while sectors remain the active backend location model.

## Frontend file impact

Potential updates in existing modules:

- `src/pages/vendors/*`
- `src/pages/products/*`
- `src/pages/sectors/*`
- `src/services/VendorService.js`
- `src/services/ProductService.js`
- `src/services/SectorService.js`

## Copilot implementation direction

- Reuse current vendor and product CRUD patterns.
- Add SCM-specific detail cards instead of replacing all existing layouts at once.
- Keep supplier-facing selectors bound to vendor data sources.
- Defer dealer cleanup outside SCM modules unless a screen directly conflicts with the vendor rule.

## Definition of done

- Vendor-versus-dealer rules are explicit.
- Product enhancement expectations are explicit.
- Sector naming and out-of-scope dimension rules are explicit.

## Current implementation status

Completed in the March 2026 master-data alignment pass:

- SCM-facing selectors and foundation services now use canonical vendor data instead of dealer aliases.
- Active SCM foundation and procurement forms no longer depend on cost center or SBU fields.
- Sector-facing SCM surfaces were re-audited to remove unsupported `warehouseType` behavior and warehouse-first copy from active batch flows.
- Company and sector selectors across active SCM forms now stay synchronized so sector selection keeps the owning company in lockstep.
- Master-data alignment is complete for the currently active Batch 01 to Batch 03 surfaces.
- Product and company index tables now render image columns through DataTable `cell` renderers with safe fallback images, so blank or missing asset URLs no longer drop the image column from the live list view.
- Product update now consumes the backend-normalized brand payload and no longer carries create-time required-field enforcement onto the update route.
- Brand management is now backed by a real backend master, and product create, update, detail, print, and child-category previews all resolve the same category-scoped brand contract.
- Shared product selector labels now include brand context on the active Batch 03, Batch 04, Batch 05, Batch 06, Batch 07, Batch 08, Batch 11, Batch 12, Batch 15, Batch 21, Batch 23, and reporting surfaces that source product master data directly.
- Focused regression smoke for the changed Batch 03 and Batch 08 screens is now available through `npm.cmd run smoke:scm-regression`.
- Latest confirmed focused regression artifact: `tests/artifacts/scm-regression/2026-03-28-20-10-52-892`, which verified product index image rendering, company index image rendering, zero required DOM fields on the product update page, and supplier-invoice create-page load without runtime error.
- Latest compile verification for the April 21 brand-alignment pass: `npm.cmd run build` completed successfully with `EXIT 0`.
- Vendor index (`VendorIndex.jsx` / `VendorTable.jsx`): Contracts and Contract Items grid columns are populated from the same paginated `/api/v2/vendors` response (`contracts` summary + `contractItems` with `product_name`), not from separate client-side merges.

### 2026-07-15 — Vendor index grid layout

- `VendorTable` uses `tableKey="vendor-index-v3"` with `defaultHiddenColumnIds` for Bank Details, Compliance, Capability, Contract, Contract Items, KPI, and Audit so the default viewport shows Action / ID / Vendor Info / Contact
- Composite columns use fixed `width` equal to `minWidth` so header/body stay aligned when all columns are re-enabled
- Shared ScmDataTable: `flex-shrink: 0` (no `max-width: 100%` crush); viewport normalizer keeps `flexShrink: 0`; `getCustomStyles` sets `responsiveWrapper` to `maxHeight: none` + overflow visible so fixedHeader does not trap/overlap pagination inside an 80vh box; ScmDataTable host remains the single horizontal scroll owner
- `responsive={false}`; page root uses `min-w-0 w-full`; pagination pinned below the table via SCSS (`z-index` / full width)

Remaining follow-up for later batches:

- continue using vendor-first and sector-first language in every new module
- do not reintroduce dealer, warehouse, SBU, or cost-center dependency into SCM transactions
### 2026-07-15 — Settings / Sales Setting Attribution

- Settings masters (Sectors, Companies, Departments, Designations) and Sales Setting children (Employees, Zones, Emp Sales Groups, Dealers, Products, Categories, Users) show `ScmAttributionCell` on index grids
- Legacy `crBy` / `appBy` map to creator / approver via `ScmAttributionCell` fallbacks
- Backend migration `2026_07_15_141000_add_attribution_users_to_settings_and_hub_tables.php` plus list resource exposure

### 2026-09-07 - Vendor opening balance + sales ledger sync warning

- `CreateVendor.jsx` and `VendorModal.jsx` vendor forms now include an **Opening balance** field (`vendorForm.opening_balance`, numeric, sent as `opening_balance`) which the backend posts to the sales/accounts vendor payable ledger.
- `VendorService.create` returns the full response body so `sales_sync` reaches callers; `PurchaseOrderForm.handleCreateNewVendor` reads `res.data` accordingly.
- On save, a failed best-effort sales-ledger sync surfaces `toast.warn` while the vendor itself still saves.

