# Frontend Batch 21 — Quarantine, Repair Orders & Scrap Sales

## 2026-10-08 — Recheck Source transfer sector mapping corrected (implemented)

- `StockTransferForm.jsx` previously treated the quarantine entry's **Recheck sector** (`quarantineSectorId`) as the physical stock location and the **Origin sector** (`sectorId`) as the destination. That is inverted: damaged-return stock physically sits in the Origin sector's quarantine pool (`submit()` moves it there), and the Recheck sector is a reference-only destination that never holds stock. Cross-sector "Recheck Source" transfers were therefore created with `fromSectorId` = recheck sector, and dispatch failed with `Insufficient available stock … in quarantined stock in the source sector (available: 0, …)`.
- The Recheck Reference dropdown now lists entries under their **Origin sector** (matching the selected "From sector"); the option label hint is now `Recheck: <sector>` (destination preview) instead of `Owner: <sector>`.
- Selecting an entry auto-fills **To sector** with the entry's **Recheck sector** when it differs from the origin; otherwise the field stays manual. The `lastAppliedQuarantineIdRef` guard is unchanged, so edit mode never clobbers saved sectors.
- The "pending transfers" summary tiles now count entries under their origin sector (scoped by accessible sectors).
- Existing approved transfers created with the inverted direction are repaired automatically by the backend deploy (migration + queued repair job, Backend Batch 23 — 2026-10-08 entry; the audit SQL there is the verification query).

## 2026-09-09 — Vehicle-stock record permission, product-driven stock source, and source-list pagination (implemented)

- Added `quarantine.vehicle_stock_record` to `src/constant/permissions.js`.
- `EntityAssociatedStockModal.jsx` is now gated to `vehicle` source only and requires `quarantine.vehicle_stock_record` before opening. Non-vehicle entity sources never invoke the modal.
- `QuarantineForm.jsx` checks the new permission before recording unrecorded vehicle stock and shows a permission message instead of the modal when the user lacks it.
- `Current Stock (Good)` source reference now lists **all approved products** via `ProductService.getAllUnpaged()` instead of available stock rows. Selecting a product resolves the first matching `good + available` stock row in the selected sector and appends a quarantine line with `stockId`, batch, serial, UOM, and cost. Products with no matching available stock show a message instead of a missing dropdown.
- `ProductService.js` adds `getAllUnpaged()` for paginated product selectors; `StockService.js` adds `getAllUnpaged()` for paginated stock rows.
- `receiving`, `production`, `stock_check`, and `qc_failed` source reference lists now fetch all pages through a shared `fetchAllPages()` helper, preventing missing documents due to the backend `250`/`100` per-page caps.
- Vehicle-wise quarantine labels now prefer `tVehicleNo` when available, so the index `Source` column shows the vehicle number.

## 2026-09-01 — Entity quarantine custody-stock validation (implemented)

- `EntityAssociatedStockModal.jsx` now passes the freshly recorded custody assignment back to `QuarantineForm.applyCustodyToModalLine()`, which applies `stockId`, `balanceQty`, UOM, batch, and cost directly from the response instead of relying on a separate `getCustody()` round trip.
- `QuarantineForm.jsx` now re-fetches entity custody before save and validates every entity line against the latest `associatedStocks`. If a line no longer matches an active custody assignment with enough balance, it opens `EntityAssociatedStockModal` so the user can re-record the stock before submitting.
- This hardening pairs with backend changes that reject soft-deleted or missing custody stock rows, preventing the "No matching stock row found for the selected custody assignment" error.

## 2026-08-30 — Restore missing quarantine entity source options (implemented)

The `Source` dropdown in `QuarantineForm.jsx` had lost six entity sources during a recent refactor. Restored: **Sector Wise, Department Wise, Employee Wise, Vehicle Wise, Project Wise, Flock Wise**. Each source now loads a reference selector, resolves the entity through `QuarantineEntityService.ensure()`, checks open custody on line product selection, and opens `EntityAssociatedStockModal` when a product has no open custody (records used stock + custody without deducting good available). Vehicle sources also fetch maintenance history and show it in the side rail.

## 2026-08-27 — Quarantine stock picker regression fix (implemented)

Commit `cabd2d8f` (*stockpool limit refactor*) raised the `stock_good` / `stock_used` source fetch to `limit: 10000` but accidentally changed the client filter from `availableQty` to `availyableQty`. `StockService.normalizeRecord()` only exposes `availableQty`, so every stock row was filtered out and the Stock Item dropdown showed *No matching available stock in this sector*. Fix: restore `record.availableQty` in `QuarantineForm.jsx`. Backend `GET /api/v2/stock` still caps at 250 rows per page regardless of the frontend limit; pagination for very large sectors remains a separate follow-up.

## 2026-08-21 — Product pickers search the server (implemented)

Quarantine Create no longer preloads the newest 1,000 approved SKUs and then filters that page in the browser. Line product fields use `ScmAsyncProductSelect` / `useProductSelectorSearch`: type at least two characters, then `GET /api/v2/products/selector?search=…&status=approved&limit=50`. That is why Product Registry could find **Vehicle tyre (repairing)** / `P260291` while quarantine create could not — the SKU sat outside the newest-first dump. Selected ids hydrate with `GET /products/:id` so edit mode and UOM/cost still resolve. Index hierarchy filters (`useProductHierarchyFilters`) use the same typeahead.

## 2026-08-13 — Index product-hierarchy filters (implemented)

- **QuarantineIndex**, **RepairOrderIndex**, and **ScrapSaleIndex** use shared `useProductHierarchyFilters()` + `ScmProductHierarchyFields`. Category → Sub → Child → Product is draft until **Search** (`hierarchy.apply()`); Reset clears hierarchy.
- List `getAll` calls pass `...hierarchy.queryParams`. Reload deps include `hierarchy.appliedKey`.
- **QuarantineIndex** origin-sector options come from `SectorService.getSelector()` (full selector), not the current page of rows. Print/PDF surfaces are unchanged.
- **RepairOrderIndex** adds a Vendor dropdown from `VendorService.getSelector()` (unwrap array or `.data`) and sends `vendorId` (backend maps it to `repairVendorId`).
- **ScrapSaleIndex** adds a Buyer dropdown from `scrapSaleService.getBuyers()` and sends `buyerId`. Existing search, status, and date filters stay in place.

## 2026-08-06 — Product selector includes prices for manual line unit cost (implemented)

- **Backend:** `GET /api/v2/products/selector` now selects `basePrice`, `lastPurchasePrice`, and `averagePurchasePrice` so Losses & Recovery forms can auto-fill unit cost from the catalog (e.g. Stapler base price 50).
- **Frontend:** `resolveProductUnitCostFromCatalog()` falls back to `GET /products/:id` when selector rows still lack a price.

## 2026-08-06 — Manual line unit cost + product reselect (implemented)

- **Unit cost on manual lines:** Repair Order, Scrap Sale, and Quarantine create forms use `resolveProductUnitCost()` when a product is picked on a manually added line (catalog `unitCost` / `basePrice` / purchase fields).
- **Product clear (×):** Line-item `ScmSearchableSelect` uses `isClearable={true}`; clearing resets product, UOM, and cost fields. `ScmSearchableSelect` synthesizes a fallback option when `productId` is set but missing from the options list so the × still appears.
- **Read-only exceptions:** Quarantine rows with `stockId` remain read-only; GRN-locked Vendor Return rows unchanged.

**Scope**: Frontend pages, routes, sidebar, and permission wiring for the quarantine → repair/scrap pipeline  
**Backend**: BACKEND_BATCH_23_QUARANTINE_REPAIR_SCRAP  
**Dependencies**: Batch 12 (Wastage/RTV/Warranty/Disposal pages), Scm component library

---

## Overview

Nine primary route pages across three features, plus shared print-preview surfaces, sidebar menu updates, and operations guide updates.

---

## Pages Created

### Quarantine (3 pages)
| Page | File | Purpose |
|------|------|---------|
| QuarantineIndex | `src/pages/quarantine/QuarantineIndex.jsx` | Nested parent/line grid (`withItems`), origin + quarantine sector columns, Decide in quick-action modal |
| QuarantineForm | `src/pages/quarantine/QuarantineForm.jsx` | Create/edit with Origin sector (auto from user-managed sectors), Quarantine sector (reference-only), source-driven reference selection, date, and items table with Product condition |
| QuarantineDetails | `src/pages/quarantine/QuarantineDetails.jsx` | View with inline per-item decision UI, decision summary cards, origin/quarantine sectors, and create repair, scrap, or wastage actions |

### Repair Orders (3 pages)
| Page | File | Purpose |
|------|------|---------|
| RepairOrderIndex | `src/pages/repair-order/RepairOrderIndex.jsx` | List with type badges (internal/external), cost columns |
| RepairOrderForm | `src/pages/repair-order/RepairOrderForm.jsx` | Create/edit from a source quarantine entry with repair type, return sector, external vendor or workshop selection, estimated days, and items table |
| RepairOrderDetails | `src/pages/repair-order/RepairOrderDetails.jsx` | View with inline item outcome editing (when in_repair), cost summary cards, audit trail |

### Scrap Sales (3 pages)
| Page | File | Purpose |
|------|------|---------|
| ScrapSaleIndex | `src/pages/scrap-sale/ScrapSaleIndex.jsx` | List with buyer, payment status, value columns |
| ScrapSaleForm | `src/pages/scrap-sale/ScrapSaleForm.jsx` | Create/edit from a source quarantine entry with registered or manual buyer selection, searchable selectors, items with unit price, and a running total |
| ScrapSaleDetails | `src/pages/scrap-sale/ScrapSaleDetails.jsx` | View with delivery tracking, payment posting, ledger selection when required, and financial summary cards |

---

## Services Created

| Service | File | Key Methods |
|---------|------|-------------|
| QuarantineService | `src/services/QuarantineService.js` | CRUD, syncItems, submit, startReview, decideItem, returnToStock, close, cancel |
| TransportVehicleService | `src/services/TransportVehicleService.js` | Active list, maintenance history, ensure (SCM vehicle + custody summary) via SCM JWT proxy |
| QuarantineEntityService | `src/services/QuarantineEntityService.js` | Entity ensure + open custody (optional product filter) for quarantine entity sources |
| RepairOrderService | `src/services/RepairOrderService.js` | CRUD, createFromQuarantine, submit, approve, startRepair, complete, returnToStock, cancel |
| ScrapSaleService | `src/services/ScrapSaleService.js` | CRUD, createFromQuarantine, syncItems, confirm, markDelivered, recordPayment, cancel, getBuyers, createBuyer |

All services extend ServiceBase and include normalizeRecord/normalizeItem with computed flags (canEdit, canSubmit, canApprove, etc.).

---

## Routes (App.jsx)

```
/quarantine               → QuarantineIndex
/quarantine-create        → QuarantineForm
/quarantine-update/:id    → QuarantineForm
/quarantine-details/:id   → QuarantineDetails

/repair-orders            → RepairOrderIndex
/repair-order-create      → RepairOrderForm
/repair-order-update/:id  → RepairOrderForm
/repair-order-details/:id → RepairOrderDetails

/scrap-sales              → ScrapSaleIndex
/scrap-sale-create        → ScrapSaleForm
/scrap-sale-update/:id    → ScrapSaleForm
/scrap-sale-details/:id   → ScrapSaleDetails
```

---

## Sidebar Menu (data.js)

Added to **Losses & Recovery** section, before Wastage:

```javascript
{
	childtitle: "Quarantine",
	childlink: "quarantine",
	childicon: "heroicons:beaker",
	permission: permissions.quarantine.read,
},
{
	childtitle: "Repair Orders",
	childlink: "repair-orders",
	childicon: "heroicons:wrench-screwdriver",
	permission: permissions.repairOrder.read,
},
{
	childtitle: "Scrap Sales",
	childlink: "scrap-sales",
	childicon: "heroicons:scale",
	permission: permissions.scrapSale.read,
}
```

---

## Permissions (permissions.js)

```javascript
quarantine:  { create, read, update, print, approve, price: quarantine_price.read, vehicleStockRecord: quarantine.vehicle_stock_record }
repairOrder: { create, read, update, print, approve, price: repair_order_price.read }
scrapSale:   { create, read, update, print, approve, price: scrap_sale_price.read }
scrapBuyer:  { create, read, update, delete }
```

Page shell and list load use `*.read`. Monetary columns/fields use `*.price` (`canReadPrice`). Backend list/show must not require the price permission (July 2026).

All pages use `AuthorizationService.canRender()` for:
- Create buttons on index pages
- Edit/delete actions in row action columns
- Workflow action buttons on details pages
- Form save/cancel permission gating

---

## Operations Guide Update (ScmOperationsGuide.jsx)

Stage 05 "Losses, Recovery & Exceptions" updated:
- Added **Quarantine** — "Isolate damaged, defective, or suspect stock..."
- Added **Repair Orders** — "Schedule internal or external repairs..."
- Added **Scrap Sales** — "Sell recoverable quarantine items as scrap..."
- Summary text updated to include quarantine, repair, scrap sales

---

## UI Patterns

All pages follow the established Scm component patterns:
- **ScmPageHeader** with back link and permission-gated action buttons
- **ScmDetailSection / ScmDetailItem** for structured field display
- **ScmDataTable** with ScmFilterBar for list pages
- **ScmStatusBadge** for status enum display
- **ScmAccessScopeNotice** when user lacks required permission
- **ScmActionButton** from ScmActionBar for workflow actions
- **Colored summary cards** (4-card grid) for financial/count overviews
- **Inline editing** for item-level decisions (quarantine triage, repair outcomes)
- **Shared document-print preview flow** via the existing printing payload registry instead of page-local print-only branches
- **toast notifications** via react-toastify for all actions

---

## Build Verification

Vite production build passes with zero errors after all changes.

Dedicated frontend verification now exists through `smoke:batch21` in `package.json`. The script seeds quarantine, repair-order, and scrap-sale lifecycle records through the live API, then verifies the mounted quarantine, repair-order, and scrap-sale list plus detail routes in the browser. When eligible receiving-account and revenue-ledger configuration is available, the same smoke flow also records scrap-sale payment; otherwise that accounting step remains covered by the focused backend feature tests.

April 18, 2026 quick-action follow-up:

- **QuarantineIndex** now exposes `Close Entry` in the shared quick-action modal when a record is already `decided`.
- **QuarantineService.close()** targets `POST /api/v2/quarantine/{id}/close`, matching the new backend close transition.
- Dockerized backend verification now passes through `tests/Feature/QuickActionWorkflowEndpointTest.php`, and the frontend production build still completes successfully after the shared modal and quick-action updates.

July 12, 2026 quarantine intake / queue follow-up:

- **Origin sector** + **Quarantine sector** on create/edit; quarantine sector is reference-only (no transfer activity).
- Origin sector auto-selects from the logged-in user's managed sectors when available, and stays editable.
- Line **Product condition** label rename with new options: `good-intact`, `good-used`, `used` (plus existing triage values).
- Index uses expandable nested line grids (Product Request pattern) and shows both sector columns.
- Quick-action modal under `under_review` includes **Decide Disposition** with per-line decision / qty / remarks (mirrors details disposition queue).

---

## Post-Implementation Fixes

### Bug Fixes

| Page | Issue | Root Cause | Fix |
|------|-------|-----------|-----|
| QuarantineForm | "The items field is required" error on create | `handleSubmit()` created quarantine without items in payload, then called `syncItems()` separately, but backend `store()` validates `items` as `required\|array\|min:1` | For CREATE, include items directly in the create payload; UPDATE still uses `syncItems` |
| ScrapSaleIndex | Broken layout — empty teal filter bar, missing action button | Used wrong prop names: `searchValue`→`search`, `searchPlaceholder`→`placeholder`, `filters`→`children`, and `actions`→`children` for ScmPageHeader | Rewrote to correct ScmFilterBar children pattern and ScmPageHeader children pattern |
| WarrantyClaimForm | `warranties.find is not a function` TypeError | `warrantyService.getWarranties()` returns `{ items: [], meta: {} }` but form treated response as plain array | Extract `.items` from paginated response: `warrantyList?.items \|\| []` |

### Workflow Source Selectors

All downstream forms now include a source record dropdown that auto-populates items:

| Form | Source Dropdown | Items Source | Auto-Set Fields |
|------|----------------|-------------|----------------|
| RepairOrderForm | Source Quarantine Entry | `entry.repairItems` | companyId, items with quarantineItemId |
| ScrapSaleForm | Source Quarantine Entry | `entry.scrapItems` | companyId, items |
| WastageForm | Source Quarantine Entry | `entry.wastageItems` | sectorId, items |
| DisposalForm | Source Wastage Record | `wastage.items` | sectorId, items |

Edit pages now merge the currently linked source record back into the selector when it falls outside the latest list page, so update forms still show the selected quarantine/wastage source instead of an empty dropdown.

### Company Dropdown Removal

Forms with a sector dropdown no longer show a company dropdown. Company is derived server-side from the sector's `companyId`:
- **QuarantineForm** — removed company dropdown, sector dropdown uses full `sectors` list
- **WastageForm** — removed company dropdown
- **DisposalForm** — removed company dropdown, replaced with wastage source selector

RepairOrderForm and ScrapSaleForm now also remove the company dropdown. Company is still stored in form state, but it is derived from the selected quarantine entry instead of being selected manually.

### UOM Auto-Fill from Product

All item forms now auto-fill the UOM field from `product.unit.name` when a product is selected via `handleProductChange()`. The UOM field is rendered read-only with `bg-slate-50` styling. Affected forms:
- QuarantineForm, WastageForm, DisposalForm, RepairOrderForm, ScrapSaleForm

### Additional Follow-Up Fixes

- **QuarantineDetails** now sends `decisionRemarks` to the backend, matching the service contract for per-item review notes.
- **QuarantineForm** now treats `sourceReference` as a source-driven dropdown. `Receiving` loads GRNs, `Production` loads production outputs, `Current Stock (Good)` lists **all approved products** (`ProductService.getAllUnpaged()`) and then auto-resolves the first matching `good + available` stock row in the selected sector, `Stock Check` loads completed or approved cycle-count plans, and `QC Failed` loads failed QC inspections. **Entity-wise sources** (`sector`, `department`, `employee`, `vehicle` / Vehicle Wise, `project`, `flock`) load dependent entity pickers. Entity select calls `POST /api/v2/quarantine-entities/ensure`. When a line **product** is chosen, the form checks open custody for that entity+product; if found it auto-fills `stockId`/qty/batch from custody; for `vehicle` source only, if the user has `quarantine.vehicle_stock_record`, it opens `EntityAssociatedStockModal` to **record previously unrecorded belongings** (qty + optional batch/remarks → `POST /api/v2/quarantine-entities/record-stock` adds sector **used** stock + custody; **does not** deduct good available). Other entity sources report the missing custody without opening the modal. The right rail lists **Associated stocks** grouped by product; **Vehicle maintenance** remains for `vehicle` only. For current-stock sources, each product selection **appends** a line (deduped by `stockId` so multiple batches for the same product can still be added), clears the picker, and sends `stockId` on create/sync; product and batch are read-only on stock-sourced lines and quantity is capped to the resolved `availableQty`. Existing saved references stay visible on edit even if the current list no longer contains them. `Customer Return` and `Other` now keep the same dropdown shell, but they show no live options until a dedicated source API is exposed.
- **RepairOrderForm** now persists draft line-item edits by calling `RepairOrderService.syncItems()` after header updates.
- **RepairOrderIndex**, **RepairOrderForm**, and **RepairOrderDetails** now use the compact SCM summary-strip plus side-rail layout pattern, and the details route now uses the shared print-preview flow instead of relying on an isolated print action.
- **RepairOrderForm** now exposes the vendor/workshop selector for external repair orders and blocks save until a vendor is selected when `repairType === "external"`.
- **RepairOrderDetails** now keeps repair completion on the details route only, and **RepairOrderService** now normalizes the completion payload to the backend's required `itemOutcomes` array so line-level repaired and failed quantities cannot be bypassed from the list view.
- **ScrapSaleForm** now persists draft line-item edits by calling `ScrapSaleService.syncItems()` after header updates.
- **ScrapSaleService** now normalizes both registered buyers (`buyer`) and manual buyer fields (`buyerName`, `buyerContact`) so update pages prefill correctly.
- **ScrapSaleIndex**, **ScrapSaleForm**, and **ScrapSaleDetails** now use the compact SCM summary-strip plus side-rail layout pattern; the index removes the broken expandable-row loader, keeps payment off the list modal, and now uses searchable select2-style controls for the status filter plus workflow status modal, the form requires a registered buyer or manual buyer name before save and uses shared searchable selectors for every dropdown surface, and the details route now uses the shared print-preview flow while keeping payment posting on the details page only.
- **ScmSearchableSelect** now uses its own SCM-specific react-select theme instead of the legacy Dashcode `select__*` skin, and the scrap-sale index no longer applies native input classes to the status filter wrapper. This fixes the filter dropdown rendering that had been showing the wrong menu styling on the dark scrap-sale index page.
- **QuarantineDetails** now exposes a permission-gated `Create Wastage` action when the entry has items decided as `wastage`, so the quarantine review screen can continue directly into the wastage workflow.
- **WastageForm** now accepts `quarantineEntryId` in the query string, preselects that quarantine entry in create mode, and pre-populates sector plus wastage items from the decided quarantine lines.
- **WastageForm (July 2026):** When a quarantine source is selected, draft line quantities are validated against **quarantine pool** stock on the backend (not Current Stock available/Good sector stock). Manual drafts still validate against available sector stock. The Total Qty summary note reflects which pool applies.
- **WastageDetails** no longer depends on a quarantine-only relation for every record. Non-quarantine wastage sources such as `production` now load without the SQL error that was previously triggered by `wastage-details/:id`.

### Stock return destination (June 2026)

- Shared UI: `StockReturnDestinationPicker` and `StockReturnModal` under `src/components/scm/`.
- **QuarantineDetails** and **RepairOrderDetails** open a return modal with per-line qty and a two-option destination (source sector vs main inventory).
- **RepairOrderForm** replaces the free sector dropdown with the shared destination picker (defaults to source sector).
- **RepairOrderForm replacement-aware default (July 2026):** When the selected quarantine entry has `replacementTransferSent` (a linked stock transfer already exists for that quarantine), Planned Return Destination defaults to **main store**. Switching to **source store** opens `ConfirmDialog` before applying; cancel keeps main store.
- **QuarantineIndex**, **RepairOrderIndex**, and **WarrantyClaimIndex** bulk modals (`ActionUpdateForm`) include the same picker for return/stock-release actions.
- **WarrantyClaimDetails** complete/reject/cancel dialogs include stock release destination when the claim has held stock lines.
- **StockLedger** adds `return_in` and `return_out` filter options for recovery traceability.
- Services: `QuarantineService.returnToStock(id, payload)`, `RepairOrderService.returnToStock(id, payload)`, warranty terminal actions pass `returnDestination` / `mainSectorId`.
- **ScrapSaleDetails** now reads the backend's actual monetary fields (`totalAmount`, `receivedAmount`), aligns payment methods to the API enum (`cash`, `bank`, `cheque`), resolves buyer display text from `buyerName` or the registered buyer record, and exposes settlement through the redesigned details-side command rail.
- **ScrapSaleDetails** now loads active receiving-account and revenue-ledger options for payment posting. When more than one eligible ledger exists, the record-payment form lets the user choose `Receiving Account` and `Revenue Ledger`; when only one target exists, the form leaves the field on auto-resolve.

### Source display names (September 2026)

- The API now returns `sourceDisplayName` on quarantine index/show/print responses (resolved server-side: product/stock → `Name · SKU`, vehicles → number plate, entities → model name when the stored reference is opaque).
- `QuarantineIndex` Source column, `QuarantineDetails` (trace, subtitle, detail item), `QuarantinePrint`, `QuarantineSinglePrint`, and the `quarantine_summary_report` print payload all render `sourceDisplayName` with `sourceReference` as the fallback. `QuarantineService.normalizeRecord` passes the field through.

### Vehicle custody keying + edit-mode entity hydration (October 2026)

- **Edit-mode entity gate:** `QuarantineForm` now hydrates `entityMeta` directly from the stored entry's `sourceId`/`sourceType`/`sourceReference` (+ `sourceDisplayName` for the label) instead of resolving a live option. The stored `sourceReference` is a display label (vehicle plate, sector/employee name) that can never resolve to a numeric `entityId`, and for vehicles `ensure()` expects the external transport id while `sourceId` holds the local `vehicles.id` — so re-picking was never viable. Hydration also loads the open-custody rail and (for vehicles) resolves the external transport id via `VehicleService.getOne` to fetch maintenance history. This fixes the misleading "Select an entity and wait for SCM sync" error on update when nothing is selectable.
- **Custody matching:** `QuarantineEntityService.getCustody` now passes through `hasPriorCustody`, `openCustodySectorIds`, and `openCustodySectorNames`. `handleProductChange` checks them before offering the record-stock modal: open custody in another origin sector → toast naming the sector(s); a product+vehicle already settled once (`hasPriorCustody`, even if now emptied/returned) → error toast, modal never re-opens; only a genuinely never-booked product opens `EntityAssociatedStockModal`. Backend custody matching now covers both the local `vehicles.id` and the external transport id, so issue-created custody is found.
- **Submit stale-line handling:** `refreshEntityAssociatedStocks` returns the fresh custody list (previously the stale check raced state). When a line's custody assignment is no longer valid, submit now shows a plain error toast ("re-check or remove the affected stock lines") instead of re-opening the settlement modal — re-settlement is only for never-booked products.
