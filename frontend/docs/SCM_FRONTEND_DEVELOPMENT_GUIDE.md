# SCM Frontend Development Guide

## Purpose

This document is the canonical frontend implementation guide for the SCM work in `frontend`.

It is written for frontend developers and GitHub Copilot so future work can be implemented against the backend documentation set in `backend/docs` without guessing how the current frontend is organized.

This guide is based on:

1. `backend/docs/SCM_IMPLEMENTATION_PLAN.md`
2. `backend/docs/SCM_BACKEND_DEVELOPMENT_GUIDE.md`
3. `backend/docs/ACCESS_CONTROL.md`
4. `backend/docs/BACKEND_BATCH_01_FOUNDATION_WAREHOUSE.md` (filename is historical; content is sector-storage-first) through `BACKEND_BATCH_24_VENDOR_SOURCING_PORTAL.md`
5. `mermaid_diagrams/procurement_asset_lifecycle_flow/procurement_asset_lifecycle_flow.mmd`
6. `mermaid_diagrams/supplychain_full_system_flow/supplychain_full_system_flow.mmd`

## Conflict resolution order

When backend docs disagree with each other, follow this order for frontend implementation:

1. `SCM_BACKEND_DEVELOPMENT_GUIDE.md`
2. `ACCESS_CONTROL.md`
3. `SCM_IMPLEMENTATION_PLAN.md`

## Active UI contract

1. `sectors` remain the operational location master for SCM. Do not introduce a separate branch master for procurement, stock, receiving, or reporting pages unless the backend contract changes.
2. On pages where users choose a sector and a company together, sector choice should drive company context automatically and sector lists should stay filtered to the active company.
3. Stock / inventory indexes and the inventory dashboard must load sectors with `SectorService.getSectorFilterList()` (Stage A) unless a page explicitly needs the other side of a from/to pair. **All** side uses unfiltered `GET /api/v2/sectors/selector`. **Permitted** side uses the filter list + `filterSectorOptionsByAccess`. Transfer index: From permitted, To all. Receive index: Transfer sector all, Receive sector permitted. Transfer form Product Request: From all, To permitted. Quarantine tab and quarantine index/form: Origin permitted, Quarantine sector all. Scrap-sale and wastage indexes use a permitted-sector multi-select (`sectorIds`, empty = all my sectors). Repair/scrap/wastage forms further clamp source quarantine pickers with `quarantineEntryTouchesAccess`. Empty option: **All my sectors** (permitted) vs **All sectors** (all). User assignment and Sector master stay unfiltered.
4. Historical labels such as `branch_transfer` are workflow or reporting labels only; they do not imply a separate branch-maintenance module in the current SCM scope.
5. Brands are category-scoped children of product categories. Active product create or update forms must load brands only from the selected category, and any inline brand creation flow must send that category context.
6. Active sourcing pages now treat vendor onboarding category as `local` or `fixed` and vendor business type as `manufacturer` or `reseller`; touched vendor selectors must preserve those labels.
7. RFQ invitation links now open a public `/vendor-quotation-portal/:token` route outside the authenticated shell, so portal pages must work without a JWT session while still reusing the shared service layer.
8. The mounted purchase requisition create route is a demand planner, not a plain create form. Keep its date filter switchable between product-request required date and created date; the filter controls both the item overview cards and the grouped request-information tabs. Planner row actions must send `purchase`, `transfer`, or `decline`, with decline staged only until submit and persisted by the backend as a cancelled product-request item. Processing groups generated PRs by company, sector, and product category.
9. Direct Requisition filters: `Sector`, `Category`, `Sub-category`, and `Child category` stay on the top row; the `Product` dropdown and the two stock-checkboxes (`Show low stock`, `Show out of stock`) stay on a dedicated second row. The product dropdown must list all approved products and is not narrowed by the other filters. Processing bucket order is the user staging/selection order, not alphabetical, and the bucket table renders a serial-number (SL) column before Action, with Note right of Purch. and before the remove icon.
10. Vendor **Credit limit** and **Opening balance** are field-level gated by the `vendor.financial` permission (`permissions.vendor.financial`). The inputs are hidden on the vendor create/update page (`CreateVendor.jsx`) and the quick-add `VendorModal` in the Purchase Order form when the user lacks it, and the fields are omitted from the payload — the backend also strips them in `StoreVendorRequest` / `UpdateVendorRequest`.
11. Number inputs never change value on mouse wheel: `installDisableNumberInputScroll()` (`src/utils/disableNumberInputScroll.js`) is installed once in `src/main.jsx` and covers every `input[type=number]` app-wide. Do not add per-input `onWheel` workarounds.

Use the root frontend batch docs, the backend lifecycle diagram, and the cross-project full-system diagram as the primary implementation references for mounted SCM pages.

## Current stock grid contract

`CurrentStockIndex.jsx` renders the current-stock snapshot grouped by product. The parent-row columns include:

- **Good** — `totalGoodQty`: good-condition available stock across all sectors/batches for the product.
- **Used** — a stacked 4-row cell showing total issue out-quantity attributed to `Employee`, `Vehicle`, `Department`, and `Project` (`employeeUsedQty`, `vehicleUsedQty`, `departmentUsedQty`, `projectUsedQty`). In default mode the API returns product-level breakdowns and `groupStocksByProduct()` uses those values. In recipient mode the API does not return the breakdown but each row carries the active `employeeId`/`vehicleId`/`departmentId`/`projectId`, so the frontend accumulates `availableQty` into the matching bucket. When all four buckets are zero (no attribution), the cell falls back to `formatNumber(totalUsedQty)`.
- **Total Available** — `totalAvailableQty`, computed as `totalGoodQty + totalUsedQty` so it always equals the sum of the two visible condition columns.

The `Sectors` cell shows a count and a preview of sector names. Its hover tooltip, and the `Batch` / `Expired Batch` count tooltips, are rendered via a `TableTooltip` helper that uses `createPortal` to attach a fixed-position `z-[9999]` tooltip to `document.body`. This avoids the table's stacking contexts entirely and guarantees the tooltip is always on top. Only the styled portal tooltip is shown; the trigger text does not carry a native `title` attribute.

The current-stock filter bar shows `Sector`, `Category`, `Subcategory`, and `Search` in the first row, with `Batch No.`, `Product`, `Expiry from`, and `Expiry to` in the second (wider `Product` sits in the 2fr slot, while `Search` sits in the narrower first-row slot).

The expanded child table (`ProductStockExpandedRows`) groups by `sectorId` + `batchNo`, summing `availableQty` into `totalGoodQty` and `totalUsedQty` per sector/batch group.

If an older backend batch still says `warehouse`, `warehouseId`, `dealer`, or legacy supplier wording, frontend SCM implementation must still use the canonical March 2026 rules:

- `sector` is the operational stock location language
- `vendor` is the canonical SCM supplier language

## Current frontend reality

The frontend is not a fresh SCM-only app. It is an existing React 18 + Vite application with a large route registry and CRUD-heavy page structure.

Verified implementation patterns to preserve unless a batch explicitly replaces them:

- Routing is centralized in `src/App.jsx`.
- Mounted route pages are lazy-loaded from `src/App.jsx` behind shared `Suspense` boundaries for the auth, print, and main app branches.
- Public token routes that must work without login are also registered in `src/App.jsx` outside the authenticated shell. The active SCM example is `/vendor-quotation-portal/:token`.
- Authenticated pages render through `src/layout/Layout.jsx`.
- Print pages render through `src/layout/PrintLayout.jsx`.
- API access is primarily class-based through `src/services/*.js` extending `src/services/ServiceBase.js`.
- `src/services/ServiceBase.js` currently defaults to the local backend at `http://127.0.0.1:8003`, keeps a remote fallback URL, injects JWT bearer tokens, builds query strings, and normalizes paginated response metadata.
- `src/services/ServiceBase.js` drops the `Authorization` header when no token exists, which is the required transport behavior for the public vendor quotation portal endpoints.
- Permission-driven rendering uses `src/components/ui/authorization/Renderer.jsx`.
- Sidebar menu registration is driven by `src/constant/data.js`.
- Permission constants are declared in `src/constant/permissions.js`.
- Existing feature folders usually follow `src/pages/{module}/` with index, form, detail, update, print, and helper components.
- Shared SCM page primitives live in `src/components/scm/`, including the canonical filter bar, data table, searchable select, page header, detail parts, status badge, and section-sync controls.
- Cross-cutting SCM section-sync rollout tracking lives in `docs/SCM_FRONTEND_SECTION_SYNC_TRACKER.md`.
- Cross-cutting mounted-grid standardization tracking lives in `docs/SCM_GRID_STANDARDIZATION_TRACKER.md`.
- Cross-cutting pagination and date-filter rollout tracking lives in `docs/SCM_PAGINATION_DATE_FILTER_TRACKER.md`.
- Cross-cutting DB-view optimization tracking now lives in `docs/SCM_DB_VIEW_OPTIMIZATION_TRACKER.md`.
- Supporting verification and rollout docs also include `docs/api-call-audit.md`, `docs/SCM_FAST_LOADING_OPTIMIZATION_TRACKER.md`, and `docs/SCM_BARCODE_VERIFICATION_ROLLOUT_TRACKER.md`.
- Legacy `src/pages/cost-centers/` and `src/pages/sbu/` folders still exist as unmounted leftovers, but the live route tree redirects those URLs to `sectors` and there are no active `CostCenterService` or `SbuService` wrappers in `src/services/`.
- Frontend smoke automation now covers `tests/smoke/batch01-flow.mjs` through `tests/smoke/batch21-flow.mjs`, plus `supplier-invoice-lifecycle-flow.mjs`, `scm-regression-fixes.mjs`, and `run-stock-suite.ps1`. Batch 20 seeds QC-department browse/detail/manage coverage, while Batch 21 seeds quarantine, repair-order, and scrap-sale list/detail coverage.

## Canonical frontend rules

### 1. Backend naming must win

- Use `vendors` as the SCM supplier entity.
- Treat `dealers` as legacy or separate distribution-facing records.
- Use `sectors` as the operational stock location language.
- Do not introduce warehouse-first labels into new SCM pages.
- Treat `sbus` and `cost-centers` as retired legacy masters. The live frontend should not expose dedicated SBU or cost-center management pages, and active SCM flows should rely on sector-centric location handling instead.

### 2. API rules

- New SCM services must target `/api/v2/*` endpoints.
- Reuse the current `ServiceBase` pattern first.
- Prefer adding module-specific custom actions to the service class instead of scattering raw axios calls in pages.
- The quotation index page should use the compact list contract and request `/api/v2/quotations?withItems=true` instead of loading detailed quotation rows one by one.
- If a module needs file upload, continue using `multipartConfig`.

### 2.1 Performance-owned SCM feeds

- SCM dashboard and reports analytics use `src/features/dashboard-hub/services/DashboardHubService.js` against `/api/v2/dashboard-hub/*`. Do not restore legacy workspace routes or page-level `Promise.all()` fan-out for removed Batch 15 dashboard pages.
- `src/services/StockService.js` now exposes `getCurrentSnapshot()` for `src/pages/stock/CurrentStockIndex.jsx`. Do not rebuild that page around a broad stock list plus a separate low-stock alert fetch.
- `src/pages/stock/CurrentStockIndex.jsx` loads sector/category/subcategory/product filter options from `GlobalDataContext` (same pattern as `StockLedger.jsx`) and batch numbers from `StockService.getBatchNumberSelector()` → `/api/v2/stock/batch-numbers/selector`. Employee and vehicle options come from `TransportService` (`/api/get-employee-list`, `/api/get-vehicle-active-list`); department and project options come from `DepartmentService.getSelector()` and `ProjectService.getSelector()`. These four recipient filters are passed through to `/api/v2/stock/current-snapshot` as `employeeId`, `vehicleId`, `departmentId`, and `projectId`. Do not derive filter dropdowns from loaded grid rows or dedupe categories from the product selector.
- Keep current-stock style reads on `StockService.getCurrentSnapshot()` and other dedicated collection endpoints. Do not treat snapshot-like route segments as if they were stock IDs or compose snapshot views through generic stock-detail calls.
- `src/services/ServiceBase.js` now owns `normalizePaginationMeta()`. Paged SCM services should return normalized `{ items, meta }` payloads and accept either snake_case or camelCase pagination keys from the backend transition layer.
- Server-paginated index grids must pass a real total into `ScmDataTable` via `resolveServerPaginationTotal()` from `src/utils/scmPagination.js`. Never derive `paginationTotalRows` from the current page item count when `meta.last_page > 1`.
- Summary print on mounted index pages uses `useScmSummaryPrint()` (`src/hooks/useScmSummaryPrint.js`) so **Print Report** fetches all filtered rows through `fetchAllPaginatedRows()` while the grid stays paginated. Pass the same list-loader filters in `buildListParams()` and reuse any client-side grouping/filter transforms in `transformRows` / `applyClientFilter`.
- Index product hierarchy filters preload approved SKUs on page load through `useProductHierarchyFilters()` (`minChars: 0`, `limit: 1000`). Standalone filter `ScmAsyncProductSelect` surfaces can pass the same `minChars` / `limit` props for browse-on-load behavior; form line pickers keep the default two-character typeahead.
- Lightweight selector reads are available for dropdown and warmup data through `/api/v2/products/selector`, `/api/v2/vendors/selector`, `/api/v2/companies/selector`, `/api/v2/sectors/selector`, `/api/v2/categories/selector`, `/api/v2/stock/batch-numbers/selector`, `/api/v2/acc-ledger-name/selector`, and `/api/v2/boms/selector`. Prefer `ProductService.getSelector()`, `VendorService.getSelector()`, `CompanyService.getSelector()`, `SectorService.getSelector()`, `CategoryService.getSelector()`, `StockService.getBatchNumberSelector()`, `AccountLedgerNameService.getSelector()`, and `BomService.getSelector()` for option lists and background warmers instead of fetching full resource payloads. Do not use full product/vendor/category/ledger/BOM collection calls with 500-1000 row limits for dropdowns; the full index endpoints are capped for grid pagination, while selector endpoints are the high-volume option-list contract. Product selectors include lightweight company and brand fields for company-scoped filters; sector selectors include `salesPointName`; account-ledger selectors expose `partyType`, `classId`, `subGroupId`, `code`, and `company_id` so bank/expense ledger consumers can filter without pulling full ledger rows; BOM selectors expose `bomNo`, `name`, `version`, `outputUom`, `outputQty`, `bomType`, `status`, and `productId` for work-order BOM dropdowns (use `BomService.getOne()` lazily when component preview is required).
- Product Request is now a reference implementation for selector-heavy SCM forms: `src/pages/product-request/ProductRequestForm.jsx` should use `useScmMasterData({ scope: "request-form" })` plus typed `ProductService.getSelector()` queries, not the heavier `form` scope or a 500-row product warmup. The matching request-intelligence sidebar should use `ProductRequestService.getRecentDemand()` instead of reading `items` arrays back out of the compact list endpoint.
- SCM reports should use `VendorProductScoringService.getScope()` for vendor/product filter scope and `getSummary()` for compact report scorecard rows. Keep `getAll()` for the dedicated vendor-scorecards workspace when factor details are needed; do not make reports derive filters from the full factor-detail scorecard payload.
- `stock-insights` (`src/pages/stock/StockInsights.jsx`) is the read-only stock-condition and product-trace workspace (Overview / Movement Trace / Flow Map tabs), linked under **Inventory** in `src/constant/data.js` and gated by `stock.read`. It follows the quarantine-info layout pattern (filter card → tab strip → KPI tiles / table) and reuses `ScmFilterBar` (`fieldsLayout="stack"`), `useProductHierarchyFilters` + `ScmProductHierarchyFields`, multi-select `ScmSearchableSelect` for sectors, and `useScmSummaryPrint("stock_insights_summary_report")` for the movement-trace print view (registered in `src/components/printing/documentPrintPayloads.js`). The Flow Map and product timelines are custom SVG (no chart or flow-graph library) with per-product colours from `src/pages/stock/stockInsightsUtils.js`; the map distributes locations around an ellipse using `orderNodesForFlow()` (traffic-weighted heavy-edge chain + 2-opt chord-crossing refinement, `countFlowCrossings()` measures it) and draws flows as chords with arrowheads; the backend endpoints are `/api/v2/stock-insights/{overview|movements|flow|category-summary}` and the route is also listed in `src/prefetch/scmRouteManifest.js`. Every selected movement category adds a dynamic tab beside Flow Map (`StockInsightsCategoryTab`) fed by `StockInsightsService.getCategorySummary()` — one tab per category with a total-count badge, metric cards from `category-summary`, a product-scope section above the cards (flow picks → coloured chips, else the hierarchy product, else the category breadcrumb), and automatic fallback to Overview when the category chip is removed. Flow-map product picks are sent as `productIds` to `category-summary` **and** `movements`, so the tab counts, the trace table and its print always agree. The trace print (`stock_insights_summary_report`) replaces its header cards with the category metric cards via the `summaryCards` prop threaded through `DocumentPdfViewerPanel` → `usePdfWorker`/`pdfRender.worker.js` → `GenericSummaryPdf` (also persisted on the sealed record snapshot by `buildSummaryPrintPayload`), and prepends a print-only `Sl. No.` counter column marked `alwaysVisible` so `filterPdfColumns()` never hides it when grid column preferences are customised. The **All Stock** tab (right-most, `StockInsightsAllStock.jsx`) renders `StockInsightsService.getAllStock()` as a server-paged state board (Sl. No. / Products / holding + flow + disposition columns / Total) with per-column totals tiles above it; holdings (`stocks` pools) and the open in-transit / return states are live, while wastage, disposed and scrap-sold cover the active date window. Its grid body is bounded and scrolls with a sticky header through `ScmDataTable`'s `fixedHeaderScrollHeight` prop, which applies `max-height` + `overflow: auto` to RDT's table wrapper (not the responsiveWrapper the SCM theme deliberately neutralises) so the pagination stays outside the scroll area.
- `src/pages/stock/StockLedger.jsx`, `src/pages/stock/StockValuation.jsx`, `src/pages/stock/StockReservations.jsx`, and `src/pages/stock/StockAlerts.jsx` now rely on server-side pagination. Do not restore `per_page: 250` browser preloads for those workspaces.
- Preview-only stock contexts such as `src/pages/cycle-count/CycleCountPlanForm.jsx` should use `StockService.getCurrentSnapshot()` scoped to the selected sector. Stock-lot selection flows should narrow `StockService.getAll()` by concrete form context such as `sectorId` instead of broad unscoped stock reads.
- `src/pages/vendors/VendorIndex.jsx` should render the list and print workspace from the paginated `/api/v2/vendors` payload directly. Do not re-fetch capability, contract, contract-item, or KPI collections just to decorate the base vendor table. The index endpoint eager-loads `contracts` (first-contract summary for `VendorResource`) and `contractItems` with nested `product:id,productName` so `VendorTable.jsx` / print rows can show Contracts and Contract Items columns (including `product_name` on line items) without extra requests.
- **Vendor Management filters (`VendorFilter.jsx`)** must pass query keys that match the backend index contract. `VendorService.getAll()` uses `ServiceBase.buildQuery()` so every non-empty filter field is forwarded. Use `vendor_id` (selector id) for the Vendor Name dropdown; use numeric `product_category` (category id) for Product Category; text fields use `vendor_code`, `phone`, `contract_no`, `bank_account_no`; date fields use `start_date` / `end_date`. Click **Search** to copy draft filters into `appliedFilters` — changing a field alone does not reload the grid.
- Auth session monitoring in `src/App.jsx` is now expiry-aware and visibility-aware. Do not reintroduce fixed 15-second auth polling loops.
- Heavy PDF, chart, calendar, map, and shared vendor libraries are now split in `vite.config.js` via `manualChunks`. Keep new heavy dependencies behind route or feature boundaries rather than pulling them into the startup path by default.
- Do not statically import a page component from another page when that same page is already lazy-loaded from `src/App.jsx`. Keep wrapper routes such as `src/pages/ecommerce/invoice-ecompage.jsx` lazy-loading `src/pages/utility/invoice-preview.jsx` so Vite can preserve route chunk splitting.
- `src/App.jsx` now treats the auth, print, and main app route trees as shared `Suspense` boundaries for lazy route components. When adding mounted route pages there, default to `lazy(() => import(...))` and keep them under those branch boundaries instead of restoring large static page-import blocks.
- `src/assets/scss/app.scss` is the startup stylesheet. Keep print-only rules out of that file; `src/layout/PrintLayout.jsx` now lazy-loads `src/assets/scss/components/_print.scss` when a `/_print/*` route mounts.
- Shared wrapper CSS imports such as `src/components/ui/Tooltip.jsx` should only include the Tippy theme and animation assets used by mounted routes. Do not reintroduce duplicate or demo-only Tippy stylesheet imports into the global startup path.

### 3. Route and page rules

- Until the app is deliberately re-architected, register new SCM routes in `src/App.jsx`.
- If a new SCM route must be reachable from email or another unauthenticated workflow, register it in `src/App.jsx` outside the authenticated layout branch and keep the page self-sufficient without Redux-auth assumptions.
- Keep SCM navigation grouped under the Supply Chain section in `src/constant/data.js`, with the guided overview route `scm-operations-guide` placed in the top-most slot.
- Create a dedicated page folder per module, using the current CRUD pattern.
- Mounted list and browsing grids should use `src/components/scm/ScmDataTable.jsx` as the canonical table wrapper. Do not introduce new direct `react-data-table-component`, PrimeReact `DataTable`, or `newTable/TableUi` list grids when extending live pages.
- Mounted SCM index pages should keep filter controls inside `src/components/scm/ScmFilterBar.jsx`. The shared bar now owns the responsive layout convention: filter inputs in the top row, then search, reset, and page actions in the lower action row.
- `ScmFilterBar` accepts `fieldsLayout="grid"` (default) or `fieldsLayout="stack"`. Use **stack** when a page needs a custom multi-row filter rail without the automatic 5-column child grid—for example, **Current Stock** (`CurrentStockIndex.jsx`) renders two explicit rows (pool/condition pills plus hierarchy dropdowns, then batch/search/expiry dates) while Reset and Search stay in the shared action row.
- Active SCM forms and filters on touched routes should use searchable select surfaces such as `src/components/scm/ScmSearchableSelect.jsx`, `SearchableSelect` from `src/components/ui/FromField.jsx`, or `ReactSelect` with the SCM filter styles. Do not introduce new plain native select-only experiences on active SCM pages.
- Filter controls inside any list page (SCM or admin) must follow the canonical 30px height + per-field `<label htmlFor>` pattern so the row aligns with `ScmDateRangeFields` and `ScmSearchableSelect`. Reuse the shared tokens from `src/components/scm/scmFilterStyles.js`:
  - `SCM_FILTER_LABEL_CLASSNAME` and `SCM_FILTER_CONTROL_CLASSNAME` for raw inputs/selects/Flatpickr filter children.
  - `<ScmFilterField label htmlFor>` (re-exported from `src/components/scm/index.js`) as the convenience wrapper.
  - For Category → Sub Category → Child Category → Product index filters, reuse `useProductHierarchyFilters` (`src/hooks/useProductHierarchyFilters.js`) and `<ScmProductHierarchyFields hierarchy={hierarchy} />` (`src/components/scm/ScmProductHierarchyFields.jsx`). The fields wrapper uses CSS `contents` so the four dropdowns join the parent `ScmFilterBar` grid as siblings (typical ~10-control bars pack into two rows at `lg:grid-cols-5`). All four dropdowns stay enabled; option lists start full and narrow only when a parent value is selected (do not disable or auto-clear children). Default `live={false}`: dropdowns are draft until **Search** calls `hierarchy.apply()`; pass `...hierarchy.queryParams` into the list `getAll` and include `hierarchy.appliedKey` in the load effect. Use `{ live: true }` only when the page should refetch on every filter change (Stock Issues). Reset must call `hierarchy.reset()`. Backend list endpoints should call `Controller::applyProductHierarchyFilter($request, $query, 'items.product')` (or `'product'` / `'details.product'` when the product lives on the header or a non-`items` relation). Do not copy a new cascade into each index.
  - `SCM_FILTER_REACT_SELECT_STYLES` (or `buildScmFilterReactSelectStyles({ isDarkMode })` for dark-mode-reactive pages) when a legacy `<ReactSelect>` filter has to stay in place. This keeps the option-object filter callback signature intact while locking the control to the canonical 30px height + dark-mode-friendly palette.
  - Do not reintroduce legacy Dashcode `Textinput` / `Select` / unstyled `<Flatpickr className="form-control py-2">` controls into filter rows; they render at non-canonical heights and ship without `htmlFor` bindings.
- Mounted SCM grids and queue tables should default to `SCM_DEFAULT_PAGE_SIZE` from `src/components/scm/scmGridDefaults.js`, which is now `100`. Do not hardcode older 10, 15, 20, or 25 row defaults on routed list pages unless the page is an intentional exception documented in the backend pagination guide.
- Mounted SCM grids should keep the shared rows-per-page options aligned with the current backend pagination contract. Product Request now sets the live default set for server-paginated procurement tables: `100`, `250`, and `500`.
- Mounted SCM grids that expose a meaningful business date should show a date range above the grid by reusing `src/components/scm/ScmDateRangeFields.jsx`. Use `startDate` and `endDate` in page state and service params so server-backed pages and client-filtered pages stay aligned.
- Prefer server-side date filtering whenever the page already uses server pagination. Use client-side date filtering only on local dataset workspaces such as snapshot, approval-inbox, payable-queue, or scorecard-style pages where the browser already owns the filtered record set.
- Add print routes only where backend documents or business workflows justify printed artifacts.
- When a page contains multiple API-backed visual sections, wire a dedicated sync action per section instead of falling back to a blanket full-page reload.
- Section sync actions must preserve current route params, page-local filters, and any cross-section filter dependencies already applied on the page.

### 4. Authorization rules

- Every new module needs permission constants in `src/constant/permissions.js`.
- Every new sidebar item must be gated by a permission in `src/constant/data.js`.
- Buttons and page actions should use `Renderer` or equivalent permission checks.
- `src/services/AuthorizationService.js` should evaluate the authenticated user's actual seeded permission list; do not reintroduce blanket admin bypasses except for explicit super-admin behavior.
- Treat the permissions screen as a read-only catalog view. New permissions must be added through the backend catalog and seeders, not through frontend CRUD flows.
- Frontend approval actions must assume backend workflow enforcement still decides final access.

### 5. Data and status rules

- Reflect backend statuses exactly in badges, filters, and action availability.
- Do not let users jump across state transitions that are not documented in backend docs.
- Product request demand lines may include products from different categories in one request. Do not enforce a single-category lock in selector queries, row validation, or submit guards.
- Stock availability views must respect the backend rule: no usable stock before PO-line QC completion and GRN completion stock posting.
- Do not keep active SCM modules coupled to retired SBU or cost-center lookup state in `src/context/GlobalDataContext.jsx`; live finance, tax, freight, QC, and note workflows must use sector-centric and module-specific data only.
- Retired SBU and cost-center frontend modules should not be restored under `src/pages/` or `src/services/` unless the product scope changes; legacy URLs are supported only through redirect routes in `src/App.jsx`.
- Vendor-payment approval limits now come from the separate approval-capability payload exposed by `/api/v2/get-my-info`. Touched role-admin and user-admin pages should manage those values in a dedicated Approval Capabilities group, and touched payment actions may precheck the resolved `vendor_payment.approval_limit` value for UX, but the backend `record-payment` validation remains authoritative.

### 5.1 Shared quick-action modal contract

- The shared mounted-grid workflow modal lives in `src/components/common/ActionUpdateFrom.jsx` and is the canonical surface for live quick status changes on SCM index pages.
- Route-level `ACTION_MAP`, `TRANSITION_RULES`, and `steps` must align with the backend status strings returned in list payloads. The modal now normalizes action-map keys before lookup, so mixed-case actions such as `startReview` remain valid.
- Pages that need workflow-specific modal fields must pass `workflowKind`. Current specialized flows are `warranty`, `warranty-claim`, `disposal`, `grn`, `supplier-invoice`, and `qc-inspection`.
- `supplier-invoice` quick actions must collect every backend-required payment field before calling `recordPayment()`. At minimum, the shared modal must supply `amount` plus `paymentDate`, and it should prefill the date from the planned payment or due date when present.
- `qc-inspection` quick actions must not treat `complete` as a plain status toggle. The shared modal has to collect a real inspection `result` (`passed`, `failed`, or `partial`) and any required warning-override note before calling the completion endpoint.
- Live quick-action parity now exists for warranty transfer, warranty-claim cancel, quarantine close, and disposal start. New pages should extend this shared modal contract instead of cloning page-specific status popups.
- Purchase requisitions should use `rfq_created` as the live sourcing handoff status throughout filters, workflow displays, and service payloads.
- BOM quick actions are limited to `submit`, `approve`, `activate`, and `deactivate`. Do not expose `obsolete` as a quick-action state unless the backend adds a real transition.
- BOM create/edit: product selectors browse approved catalog on open (`minChars: 0`); component UOM is read-only from product settings; header supports start/expiry dates and `bomCategory`; Components section shows per-UOM qty totals and a wide fixed Material column. Shared options live in `src/constant/bomOptions.js`.
- Work-order create/edit: Production type uses the same static list as BOM category (prefills from BOM `bomCategory`); BOM selector labels are `{bomNo} - {productCode|name} - {productName}`; Output product prefers selector finished-good `productName` (never BOM `name`); `BomService.normalizeRecord` maps product only from nested `product` / explicit API `productName` (no BOM-as-product fallback); Planned qty Unit is read-only from BOM `outputUom` and persisted as WO `uom`; BOM component preview shows colorful scaled UOM totals, total cost (৳), and larger body row text.
- Production output list and detail screens remain create and reverse surfaces. Do not add quick-action wiring for retired verify or send-to-QC routes unless the Batch 13 contract changes.

### 5.2 Production UI contract updates (May 2026)

- Mounted production-output routes now expose only `/production-output`, `/production-output-create`, and `/production-output-details/:id`; `/production-output-update/:id` has been removed from the authenticated route tree.
- Production index pages that already pass query filters to backend list endpoints should not add duplicate client-side filtering of paged rows (current examples: work-order and production-output indexes).
- Production-facing forms and dashboards should follow the compact manual-quotation visual grammar (header, compact KPI strip, section cards, and explicit action rails) to keep workflow context readable without oversized page chrome.
- Batch 13 production-output data normalization must preserve both `rejectQty` (canonical) and `rejectedQty` (compatibility alias) so list/detail/print surfaces remain consistent while backend payloads converge.
- Production stock posting semantics are completion-based from the frontend perspective: output creation updates work-order progress, while finished-goods ledger posting is finalized during work-order completion.

## Build commands

- **Work-order create/update form (September 2026)** — the Destination sector dropdown is disabled and auto-synced to the Production sector. The frontend always sends `destinationSectorId` equal to `sectorId`.

PowerShell execution policy may block `npm` and `npx`; use Vite's Node entrypoint directly:

```powershell
# Production build
node "./node_modules/vite/bin/vite.js" build

# Dev server
node "./node_modules/vite/bin/vite.js"
```
- Work-order create: production sector is required and uses `ScmSearchableSelect` with an initially empty placeholder. Destination sector is forced to match the production sector on the backend and is shown read-only. BOM preview (and work-order form) now shows **BOM wise unit cost**, **BOM wise total cost**, **Running unit cost**, and **Running total cost** for each material; running costs are derived from the latest `Product.basePrice`. Manual overhead cost can be entered in the preview total row and is persisted to `estimatedOverheadCost`; the overhead is included in both the BOM-wise and Running total summaries. Live cost summary in new mode is estimated from the BOM preview plus overhead.
- Work-order details, execution, production-output, BOM details, and BOM/work-order print views show the same four-column cost comparison whenever material costs are displayed.
- Work-order index and detail views render the sector as `ScmSectorBadge` and display product/sector names rather than raw IDs.
- Production-output create: work order and production sector use `ScmSearchableSelect`; destination sector UI removed — FG posts to production sector (`destinationSectorId` forced to `sectorId` on backend). **FG stock** (header beside Yield) reads finished-product available qty at `sectorId`. **Work order local stock** panel is two columns (WO local + production sector available, right column sky-tinted); top-up and sync refresh both. **Post output** requires funded local stock with no shortfall, issued ≤ funded, UOM, and at least one qty > 0. Output good/reject/rework fields are narrow; UOM is wider. Batch no auto-fills `BP-yymmddNNN` (editable). **Materials used**: Edit checkbox (default checked), editable Required/Issued when checked, **Apply changes** → `PUT /work-orders/{id}/items/{item}`; **Add extra item** → `POST /work-orders/{id}/items` with required reason (`isExtraItem` / `extraItemReason`). **Include labour?** checkbox loads live sales labour (`SalesService.getLabourInfoList`); cost auto-fills from `fPrice` → `cPrice` → `oPrice` (`labourCostUtils.resolveLabourCost`) and remains editable; submits `isLabourBill`, `labourId`, `labourCost`.
- Frontend production regression minimum is `npm run smoke:batch13:contract`; run `npm run smoke:batch13` only when local backend/frontend servers and seeded credentials are available.

### 5.3 Receiving UI contract updates (May 2026)

- Receiving workflow is now `PO -> QC (from PO lines) -> GRN from QC outcomes -> GRN completion step (stock posting + invoice handoff)`.
- Runtime authority details:
  - PO is the arrival gate: QC start is unlocked only after PO is `sent`.
  - GRN create is from completed QC with result `passed`/`waived`.
  - GRN finalize is `Adjust from QC & Post Stock` (no runtime “verify” action; legacy only).
  - Supplier invoice enablement requires GRN `completed` + `adjustedAt` + `stockPostedAt`.
  - GRN list/detail normalization must keep QC reference fields populated from backend payloads (handle both snake_case and camelCase API keys).
  - Supplier-invoice create-from-GRN quantity mapping must mirror backend fallback (`acceptedQty` -> `adjustedQty` -> posted quantity) and render backend eligibility failures directly.
  - Supplier-invoice Tax % and Round are invoice-level inputs rendered once in the totals footer of the Invoice Lines / GRN Invoice Preview section (never per row). Tax % applies to the sum of line totals after per-line discounts and excludes the GRN unload bill; Round is a signed flat adjustment. `SupplierInvoiceService.buildPayload`/`createFromGrn` send both at the top level, and edit mode derives equivalent single values from legacy per-line data when the API returns `taxRate`/`roundAmount` as `null`.
- Putaway routes, menu entries, and prefetch manifest entries are retired from runtime UI.
- GRN `verify` / “Verify & Send to QC” is **legacy-only**; keep the endpoint for historical records but do not surface the action in active UI.
- GRN quick actions should use adjustment-oriented status progression and avoid putaway-only transitions.
- Do not reintroduce legacy GRN runtime shortcuts (`receive`, `complete`, manual create/from-po bypass paths) in mounted active flows.

## Current frontend audit summary

### Already present and reusable

- Vendor master pages and service
- Product master pages and service
- Company, sector, department, user, permission, and project master pages
- Tax rules, freight rules, QC parameter master pages
- Payment receive and payment payable pages
- Credit note and debit note pages
- Supplier invoice service exists
- SCM route, permission, and menu registration already exists for many downstream modules such as product request, purchase requisition, RFQ, quotation, purchase order, GRN, and QC.

### Current SCM wiring status

The app now contains mounted SCM routes, service wrappers, and page folders through Batch 21, with dedicated smoke coverage now extending through Batch 21. The main remaining gap is targeted contract verification depth and later-batch verification maintenance, not basic route creation.

Verified April 2026 audit findings:

- SCM dashboard, approval inbox, reports, payable queue, stock dashboard, and current-stock snapshot pages are mounted in `src/App.jsx` and backed by dedicated service wrappers.
- Product request, purchase requisition, RFQ, quotation, purchase order, GRN, supplier invoice, QC inspection, stock, and stock movement pages are present in `src/pages/` and registered in the mounted route tree.
- A dedicated guided overview page now exists at `src/pages/scm-operations-guide/ScmOperationsGuide.jsx`, linking the full SCM lifecycle and key setup pages from a single user-facing surface.
- A dedicated vendor scorecard workspace now exists at `src/pages/vendor-scorecards/VendorScorecardIndex.jsx`, giving sourcing teams a first-class page for browsing, filtering, and refreshing persisted vendor-product scorecards outside quotation comparison and reporting.
- Foundation, access-control, master-data alignment, procurement, receiving, inventory, QC departments, and the Batch 21 loss-recovery pages now have live frontend wiring and documented execution status in the root batch files.
- The mounted `src/` frontend code no longer imports `src/constant/scmDummyData.js`. Remaining drift is about route-by-route verification depth or legacy leftovers, not mock-data-driven mounted SCM pages.
- SCM transaction services for the live procurement path already exist, including `ProductRequestService.js`, `PurchaseRequisitionService.js`, `RfqService.js`, `QuotationService.js`, and `PurchaseOrderService.js`.
- Existing master-data services remain reusable, but service response shapes still need case-by-case verification when a page expands beyond the currently mounted route set.
- Vendor-product scoring is no longer only an embedded quotation and reporting concern; the dedicated route, sidebar entry, and guide link now expose it as an explicit procurement-era decision surface while keeping the live score data sourced from the existing `/api/v2/vendor-scorecards` endpoints.
- The live route tree also includes QC departments, quarantine, repair orders, scrap sales, wastage, vendor returns, warranties, warranty claims, BOM, work orders, production outputs, cycle counts, and compliance pages.
- Heavy SCM refresh endpoints now use an asynchronous `202 Accepted` contract. `stock-alerts/generate`, `replenishment/run`, and `vendor-scorecards/recalculate` return the current persisted payload plus a queued status message while the backend worker completes the expensive refresh in the background.
- Settings → **Stock Alert Configuration** (`/stock-alert-configuration`) manages sector policy thresholds (`sector_stock_policies`) via `StockAlertConfigurationService`. GRN receive and stock-transfer create prompt when a product+sector config is missing. See `docs/FRONTEND_STOCK_ALERT_CONFIGURATION.md`. Inventory → Stock Alerts remains the runtime event workspace.
- The live tax-rule, freight-rule, QC-parameter, debit-note, and credit-note surfaces have been normalized away from copied SBU and cost-center semantics. Their active forms, details, update flows, and print surfaces should now be treated as module-specific implementations rather than legacy master-data clones.
- The `src/pages/cost-centers/` and `src/pages/sbu/` folders still exist in the source tree, but they are legacy unmounted leftovers. Backward compatibility for bookmarked URLs now lives only in `src/App.jsx` redirects to `sectors`, and the corresponding dedicated service wrappers have already been removed.
- The live permissions map now includes the module keys still consumed by mounted shift, tax-rule, freight-rule, QC-parameter, debit-note, and credit-note pages. When hardening older CRUD screens, prefer extending `src/constant/permissions.js` and correcting copied module references before adding page-local permission workarounds.
- The live permissions screen is a seeded catalog browser only. Role creation and role update pages are the supported way to assign access to users through role membership.
- The active vendor management surface now relies on the real `vendor-update/:id` route and instance-backed service calls. Treat `src/pages/vendors/VendorIndex.jsx`, `VendorTable.jsx`, and `UpdateVendor.jsx` as the canonical path for list, bulk status, and edit flows rather than the older copied modal helpers under `src/pages/vendors/model/`.
- The active reporting dashboard and stock-current surfaces now rely on backend-owned shaped feeds instead of browser-side aggregation. Treat `DashboardHubService` (hub tabs), `StockService.getCurrentSnapshot()`, and `VendorProductScoringService` as the canonical SCM performance-safe read paths for those workspaces.
- The old quick-setting shortcut drawer has been retired from the authenticated layout because its shipped card targets no longer exist in `src/App.jsx`. When reintroducing shortcut cards, register only routes that are currently mounted.
- Frontend smoke scripts now extend through Batch 21. Future verification work should keep using the same seeded Playwright plus API pattern for later batches instead of treating QC departments or the quarantine and recovery flow as uncovered surfaces.
- `docs/api-call-audit.md` and `docs/SCM_BARCODE_VERIFICATION_ROLLOUT_TRACKER.md` remain active supporting trackers, while `docs/frontend wiring batches/` is currently an empty retired placeholder and should not be reused as a source of truth.

Because of that, the main SCM frontend gap is not route creation. It is keeping the mounted route tree contract-accurate, maintaining smoke coverage as newer batches land, and continuing batch-by-batch verification against the live `/api/v2/*` backend.

## Documentation set in this folder

Read this guide first, then follow the single canonical batch-doc set in order:

1. `FRONTEND_BATCH_01_FOUNDATION_ARCHITECTURE.md`
2. `FRONTEND_BATCH_02_ACCESS_NAVIGATION_WORKFLOW.md`
3. `FRONTEND_BATCH_03_MASTER_DATA_ALIGNMENT.md`
4. `FRONTEND_BATCH_04_PRODUCT_REQUEST.md`
5. `FRONTEND_BATCH_05_PURCHASE_REQUISITION.md`
6. `FRONTEND_BATCH_06_RFQ_QUOTATION.md`
7. `FRONTEND_BATCH_07_PURCHASE_ORDER.md`
8. `FRONTEND_BATCH_08_GRN_SUPPLIER_INVOICE.md`
9. `FRONTEND_BATCH_09_QC_PUTAWAY.md`
10. `FRONTEND_BATCH_10_STOCK_ALERTS.md`
11. `FRONTEND_BATCH_11_TRANSFER_ISSUE_RETURN.md`
12. `FRONTEND_BATCH_12_WASTAGE_RTV_WARRANTY_DISPOSAL.md`
13. `FRONTEND_BATCH_13_PRODUCTION_BOM.md`
14. `FRONTEND_BATCH_14_AUDIT_CYCLE_COUNT.md`
15. `FRONTEND_BATCH_15_REPORTS_DASHBOARD.md`
16. `FRONTEND_BATCH_16_PAYMENT_DATE_AND_PRIORITY.md`
17. `FRONTEND_BATCH_17_QC_WARNING_OVERRIDE.md`
18. `FRONTEND_BATCH_18_LOW_STOCK_SNOOZE_AND_LEAD_TIME.md`
19. `FRONTEND_BATCH_19_VENDOR_PRODUCT_SCORING.md`
20. `FRONTEND_BATCH_20_QC_DEPARTMENTS.md`
21. `FRONTEND_BATCH_21_QUARANTINE_REPAIR_SCRAP.md`

Execution status is now tracked inside the root `FRONTEND_BATCH_01` through `FRONTEND_BATCH_21` files.

There is no separate frontend wiring batch plan anymore. Each root batch file now serves both roles:

- the implementation specification for that batch
- the current execution status and verification record for that batch

Frontend batch numbering stays close to the backend lifecycle order for traceability, but later admin and exception-flow follow-ups can map to higher-numbered backend batches. Always use each frontend batch file's `Backend` or `Backend alignment` header as the canonical cross-reference.

That means some later completion-feature batches such as payment scheduling, QC warning override, low-stock snooze, lead-time coverage, and vendor scoring attach to earlier points in the lifecycle diagram even though they are implemented later in the numbered batch sequence.

Supporting docs that stay active alongside the root batch set:

- `api-call-audit.md`
- `FRONTEND_STOCK_ALERT_CONFIGURATION.md` — Settings configuration pages and GRN/transfer missing-config prompts (separate from runtime Stock Alerts)
- `SCM_ROUTE_PREFETCH_IMPLEMENTATION_TRACKER.md`
- `SCM_FRONTEND_SECTION_SYNC_TRACKER.md`
- `SCM_GRID_STANDARDIZATION_TRACKER.md`
- `SCM_PAGINATION_DATE_FILTER_TRACKER.md`
- `SCM_DB_VIEW_OPTIMIZATION_TRACKER.md`
- `SCM_PERFORMANCE_OPTIMIZATION_TRACKER.md`
- `SCM_FAST_LOADING_OPTIMIZATION_TRACKER.md`
- `SCM_BARCODE_VERIFICATION_ROLLOUT_TRACKER.md`
- `../../backend/docs/SCM_API_PAYLOAD_OPTIMIZATION_TRACKER.md` for backend endpoint payload restructuring in frontend sidebar order
- `frontend wiring batches/` is currently an empty legacy folder and is not part of the active documentation set.

## Performance & lazy-loading conventions (April 2026)

Established by the Phase A–F SCM performance initiative (see `SCM_PERFORMANCE_OPTIMIZATION_TRACKER.md`). Apply these to every new module:

- **Heavy renderers must be `React.lazy`-wrapped.** PDF surfaces (`@react-pdf/renderer`), vector maps (`@south-paw/react-vector-maps`), and any chart pack >100 KB gz must live in a thin wrapper file (`Foo.jsx`) that lazy-imports `FooInner.jsx`. Consumers import the wrapper as a regular default; the wrapper renders `<Suspense>` with a small fallback. The canonical examples are `src/components/printing/DocumentPdfViewerPanel.jsx`, `DocumentSinglePreviewModal.jsx`, and `src/components/partials/widget/WorldVectorMap.jsx`.
- **Do not add new top-level `framer-motion` page transitions in `Layout.jsx` or in any high-traffic shell.** A plain `<div key={location.pathname}>` is the standard. Use framer-motion only for opt-in, transform-only micro-interactions inside individual widgets.
- **`vite.config.js` `manualChunks` is the single source of truth for vendor splitting.** When adding a heavy dependency, add a matching `manualChunks` branch (e.g., `if (id.includes('node_modules/big-lib')) return 'big-lib';`) so the global `vendor` chunk does not regress past ~1.5 MB raw / ~530 KB gz.
- **Server pagination is the default for index pages.** `ScmDataTable` already supports `paginationServer={true}` + `onChangePage` + `onChangeRowsPerPage` + `paginationTotalRows`. Pages should pass `?page=` + `?per_page=` (or `?perPage=`) to the backend and consume the `{ data, meta: { total, perPage, currentPage } }` shape that the SCM controllers return.
- **Backend payload shaping is tracked in sidebar order.** When a frontend page still needs full-resource data for an index, filter, or option list, update the paired row in `../../backend/docs/SCM_API_PAYLOAD_OPTIMIZATION_TRACKER.md` and migrate the page to a compact list, selector, summary, or detail contract in the same task.
- **List endpoints use opt-in heavy eager loads.** Large nested relations on PO / PR / GRN-style endpoints are gated behind `?withItems=1`. Only request `withItems=1` from detail/edit pages, not from index lists.
- **Product Request has dedicated summary/context sidecars.** `src/pages/product-request/ProductRequestIndex.jsx` should source aggregate cards from `ProductRequestService.getSummary()` and send the free-text filter as backend `search`, while `src/pages/product-request/ProductRequestForm.jsx` should source recent same-product demand from `ProductRequestService.getRecentDemand()`. Do not rebuild those UI sections from compact `/product-requests` list rows.
- **Product Request index status column:** the list returns both `status` and `currentApprovalStep`. For in-flight requests, the grid passes **`currentApprovalStep`** into `ScmStatusBadge` as the optional **`label`** (colors still come from `status`) so multiple workflow tiers that map to the same aggregate status remain distinguishable. See `docs/FRONTEND_BATCH_04_PRODUCT_REQUEST.md` and `../../backend/docs/PRODUCT_REQUEST_WORKFLOW.md`.
- **Sector names in SCM grids are rendered with `ScmSectorBadge`.** `src/components/scm/ScmSectorBadge.jsx` is the single shared component for all index pages with sector columns. Pass a sector object (`name`, `salesPointName`) or a plain string; the badge uses a consistent teal highlight with `default`, `source`, and `destination` variants. Use `selector` for sort text and `cell` for the JSX badge.
- **Quotation index row previews use the full quotation record.** `src/pages/quotation/QuotationIndex.jsx` should hand the row-level preview button a full quotation object so `DocumentSinglePreviewModal` can render `quotation_summary_report` through `QuotationSinglePrint` with the same branded single-record structure used by product request printing.
- **Quotation preview company logos must be normalized before they reach the PDF renderer.** The backend quotation resource should emit an absolute `company.image` URL that matches the product-request contract so `@react-pdf/renderer` can load the logo inside the single preview.
- **`GlobalDataContext` is the single shared cache for dropdowns/lookups.** When you need a lookup list, call `fetchData('foo')` from the context — the in-flight Promise is deduped, so concurrent components mounting at the same time will share one HTTP call. The provider value is memoized; do not introduce new top-level providers that re-derive the same arrays.
- **Backend caching is read-through with TTL only, not observer-driven.** Dashboard / aggregate endpoints (stock dashboard 90 s, account summary 60 s, compliance metrics 300 s, current/category stock 60 s) tolerate a short staleness window. If you add a new aggregate endpoint, follow the same `Cache::remember(...)` pattern with a versioned key (`scm.{area}.{name}.v1:{...}`).
- **Stock-dashboard aggregates are PostgreSQL MATERIALIZED VIEWs.** `view_scm_stock_sector_summary` and `view_scm_stock_pressure_points` are kept fresh by `App\Jobs\RefreshScmStockMaterializedViewsJob` running every 5 minutes from `App\Console\Kernel::schedule()` via `REFRESH MATERIALIZED VIEW CONCURRENTLY` (with a non-concurrent fallback). When you add a new dashboard aggregate that doesn't change per-request inputs, prefer this pattern over a regular VIEW + per-request CTE.

## Route warmup and rolling pagination (April 2026)

The SCM frontend now ships a route-aware warmup system for menu-driven navigation. The canonical implementation lives in:

- `src/prefetch/responseCache.js`
- `src/prefetch/scmRouteManifest.js`
- `src/prefetch/prefetchPolicy.js`
- `src/prefetch/routeRequestTracker.js`
- `src/prefetch/RoutePrefetchContext.jsx`
- `src/prefetch/PrefetchNavLink.jsx`
- `src/prefetch/usePrefetchNavigate.js`

Apply these rules when extending or debugging the system:

- **Measure chunk output before changing split rules.** `vite.config.js` already isolates major library families such as PDF, chart/map, calendar, leaflet, PrimeReact, forms, icons, state, dates, table, DnD, and notification libraries. Do not add speculative page-level manual chunks unless a fresh build log or route smoke shows a specific SCM page is blocking navigation.
- **The shared GET cache in `src/services/ServiceBase.js` is the first reuse layer.** SCM route warmup now primes the same GET request paths pages already use on mount. Do not add page-local duplicate caches for the same collection requests unless a route has a documented special case.
- **Global selector dropdowns have a short loaded-data cache.** `src/context/GlobalDataContext.jsx` keeps a 60-second in-memory cache for selector-style dropdown types (`companies`, `sectors`, `vendor`, and `products`) on top of the shared GET cache. Routine form/filter mounts should call `fetchData(type)` and reuse the loaded option array; mutation or manual sync flows that need fresh data can call `fetchData(type, { force: true })` or `clearCachedData(type)` before reloading.
- **Menu-driven route warmup is manifest-owned.** `src/prefetch/scmRouteManifest.js` is the source of truth for which SCM routes can warm chunks, which service calls they start, which shared warmers they depend on, and whether they support rolling 3-page pagination.
- **Shared warmers are semantically memoized.** `src/prefetch/scmRouteManifest.js` reuses `sharedWarmers` such as `foundationForm` and `rowAccess` for a short 15-second window per warmer key and user id. Use `getSharedWarmerMemoStats()` in local browser probes when validating reuse; do not add duplicate page-local foundation warmup just to compensate for route bursts.
- **Dynamic detail-route warmup is manifest-owned too.** For list routes that open detail screens from row clicks, add a `buildDetailPath(record)` function on the list entry plus a matching dynamic manifest route such as `/purchase-order-details/:id` or `/grn-details/:id`. `RoutePrefetchContext` now passes parsed route params into warmup jobs, and `ScmDataTable.jsx` uses that manifest metadata to warm detail chunks plus `getOne(id)`-style requests before the existing navigation runs.
- **Sidebar intent uses the shared prefetch link.** `src/components/partials/sidebar/Navmenu.jsx`, `Submenu.jsx`, and `Multi.jsx` now route through `src/prefetch/PrefetchNavLink.jsx`. New SCM sidebar links should stay on that path instead of calling warmup APIs ad hoc from pages.
- **Manifest-backed hub and card links should use the same prefetch link seam.** SCM hub pages such as `src/pages/scm-dashboard/ScmDashboard.jsx` and `src/pages/scm-operations-guide/ScmOperationsGuide.jsx` should render manifest-backed module jumps with `src/prefetch/PrefetchNavLink.jsx`, not raw `Link`, so dashboard and guide jumps warm routes the same way the sidebar does.
- **Report and vendor return links back into warmed SCM routes use the same seam.** If a report card, vendor details page, vendor edit page, or similar non-sidebar surface links into a manifest-backed SCM route such as `/scm-dashboard`, `/vendor-scorecards`, or `/vendors`, use `src/prefetch/PrefetchNavLink.jsx` for declarative navigation and `src/prefetch/usePrefetchNavigate.js` for imperative returns.
- **Programmatic manifest-backed navigation must use the shared helper when it bypasses sidebar and row-click seams.** `src/prefetch/usePrefetchNavigate.js` wraps `useNavigate()` and starts manifest warmup before navigation when the target path is warmable. Use it for action buttons, dropdown items, compare flows, workflow redirects, and save or cancel returns into manifest-backed SCM list or detail routes rather than calling raw `navigate(...)` directly.
- **Login warmup starts from the authenticated shell, not from individual pages.** `src/layout/Layout.jsx` collects accessible SCM menu routes after auth, sorts them by manifest priority, and queues bounded warmup through `RoutePrefetchContext` and `src/prefetch/scmBootstrap.js`. On every authenticated tab (including new tabs): (1) `prefetchFoundationPack()` writes selector data to the cross-tab response cache, (2) the landing route uses `login-primary`, (3) the top 3 permission-filtered menu routes use `login-immediate` for module chunk preload plus summary endpoints only. `login-form.jsx` also prefetches the foundation pack before navigating to `/dashboard-hub`. Do not restore the old menu-wide idle warmup loop.
- **Prefetch concurrency is adaptive and source-aware.** `src/prefetch/prefetchPolicy.js` derives queue width from browser network and device hints. Slow connections, `saveData`, offline state, low memory, or low core counts reduce `maxConcurrentJobs`; background sources such as `login-idle` also get a separate `backgroundMaxConcurrentJobs` budget. User-intent sources such as `hover`, `row-click`, `action-button`, and `workflow-action` receive priority over idle/background jobs.
- **Heavy warmers are active-mode only.** Background sources such as `login-idle` skip expensive shared/custom warmers for full foundation data, product catalogs, vendor scorecard selectors, report workspaces, stock snapshots, and stock-alert detail lists. Active sources such as hover, click, row-click, and workflow actions still run those warmers when a user shows intent for that route.
- **Post-login warmup is bounded (June 2026).** The layout no longer warms every accessible SCM route. It limits immediate warmup to the landing page plus three high-priority routes and relies on hover/click prefetch for everything else.

- **Employee/vehicle auto-sync removed (November 2026).** The layout no longer runs `runPostLoginSync` on login and no longer shows the summary toast. Employee and vehicle sync now run silently on the backend once every 48h via `scm:sync-employees-and-vehicles`. Manual sync remains available under **Profile → Employee Sync / Vehicle Sync** (with toast feedback) and on the Employees page.
- **Rolling pagination is table-driven.** `src/components/scm/ScmDataTable.jsx` notifies the route prefetch provider when the user reaches a page threshold. For manifest routes with `pagination.enabled`, route warmup fetches page 1 only by default; the app warms the next 3 pages when the user reaches page 3, page 6, page 9, and so on.
- **Shared request observation replaces page-by-page registration.** `src/prefetch/routeRequestTracker.js` watches successful GET collection requests so the provider can reuse the current filter and page-size context for rolling warmup without requiring each list page to publish custom state.
- **Prefetch instrumentation is dev-flagged.** For local profiling, run `localStorage.setItem('scm.prefetch.debug', '1')` in the browser console and reload the SCM shell. The Vite dev build then logs prefetch events and publishes the latest snapshot at `window.__SCM_PREFETCH_METRICS__`; code can also call `useRoutePrefetch().getPrefetchMetrics()`. Production builds keep this output disabled by default.
- **Mutations clear the warmed GET cache.** `src/services/ServiceBase.js` clears the shared response cache after POST, PUT, PATCH, and DELETE requests. The existing “Clear Cache” UI now clears both backend cache and the frontend warm cache.
- **Manifest coverage must stay aligned with both live menu links and helper-driven routes.** When a page adds a new SCM menu destination or a new `usePrefetchNavigate()` target, update `src/prefetch/scmRouteManifest.js` in the same change. Current follow-up coverage explicitly includes `/vendors`, `/vendor-details/:id`, `/projects`, `/projects/:id`, `/scm-operations-guide`, and `/quotation-compare/:rfqId`.
- **Only exact manifest-backed targets belong on the helper.** The route-prefetch audit should treat raw `navigate(...)` calls to `-create`, `-update`, execution, variance, or other workflow-only routes as out of scope unless those routes are intentionally added to the manifest. Exact manifest-backed list, detail, and comparison routes should not bypass `PrefetchNavLink`, `ScmDataTable`, or `usePrefetchNavigate()`.
- **Stable React keys matter on warmed SCM surfaces too.** Expanded detail tables and editable line-item tables on manifest-backed pages should use record-derived keys or client-side draft keys, not `key={index}`, because filter changes, refreshes, insertions, and removals otherwise remount rows and produce misleading runtime behavior while the warmup system is working correctly.
- **Use the shared draft-row helper for editable SCM collections.** `src/helpers/draftItemKeys.js` is the default helper for add/remove/edit row collections on SCM forms. Initialize draft rows through that helper, reload backend items through it when the form hydrates, and keep row rendering keyed by `item.clientKey` so manual additions and deletes do not remount sibling rows.
- **Skeletons and print templates are the only accepted index-key exceptions in this audit path.** Loading placeholders and paginated print rendering may still use positional keys because they do not preserve editable in-memory row state, but live list, detail, and form collections should not.
- **Custom or one-shot exceptions must stay explicit.** The current manifest treats `scm-dashboard`, `scm-approvals`, `scm-reports`, `stock-dashboard`, `stock-current`, `stock-alerts`, `payable-queue`, `qc-departments`, and `vendor-scorecards` as custom warmup routes rather than rolling 3-page list routes. Keep those exceptions documented in the manifest and in the route-prefetch tracker.
- **`stock-current` remains a snapshot exception.** Its backend endpoint is a full current-stock snapshot used for on-page summary cards, so it does not participate in rolling 3-page pagination until the backend exposes a separate paginated feed plus summary contract.
- **The implementation is queue-based for API warmup; static assets use a production service worker.** Browser async requests provide network parallelism for authenticated GET warmup. Production `scm-deploy` builds inject `registerSW.js` from `vite.config.js` (`injectRegister: 'script'`) to precache hashed JS/CSS/fonts while leaving `/api/*` uncached in the service worker. API reuse stays in `responseCache.js`. Hashed assets still use nginx `public, immutable`; `index.html` stays `no-cache`.

## Cross-tab response cache and foundation pack (June 2026)

New browser tabs cold-start their own JavaScript context, so in-memory caches and per-tab `sessionStorage` do not help when a user opens SCM in another tab. The cross-tab layer lives in:

- `src/prefetch/responseCache.js` — `localStorage` persistence (`scm.responseCache.v2.*`), 30-minute TTL for stable selectors/summaries, LRU prune at ~4 MB, `BroadcastChannel('scm-response-cache')` for memory L1 sync across tabs, full clear on logout via `src/hooks/useLogout.js`
- `src/prefetch/scmBootstrap.js` — `prefetchFoundationPack()` and top-route module preloads
- `src/services/ScmFoundationService.js` — `getFoundationPack()` with fallback to parallel selector calls
- Backend `GET /api/v2/scm/foundation-pack` — one combined payload (companies, sectors, departments, projects, units, categories, subcategories, vendors) with a 2-minute server cache per user

Rules:

- **Do not cache authenticated API responses in the service worker.** Token/header complexity and stale-data risk stay in `responseCache.js`.
- **Use stale-while-revalidate shells on hot routes.** `src/components/scm/ScmPageSkeleton.jsx` renders immediately when a page is loading and has no cached data; when cached data exists, show it while refresh runs in the background.
- **Logout must clear cross-tab cache keys.** `clearResponseCache()` wipes `scm.responseCache.v2.*` and legacy session keys.

## New-tab static asset loading (June 2026)

Browser **disk cache** for hashed JS/CSS on scm-deploy is unchanged (`Cache-Control: public, immutable` from nginx). A new tab still creates a fresh JS context, so the remaining cost is **parse/execute time**, not re-downloading multi-megabyte bundles.

Optimizations in this layer:

- **Lazy verification search shell.** `src/components/partials/header/Tools/SearchModalTrigger.jsx` loads `SearchModal` only after the user clicks Search / Verify, keeping the PDF print registry off the Layout critical path.
- **Lazy print components.** `src/components/printing/documentPrintComponentLoaders.js` resolves `printComponentKey` entries from `documentPrintPayloads.js` via dynamic `import()` (`genericSummaryPdf`, product-request, disposal, stock-issue, quotation single print, etc.).

## Summary print orientation (August 2026)

All SCM summary-print index and report pages (except quarantine) expose **Landscape / Portrait** while the PDF viewer is open.

Shared pieces:

| Piece | Path | Role |
| --- | --- | --- |
| Hook state | `src/hooks/useDocumentPrintView.jsx` | `printOrientation` / `setPrintOrientation`, default from `documentPrintPayloads` registry |
| Toggle UI | `src/components/printing/PrintOrientationToggle.jsx` | Pill toggle in page header (left of Back to Table / Print Report) |
| Resolver | `src/components/printing/resolvePrintOrientation.js` | `orientationProp → snapshot.orientation → config.orientation → fallback` |
| Preview | `DocumentPdfViewerPanel` | Forwards `orientation={printView.printOrientation}` to the loaded print component |
| Barcode seal | `generateSummaryBarcode(rows, { orientation: printView.printOrientation })` | Persists orientation in `buildSummaryPrintPayload` snapshot |

When adding a new summary-print page:

1. Call `useDocumentPrintView(documentType, { canPrint })`.
2. Render `<PrintOrientationToggle value={printView.printOrientation} onChange={printView.setPrintOrientation} />` when `printView.showPrintView`.
3. Pass `orientation={printView.printOrientation}` to `DocumentPdfViewerPanel`.
4. Include `{ orientation: printView.printOrientation }` in `generateSummaryBarcode` options.
5. Custom print components must accept an `orientation` prop and resolve via `resolvePrintOrientation` (see `ProductRequestPrint.jsx`).

Quarantine index/details and the quarantine dashboard use a separate print stack and are out of scope for this toggle.

## Unblocking PDF preview with progress (August 2026)

Large summary reports (e.g. Current Stock with 500+ rows) previously rendered the full `@react-pdf/renderer` PDF on the main thread, freezing the UI. The shared print pipeline now offloads this work to a Web Worker and displays a polished progress overlay.

Shared pieces:

| Piece | Path | Role |
| --- | --- | --- |
| Worker | `src/workers/pdfRender.worker.js` | Loads the configured print component and calls `pdf(<Component />).toBlob()` off the main thread |
| Hook | `src/hooks/usePdfWorker.js` | Manages the worker, animates progress, creates the `blob:` URL, and cleans up on unmount |
| Overlay | `src/components/printing/PrintProgressOverlay.jsx` | Centered card with stage text, percentage, and animated progress bar |
| Panel | `src/components/printing/DocumentPdfViewerPanel.jsx` | Uses `usePdfWorker`, renders the overlay while working, and displays the resulting PDF in an `<iframe>` |

Behavior:

- `DocumentPdfViewerPanel` still receives `rows`, `printRecord`, `visibleColumnLabels`, `expandedRowIds`, `orientation`, and `filters`.
- It computes a `renderStructureKey` and hands the same props to `usePdfWorker().generate()`.
- The worker imports the print component via `loadDocumentPrintComponent(documentType)`, builds the React element, and returns the generated `Blob`.
- The main thread creates `URL.createObjectURL(blob)` and renders the PDF in an `<iframe>` so the browser handles navigation, printing, and zoom without re-running `react-pdf` in the UI thread.
- The progress bar advances through `Preparing data`, `Laying out pages`, and `Generating PDF` stages. Because `react-pdf` cannot stream page-by-page progress, the `Generating PDF` stage animates smoothly up to ~95% based on an estimated duration derived from `rows.length`, then jumps to 100% when the worker returns.

For summary print pages:

1. Pass `filters` (a human-readable key/value map) to `DocumentPdfViewerPanel`.
2. Pass `searchCriteria` in `generateSummaryBarcode` options so the sealed PDF also shows the filters.
3. The generic `GenericSummaryPdf` uses `printRecord?.snapshot?.searchParams` when a barcode has been generated, and falls back to the `filters` prop for the initial preview.
4. `documentPrintPayloads.js` accepts `summaryStatsPosition: 'beforeTable' | 'afterTable'` (default `'beforeTable'`). Set it on a document config to move summary stat cards below the data grid and above the signature row.

## Summary print details and grid columns (August 2026)

SCM list tables with expandable rows can now expose a **With details** checkbox in the `ScmDataTable` column-visibility popover. When the user checks it, the summary print (driven by `GenericSummaryPdf`) renders the nested detail rows for every parent row.

Shared pieces:

| Piece | Path | Role |
| --- | --- | --- |
| Column panel footer | `ScmDataTable` `columnPanelFooter` prop | Extra UI rendered at the bottom of the column-visibility popover |
| Snapshot flags | `buildSummaryPrintPayload` | Stores `withDetails` and `expandedRowIds` in `printRecord.snapshot` |
| Detail row definition | `documentPrintPayloads.js` `printDetailColumns` | Per-report detail columns; currently implemented for `current_stock_summary_report` |
| Detail rendering | `GenericSummaryPdf` | Reads `expandedRowIds`, looks up `config.printDetailColumns`, and renders a compact sub-table under each parent row |
| Column filtering | `GenericSummaryPdf` + `CurrentStockSinglePrint` | Uses `filterPdfColumns(..., { visibleColumnLabels })` so the PDF columns match the grid's visible columns |

When adding a new summary-print page with expandable detail rows:

1. Add `printDetailColumns` to the report config in `documentPrintPayloads.js`. Each column is `{ label, width, value, align? }`. `value` may be a function `(row, index) => ...`.
2. In the index page, manage a `withDetails` state and pass `columnPanelFooter` to `ScmDataTable`.
3. Compute a print-time expanded set (all parent ids when `withDetails` is on, otherwise the current on-screen expanded set).
4. Pass `expandedRowIds` and `withDetails` to `generateSummaryBarcode` and `DocumentPdfViewerPanel`.
5. For row-level / single-record prints, pass `visibleColumnLabels` (and `orientation`) to `DocumentSinglePreviewModal` and consume them in the print component to render a one-row table using `filterPdfColumns(..., { visibleColumnLabels })`.

- **Trimmed module preload.** `vite.config.js` `build.modulePreload.resolveDependencies` preloads only `react-vendor` + `index` chunks in `index.html`, not `pdf`, `charts-maps`, `calendar`, or `leaflet`.
- **Self-hosted externals.** Inter loads from `@fontsource-variable/inter` in `src/main.jsx`; Leaflet CSS loads from the npm package instead of Google Fonts / unpkg links in `index.html`.
- **Early service worker registration.** `vite-plugin-pwa` uses `injectRegister: 'script'` so `registerSW.js` runs from `index.html` before the app bundle.

When profiling a slow new tab, check DevTools Network for `(disk cache)` on JS assets and Performance for long **Scripting** blocks — that distinction separates cache hits from parse-bound delays.

## Searchable select option shape (August 2026)

`ScmSearchableSelect` is a thin wrapper around `react-select` v5. `react-select` calls `filterOption` with a `FilterOptionOption<Option>` that has `label`, `value`, and `data` (the raw option). Searches break when `getOptionLabel`/`filterOption` expect the raw option directly, or when the raw `label` is a JSX element and `getOptionLabel` does not return a plain string.

Conventions used across the app:

- Options may use a string `label` for simple selects or a JSX `label` for rich rendering.
- When the display label is JSX, set `searchLabel` to a plain, searchable string (e.g. `\`${sectorName} ${storeType}\``). `ScmSearchableSelect` uses `searchLabel` for `getOptionLabel` and the JSX `label` for `formatOptionLabel`.
- For option shapes that use `name` instead of `label` (e.g. some sector selects in forms), `getOptionLabel` falls back to `option.name`.
- `getOptionValue` always stringifies `option.value` so `react-select` compares and filters correctly.

When adding a new `ScmSearchableSelect` call:

1. Prefer `{ value, label: <JSX>, searchLabel: "plain searchable text" }` for rich rows.
2. For simple rows, `{ value, label: "plain text" }` is enough.
3. If you pass a custom `filterOption`, read from `option.data` (the raw option), not `option.searchLabel`.

## Grid column visibility by state (August 2026)

`ScmDataTable` stores column visibility in `localStorage` keyed by `tableKey`. Pages that need the grid columns to change with a runtime state (e.g. the Current Stock condition filter) can pass a state-specific `tableKey` (e.g. `stock-current-condition-used`) and `defaultHiddenColumnIds`. This gives each state its own saved column layout and also lets `useDocumentPrintView` read the same `tableKey`, so the PDF reflects the same columns that are visible in the grid.

When using a state-specific table key:

1. Derive the `tableKey` and `defaultHiddenColumnIds` from the state.
2. Pass both to `ScmDataTable`.
3. Pass the same `tableKey` to `useDocumentPrintView` so the PDF preview and generated barcode use the same saved visibility.

## Standard implementation pattern for each new SCM module

Use this structure unless a batch says otherwise:

```text
src/pages/{module}/
├── {Module}Index.jsx
├── {Module}Form.jsx
├── {Module}Details.jsx
├── {Module}Update.jsx
├── Print{Module}.jsx
└── components/

src/services/
└── {Module}Service.js
```

Typical integration touchpoints:

1. `src/App.jsx` for route registration
2. `src/constant/permissions.js` for permission keys
3. `src/constant/data.js` for sidebar navigation
4. `src/services/{Module}Service.js` for API access
5. `src/pages/{module}/` for UI screens

Some live modules intentionally use local naming variants such as `QcDepartmentHub` and `QcDepartmentManage`, or shared print-preview payloads instead of a standalone `Print{Module}.jsx`. When extending an existing mounted module, follow that module's local pattern instead of forcing the generic skeleton.

## Copilot execution guidance

When implementing from these docs:

1. Inspect the matching backend batch and this frontend batch before editing code.
2. Reuse current page, form, modal, print, and table patterns already used by vendors, tax rules, projects, departments, and other CRUD modules.
   - **Projects (`/projects`):** opening Edit must `dispatch(setEditItem(project))` then `toggleEditModal(true)` — never call the `updateProject` API thunk to open the modal. Edit/Create modals load Company/Sector/Manager via `GlobalDataContext.fetchData(..., { force: true })` and hydrate Select values from the project resource (including nested `company` / `sector` / `manager` fallbacks).
3. Preserve backend terminology even if older frontend pages still use legacy terms.
4. Add only the files required for the current batch.
5. Update the menu, permissions, services, and route registry together so the module is not partially wired.
6. Validate status values, approval actions, filters, and labels against backend docs before finishing.
7. Where backend batch docs contain older warehouse or dealer wording, follow the conflict resolution order above and keep the frontend aligned to sector and vendor terminology.

## Cross-check checklist

Before closing any SCM frontend task, verify:

- Vendor naming does not fall back to dealer naming in new SCM features.
- Sector language is used for stock-holding views and forms.
- Optional org dimensions are not accidentally made required.
- Permission keys exist for page access and actions.
- Frontend status badges and filters match backend document states.
- Approval UIs reflect workflow steps instead of simple yes or no flags.
- QC and GRN completion gates are respected before stock is shown as available.
- Section sync buttons only re-fetch the endpoints relevant to their own card or section and do not regress active filters, pagination, or draft form state.

## Section sync rollout

- Use `docs/SCM_FRONTEND_SECTION_SYNC_TRACKER.md` as the source of truth for the page-by-page sync rollout.
- Track create, update, details, execution, approval, report, and embedded print-capable SCM surfaces there.
- Prefer shared SCM card wrappers for consistent sync-button placement, but wire each page manually so section boundaries and endpoint groups stay correct.
- The current mounted SCM route set has completed the section-level sync rollout. Any new SCM surface should match that contract before it is considered done.
- Preserve the established split when extending pages: selector-only sync for lookup sections, query-only sync for list and report tables, record-only sync for detail cards, and draft-preserving sync for execution or source-derived forms.

## Definition of done for this doc set

- The frontend plan is aligned to the current backend documentation set.
- The plan reflects the actual frontend architecture rather than an idealized blank app.
- Each batch is explicit enough for GitHub Copilot to implement with minimal ambiguity.
- Only one batch-plan sequence exists, so future frontend work follows a single source of truth.

## Manual quotation module (PR-based)

- New procurement routes:
  - `/manual-quotations` -> `src/pages/quotation/ManualQuotationIndex.jsx`
  - `/manual-quotations-create` -> `src/pages/quotation/ManualQuotationForm.jsx`
  - `/manual-quotations-update/:id` -> `src/pages/quotation/ManualQuotationForm.jsx`
- Legacy `/phone-quotations*` routes redirect to the manual routes.
- Sidebar entry under Procurement links to the index route (`Manual Quotations`), and the index provides the create action.
- Manual quotations are PR-based (`prId` + `prItemId`) and use backend `captureSource=phone_pr`.
- **Index sort:** `GET /api/v2/quotations` returns each row with `createdAt` / `updatedAt`, ordered by `created_at` desc (tie-breaker `id` desc). The backend must pass unqualified column names to `orderByDesc` (e.g. `vendor_quotations.created_at`); pre-wrapping with the query grammar causes PostgreSQL double-quote errors on `/manual-quotations`. After `groupQuotationsByPr`, `ManualQuotationIndex` sorts parent PR groups by the newest timestamp in the group (`max(quotation.createdAt)`, fallback `purchaseRequisition.createdAt`).
- **Index layout (aligned with purchase requisitions):** The manual quotation index uses the same SCM shell as `PurchaseRequisitionIndex`: the **queue metrics strip (six stat cards)** and **`ScmFilterBar`** (search, status, quotation date range) live in **one** rounded card, separated by a divider — not two competing “filter” sections. Totals come from the API `summary` block on `GET /api/v2/quotations`. **Search / Reset / Search** apply filters on button press, not on every keystroke. **Approval assignee** for submit-for-approval is on a separate compact card below (not inside `ScmFilterBar`). The list is **grouped by purchase request** (`prId`): each parent row summarizes the PR (status, sector, dates, merged line-item preview, department/project, quotation count); expanding a row shows **product groups**, each with a **single** vendor-line table (one header for all vendors). Pagination applies to **quotation** rows from the server; parent rows are fewer when multiple quotations share a PR. The eye action opens the purchase requisition details tab when `purchaseRequisition.read` is granted.
- Approval flow: draft rows still use per-row **Submit** (for approval) when no selection is active. For `pending_approval` lines, users select vendor lines with checkboxes; **Approve & Submit** and **Clear selection** appear on the expanded panel header **Manual quotations by product** (PR-level, not per product group). Submit awards selected lines (with optional split **Award qty** when multiple vendors are selected for the same product) via `quotationService.approvePhonePrBatch` → `POST /api/v2/quotations/phone-pr/batch-approve`, and cancels every other `pending_approval` quotation on that PR with no selected lines.

## PO line packaging and QC sort (September 2026)

- `purchase_order_items` now has `packagingType` and `withPackaging` columns.
- `PurchaseOrderForm` line-item rows show a **Packaging Type** select (sack, bottle, drum, container, carton, bundle) and a **With Packaging** checkbox only when the selected UOM is `kg` (case-insensitive exact match).
- Changing the UOM away from `kg` clears `packagingType` and `withPackaging`; unchecking **With Packaging** clears `packagingType`.
- Packaging values are submitted with the PO payload, validated on the backend, and shown on `PurchaseOrderDetails` and `PurchaseOrderSinglePrint`.
- `QcInspectionIndex` top-level PO groups are now sorted by the newest `created_at` of any inspection in each group (descending), so newer records appear first.
- **PO from PR (generic store):** `PurchaseOrderForm` source **From PR** posts to `POST /api/v2/purchase-orders` (not `/from-pr`) so users can edit vendor, pricing, and lines before submit. `PurchaseOrderService.buildPayload` sends header `prId` and per-line `prItemId`; the backend persists them via `StorePurchaseOrderRequest` / `UpdatePurchaseOrderRequest` validation. `/from-pr` is only for minimal auto-built POs without pre-submit editing. Line **VAT %** is sent as `items.*.vatRate` on the generic store path.
- **PO from quotation (create route):** When `quotationId` is set, `PurchaseOrderService.create` posts to `POST /api/v2/purchase-orders/from-quotation` (not the generic store). Line VAT edits must survive validation on `CreatePoFromQuotationRequest` (`items.*.vatRate`); otherwise overrides are dropped and lines keep the quotation’s VAT. `buildPayload` merges `values.items` with row state by `quotationItemId` and maps `discountAmount` → `discount`. See `backend/docs/BACKEND_BATCH_07_PURCHASE_ORDER.md` (Line VAT on create).
- PO creation compatibility: the PO quotation picker must include both `selected` and `approved` quotation statuses so approved manual quotations can follow the same downstream workflow. **Create PO** on the manual quotations index navigates to `/purchase-order-create?quotationId=<id>`; the PO form loads the full quotation via `GET /api/v2/quotations/:id` (`quotationService.getOne`) and autofills header, vendor, commercial terms, and line items (including `prItemId` for manual/PR lines). Lines with `isAwarded === false` are omitted from the PO draft; line quantity prefers `awardedQty` when set, otherwise quoted `quantity`.
- **PO create from quotation (dropdown):** On `PurchaseOrderForm`, source **From Quotation** must call `handleQuotationChange` from the quotation dropdown `onChange` (not only `?quotationId=` deep link or a deferred effect). That handler fetches `quotationService.getOne` when the list row is missing or has no `items`, merges the record with `mergeById`, runs `applyQuotationToForm`, and uses `resolveQuotationContext` to set company/sector/project/vendor IDs plus merge those entities into `companySelectOptions`, `vendorOptions`, and `projectSelectOptions`. Only `isAwarded !== false` lines populate the grid; if none are awarded, show a warning and avoid a placeholder **Unknown product** row. `GET /api/v2/quotations/:id` should return nested `company`, `sector`, and `project` (via PR) on `VendorQuotationResource` for label hydration. Apply quotation data only via `handleQuotationChange` or the `?quotationId=` query loader — do not add a `form.quotationId` `useEffect` that mirrors dropdown `onChange` (race + duplicate `getOne`).
- **PO create from quotation (dropdown):** On **From Quotation**, changing the quotation select must call `handleQuotationChange` immediately (not only a passive `useEffect`). When the list row is missing or has no `items`, fetch `quotationService.getOne`, merge into `selectedQuotations` via `mergeById`, then `applyQuotationToForm`. Use `resolveQuotationContext` for company/sector/project/vendor fallbacks (`quotation.company`, `quotation.rfq.company`, `purchaseRequisition.sector` / `project`, ID stubs). Merge resolved entities into `companySelectOptions`, `vendorOptions`, and `projectSelectOptions`; set each line’s `productLabel` for the product grid. If every quotation line is non-awarded, show a warning and avoid seeding a fake **Unknown product** row.
- **PO create from PR (dropdown):** On **From PR**, apply requisition data only via `handlePRChange` on the PR dropdown `onChange` — do not add a `form.prId` `useEffect` that mirrors `onChange` (duplicate `prService.getOne` and race). Use `prApplyRequestIdRef` so only the latest in-flight PR load applies when users switch PRs quickly; bump both `quotationApplyRequestIdRef` and `prApplyRequestIdRef` on source-type change to cancel stale applies.
- **PO edit autofill:** `GET /api/v2/purchase-orders/:id` (`PurchaseOrderResource`) returns commercial/header fields (`purchaseType`, `exchangeRate`, freight/other/delivery charges, discounts, `partialDeliveryAllowed`, `isMultiDelivery`, `deliveryMethod`, `slipProvided`, nested `sector`/`project`). `PurchaseOrderForm` maps the response with `buildFormStateFromPo` / `mapPoItemToFormLine` (string inputs, booleans, per-schedule `sectorId`, `sourceType` derived from `quotationId` or `prId`). `PurchaseOrderService.buildPayload` sends the same fields on update so saves do not strip loaded values. On **edit**, do not re-run `applyQuotationToForm` from the compact `data.quotation` stub or the quotation dropdown effect — that overwrites PO lines with zero rows. Instead load the full quotation via `quotationService.getOne` for sidebar/labels only, set `lastAppliedQuotationIdRef` from `data.quotationId`, and keep `mapPoItemToFormLine` items as the line source of truth. **PO edit dropdown labels (June 2026):** merge linked PR/quotation/vendor/company/project into select options (`mergeById`, `mergeSelectOption`); include the current PO’s linked PR in `prOptions` even when PR status is no longer `approved`; skip create-only PR/vendor auto-apply effects on edit; merge line product/UOM into grid option lists.
- **Stock transfer edit dropdowns (June 2026):** `StockTransferForm` on update must keep the linked product request in `productRequestOptions` — use `loadReferenceData({ forEdit: true })` (no `excludeTransferred`), merge via `productRequestService.getOne`, and `mergeById` on refresh. Set `lastAppliedRequestIdRef` and skip the create-only product-request line auto-apply effect on edit so saved transfer lines stay intact. Merge saved `labourGroupId` / `accountHeadId` labels and line `productId` values into select options when absent from static/selector lists.
- **Stock transfer Account Head (July 2026):** Do not hardcode Account Head IDs. Load options with `AccountLedgerNameService.getSelector({ companyId })` filtered by the **source sector** company. Field is optional (`null` allowed). When set, `accountHeadId` must exist in `account_ledger_name` (backend validates `nullable|integer|exists:account_ledger_name,id`). Fake placeholder ids `1`/`2`/`3` caused FK `stock_transfers_accountheadid_foreign` failures on create.
- **Partial line awards / multi-vendor qty:** RFQ flows use **Select** / **Select best** with `quotationService.select` and `awardedItemIds`. On **Manual Quotations**, the **Select** checkbox column replaces the old Award Yes/No column. Selection is PR-scoped (`selectedLinesByPr`); when any line is checked, row **Actions** hide and **Approve & Submit** / **Clear selection** appear on the **Manual quotations by product** header. Selecting two or more vendors for the same product enables editable **Award qty** inputs (must be greater than 0, at most quoted qty, and sum at most PR requested qty when known). Batch approve persists `isAwarded` + `awardedQty` and rejects unselected pending quotations on that PR. Single-quotation endpoints (`phone-pr/approve`, `phone-pr/award-lines`) remain for compatibility; the index uses batch-approve. The purchase requisition index shows a **Procurement** progress bar using `procurementProgressPercentage` (fallback `orderedPercentage`), which sums `awardedQty ?? quantity` for awarded lines.
- Create flow supports dynamic vendor blocks in one session (existing vendor select and inline vendor create mode) and can submit multiple manual quotations from one page interaction. In `ManualQuotationForm`, duplicate source PR items with the same `productId` are merged into one selectable product row (selection fan-outs to all underlying PR line keys), and line pricing still merges duplicate products per `productId`; vendors already chosen in another block are hidden from subsequent block dropdowns.
- Approved PR selector labels in `ManualQuotationForm` follow `prNo-categoryName-requestNo` (for example `PR-26056-General-PRE-2605-6`) so request context is visible before loading lines.
- PR source selection is multi-select; users can choose line items across selected PRs as long as company/sector scope remains consistent.
- Known behavior: approval queue remains index-based (no dedicated manual-quotation approval route/page in the current release).

## App version footer + Cache Clear (July 2026)

### Version identifier

Full developer guide (porting to another project): [APP_VERSION_BUILD_GUIDE.md](./APP_VERSION_BUILD_GUIDE.md) / [APP_VERSION_BUILD_GUIDE.pdf](./APP_VERSION_BUILD_GUIDE.pdf).

- Source of truth: root `version.json` (`major` / `medium` / `minor` / `build` / `builtAt`).
- `npm run build` runs `prebuild` → `scripts/bump-version.mjs`, which:
  - Always increments the monotonic `build` counter (unique across consecutive local rebuilds).
  - Always refreshes `builtAt`.
  - Auto-bumps semver by git change size/paths (major ≥40 files or large feature/migration batches; medium ≥12 files or new pages/controllers; otherwise minor). Without `.git` (Docker image build) it bumps **minor**.
- `vite.config.js` injects `VITE_APP_VERSION`, `VITE_APP_BUILD`, `VITE_APP_BUILT_AT`, and `VITE_APP_GIT_SHA` (from `VITE_APP_GIT_SHA` / `VERCEL_GIT_COMMIT_SHA` / `git rev-parse HEAD`).
- Site footer (`src/components/partials/footer/index.jsx`) shows centered `v{version} (build {N} · {stamp})` and a second line `FE {short} · BE {short}`. FE is the SPA git SHA; BE comes from public `GET /api/v2/build-info` (updater stamp on the server, image SHA on scm-staging). Hover the shorts for the full 40-character SHA. Match FE to `frontend` and BE to `backend` on `main`.
- Fresh CI/Docker checkouts that reset `version.json` still get a unique stamp via `builtAt` on each rebuild.

### Cache Clear (profile menu)

- Entry: profile dropdown **Cache Clear** (`Profile.jsx` → `helpers/cacheHelpers.js`); also mobile menu.
- Progress toast walks five steps: Laravel `GET /api/v2/clear` (`optimize:clear`), app response cache, Browser Cache API, service-worker unregister, project `localStorage`/`sessionStorage` keys (`scm.responseCache*`, etc.) while preserving auth keys (`token`, `user`, `loginTime`, `lastActivityTime`), then reloads the page.

## Reports: Procurement / Product / QC & Receiving (July 2026)

| Menu | FE | API |
|------|----|-----|
| Procurement | `ProcurementReportService` + `procurement-reports/from/ProcurementReportForm.jsx` | `/api/v2/procurement-reports/{pr-po-cycle\|quotation-comparison\|outstanding-po\|pr-aging}` (SQL views) |
| Product | `ProductReportService` + `product/ProductCountReport.jsx` | `/api/v2/reports/product-count` (`products_view`) |
| QC & Receiving | `QcReceivingReportService` + `qc-receving-reports/from/QCReportForm.jsx` | `/api/v2/qc-receiving-reports/{quality-assurance\|failure-analysis\|quality-performance\|receipt-accuracy}` |

QC tabs must **not** call `GlobalDataContext.fetchData('qc_entries'|…)` — that path only loads selector lists and throws `Unknown data type`. Report Search uses the dedicated service with filter params from the form. Empty result grids show "No data…" (no hard-coded placeholder rows).

## BOM print with component details (August 2026)

`src/pages/bom/BomIndex.jsx`, `BomPrint.jsx`, and `BomSinglePrint.jsx` now mirror the Current Stock print pattern:

- `GET /api/v2/boms` accepts `?withItems=1` to include each BOM's `items.product` in the response. The BOM index grid still uses the lightweight list; only the print fetch passes `withItems=1` through `useScmSummaryPrint`'s `buildListParams`.
- `BomIndex` tracks `expandedBomIds` and a persisted `printWithDetails` checkbox in `ScmDataTable`'s column panel. When "With details" is on, every row is treated as expanded for the summary PDF; individual expanded rows also expand for print.
- `BomPrint` renders a component breakdown sub-table under each expanded BOM row, using the same columns as `BomSinglePrint` (SL, Material Component, Base Qty, Scrap %, Qty w/ Scrap, Unit Cost, Total Cost).
- `BomSinglePrint` supports a `viewMode` of `summary`, `components`, or `both` (default `both`). The summary view hides the component table; the components view hides the summary grid and cost panel.
- Both print documents format costs as plain numbers. Currency symbols (`৳` in `BomPrint`, `Tk` in `BomSinglePrint`) were removed because the PDF Helvetica font cannot render them.
- Single-record preview opens only after the full BOM record (with `items`) is loaded via `BomService.getOne` or reused from the already-expanded row cache.

## Purchase Order requisition reference visibility (August 2026)

`PurchaseOrderService.normalizeRecord` now flattens `purchaseRequisition.prNo` into `prNo` and `requisitionNo`. The `PurchaseOrderIndex` grid shows `PR: {prNo}` under the PO code in the "Purchase Order" column; `PurchaseOrderDetails` adds a "Requisition Ref" detail item; and both `PurchaseOrderPrint` and `PurchaseOrderSinglePrint` PDF documents include the requisition reference.

## Date-only field handling (September 2026)

Date-only fields must be displayed, edited, and compared as calendar dates without timezone shifting.

- Use the helpers in `src/utils/dateOnly.js`: `toDateOnly`, `toDateInputValue`, `todayDate`, `todayAddDays`, `addDaysToDateOnly`, `addMonthsToDateOnly`, `daysBetweenDateOnly`, `compareDateOnly`, `isBeforeDateOnly`, `isAfterDateOnly`.
- Use `toDateOnly` to format a backend `YYYY-MM-DD` value for display. Do not use `new Date(dateString).toLocaleDateString()` for date-only values.
- Use `toDateInputValue` for native date input or Flatpickr binding. This keeps the value as `YYYY-MM-DD` and avoids UTC midnight shifting.
- Use `todayDate()` instead of `new Date().toLocaleDateString("en-CA")` or `new Date().toISOString().split("T")[0]`.
- Use `compareDateOnly` / `daysBetweenDateOnly` for date-only sorting, filtering, and overdue calculations. Leave real timestamp fields (`createdAt`, `recordedAt`, `verifiedAt`, `updatedAt`) on timestamp/datetime comparison and formatting paths.
- The Day.js `dateOnlyPlugin` in `src/utils/dateOnlyPlugin.js` is registered in `src/main.jsx`. It lets Day.js parse bare `YYYY-MM-DD` strings without falling back to UTC.
- The shared `ScmDateRangeFields` and `ScmDateRangePicker` components already handle date-only ranges; prefer them for report and index date filters.
- Unit tests for the helpers live in `tests/unit/dateOnly.test.mjs`.

## Print system (SCM)

### Architecture
- Print preview uses `DocumentPdfViewerPanel.jsx` (blob URL in iframe) and `DocumentSinglePreviewModal.jsx` (single record). PDF generation runs in a Web Worker (`src/workers/pdfRender.worker.js`) via `usePdfWorker` so the UI stays responsive and a progress bar (`PrintProgressOverlay`) reports real progress.
- Do NOT force the direct main-thread path (`directRepairPdf`/`useDirectPdf`) — it blocks the UI and freezes progress at 0. Keep the worker path primary.
- Templates are registered in `src/components/printing/documentPrintPayloads.js` (`documentPrintRegistry`) and loaded lazily via `documentPrintComponentLoaders.js`.

### Bangla font
- All print templates use `fontFamily: "NotoSansBengali"` (registered in the worker from `src/assets/fonts/NotoSansBengali-{Regular,Bold}.ttf`). Do not revert to "Helvetica" — it cannot render Bengali glyphs (tofu). When adding new print templates, keep this font family.

### Column visibility
- Grid column toggles (ScmDataTable + `scmColumnVisibility.js`) persist under `localStorage["scm-grid-columns:<tableKey>"]` and dispatch `scm-column-visibility-change`.
- `useDocumentPrintView` / `useScmSummaryPrint` accept a `tableKey` option. Pass the SAME key the grid uses (especially when the grid uses an explicit tableKey). Otherwise print subscribes to the wrong key and ignores toggles.
- Print columns declare `visibilityLabels` that must match the screen column `name` values so `filterPdfColumns` can map toggles. Keep them in sync when renaming columns.
- Pass `visibleColumnLabels={printView.visibleColumnLabels}` to `DocumentPdfViewerPanel` and `DocumentSinglePreviewModal`.

### Labor bill & to-sector
- Stock transfer/receive print docs (summary + single) show `labourBill`. Single-record prints must include Labour Bill (and Load By / Labour Group where applicable).
- Print docs must include to/destination sector where the record exposes it (product request, stock transfer, stock receive, production output).

### Worker component selection (single vs summary)
- `pdfRender.worker.js` `handlePrepare` selects the print component from the request `mode` (`mode === "single"`), NOT from config keys. The old heuristic (`singlePrintComponentKey && !printComponentKey`) was always false for modules defining both keys, causing single-row prints to render the all-rows (summary) template and lose their card/summary section.
- `usePdfWorker.generate` already posts `mode` in the prepare message; do not remove it. `loadDocumentPrintComponent(documentType, { single })` falls back to `printComponentKey` when no single key exists.
- `DocumentSinglePreviewModalInner` keeps `useDirectPdf = false` (worker path). The direct path is only a fallback.

### Large-dataset / crash guards
- Shared print limits live in `src/components/printing/printLimits.js` (`SCM_PRINT_MAX_ROWS = 5000`, `SCM_PRINT_ROWS_CHUNK = 500`, `SCM_PRINT_RETRY_ROW_LADDER`, `clampPrintText`); the worker, `usePdfWorker` and `useScmSummaryPrint` import them, so do not reintroduce local literals.
- Worker accumulation (`rowsBuffer.concat`) stops at `SCM_PRINT_MAX_ROWS` and validates each chunk is a real array. `sanitizeRows` applies the same cap plus per-row array truncation (`slice(0,100)`) and `clampPrintText` on string fields to BOTH the streamed rows and `props.snapshotRows`; `useScmSummaryPrint` defaults `maxRows` to the same cap so the truncation toast fires.
- `fetchAllPaginatedRows` no longer ships a full `accumulatedRows` copy on every progress tick; `useDocumentPrintView.loadPrintRows` sets `printRows` once after fetch completes (progress overlay still tracks fetch progress). Do not re-add per-tick full-state updates — they re-render the preview mid-fetch and can crash.
- PDF components must coerce `rows`/`data` to arrays (`Array.isArray(x) ? x : []`) before `.reduce`/`.map`/`.slice`. Never call `.slice(0, n)` on a possibly-undefined value.
- If `pdf().toBlob()` throws `RangeError: Invalid array length`, the worker retries through `SCM_PRINT_RETRY_ROW_LADDER` (2000 to 100) and patches `printRecord.snapshot.rows` so templates that prefer snapshot rows retry with the reduced set; it throws the original error only when every candidate fails. The stack is logged via `console.error` in `usePdfWorker`.
- Row break control matters: a tall row must always be splittable (`wrap`, never `wrap={false}`), and unbounded fields (reason, project/product names) must use `maxLines` + `clampPrintText`. Summary templates with large datasets use height-aware page packing (`packRowsIntoPages` + `estimateRowHeight`, see `MaterialReturnPrint.jsx` and `ProductRequestPrint.jsx`): one `<Page>` per chunk, header on the first page, continuation header + `Page X of Y` after, totals/signature only on the last page. Do not render every row inside a single `<Page>`.
- Do not delete `PdfPageViewer.jsx` consumers without checking; it was removed as dead code (unused import in `DocumentSinglePreviewModalInner`). Re-add only if a paginated preview is needed.