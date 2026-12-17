# SCM Backend Development Guide

## Purpose

This document is the consolidated backend build guide for the SCM system in `backend`. It is written for backend developers and GitHub Copilot so implementation can continue with one practical reference that stays aligned with the existing docs folder.

This guide does not replace the existing batch documents. It consolidates them, resolves the most important cross-document assumptions, and makes the remaining implementation path explicit.

## Scenario coverage audit

The following audit cross-checks the six requested completion scenarios against the current backend docs and the revised full-system diagram.

| Scenario | Diagram coverage | Existing backend docs coverage | Consolidated guide status | Alignment result |
|---|---|---|---|---|
| Vendor invoice payment priority | Covered by `PriorityDecision`, `PaymentPriority`, `AutoPayOrder`, and `PaymentRun` | Partial: due date and payment states exist, but multi-invoice vendor priority is not decomposed in batch docs | Fully documented as a completion extension with tables, service direction, and API suggestions | Aligned after companion guide |
| QC standards and below-standard warning | Covered by `QcPlan`, `QcInspect`, `QcWarning`, `QcOverride`, and `QcDecision` | Partial: QC plan, tolerance, and result capture exist, but warning and override workflow is not explicitly defined | Fully documented as a completion extension using QC structures already planned | Aligned after companion guide |
| Low-stock ignore and re-enable | Covered by `AlertDecision`, `AlertSnooze`, and `Replenishment` | Partial: low-stock alerts exist, but temporary snooze and re-enable workflow is not defined | Fully documented as a completion extension extending `stock_alerts` | Aligned after companion guide |
| Lead-time-based low-stock procedure | Covered by `LeadTimeCoverage` and replenishment flow | Partial: lead time fields and lead-time history exist, but projected stock-cover logic is not decomposed | Fully documented as a completion extension extending stock and vendor history | Aligned after companion guide |
| Product-wise vendor scoring | Covered by `VendorScore` feeding sourcing and reporting | Partial: vendor rating, quotation score, AVL, and performance reports exist, but product-level scorecard structure is not decomposed | Fully documented as a completion extension extending current vendor evaluation | Aligned after companion guide |
| Automated payment date calculation from GRN date and product type | Covered by `PaymentDateRule` before priority and settlement | Partial: due date exists, but rule engine inputs and scheduling logic are not decomposed | Fully documented as a completion extension around payable scheduling | Aligned after companion guide |

### Audit conclusion

The revised diagram and this guide cover all six scenarios clearly and consistently.

The original docs folder already had partial foundations for every scenario, but not all six were fully decomposed into backend structures. That is why this guide treats them as required completion extensions rather than pretending they were already fully implemented in the original plan.

## Source alignment

This guide is based on the following backend docs and should be read together with them:

1. `SCM_IMPLEMENTATION_PLAN.md` for the complete phase map, schema intent, API map, and frontend cross-reference.
2. `BACKEND_BATCH_01_FOUNDATION_WAREHOUSE.md` through `BACKEND_BATCH_24_VENDOR_SOURCING_PORTAL.md` for batch-level implementation detail. The batch 01 filename is historical; its content is now sector-storage-first. `BACKEND_BATCH_16_TO_21_STRUCTURE_MODIFICATIONS.md` remains the cross-batch reconciliation brief for the naming and foreign-key cleanup that carried later SCM work onto the live schema.
3. `ACCESS_CONTROL.md` for JWT, RBAC, row-level access, workflow approval, and Stage A sector clamp (`SectorFilter` on stock/inventory APIs).
4. Runtime infrastructure supplements such as `PERFORMANCE_PAGINATION.md`, `SCM_PERFORMANCE_EXECUTION_PLAN.md`, `SCM_PERFORMANCE_TRACKER.md`, `SCM_API_PAYLOAD_OPTIMIZATION_TRACKER.md`, and `SCM_PRINT_VERIFICATION_EXTENSION_GUIDE.md` whenever the task touches server pagination, queued refresh flows, shared reporting workspace feeds, API payload shaping, or document verification and print behavior.

Use the Mermaid diagrams with two different review depths:

1. `mermaid_diagrams/procurement_asset_lifecycle_flow/procurement_asset_lifecycle_flow.mmd` for the backend-first lifecycle and approval flow.
2. `mermaid_diagrams/supplychain_full_system_flow/supplychain_full_system_flow.mmd` for the page-centric cross-project map that links frontend menu pages, their interaction subpages, the serving frontend and backend services, and the model responsibilities used on each page.

When this guide and the older docs differ, preserve the following order of truth unless an intentional change is documented:

1. Security and approval behavior from `ACCESS_CONTROL.md`
2. Physical table and workflow names already established in the batch docs and `SCM_IMPLEMENTATION_PLAN.md`
3. The alignment decisions in this guide for unresolved naming or extension gaps

## What the system is

The target system is a full procurement-to-stock, stock-to-usage, and usage-to-disposal SCM backend built on Laravel 12. It extends the existing backend modules instead of replacing them.

Existing backend areas already present in the main implementation plan and expected to remain in use:

- User, role, permission, and audit foundations
- Company, sector, department, designation, employee
- Product master and category hierarchy
- Category-scoped brands where each brand belongs to one product category and product writes must keep `products.categoryId` aligned with `brands.categoryId`
- Vendor master records for procurement, plus separate dealer records for sales and distribution compatibility
- Banking, accounting, journal, and ledger structures
- Payment receive and payment payable structures

The SCM work adds the operational layers that are currently missing or partial.

## Current code structure

- All live SCM HTTP routes are registered in `routes/api.php` under the `/api/v2` prefix.
- API controllers live under `app/Http/Controllers/Api`. The codebase does not use a separate `App\Http\Controllers\Api\V2` namespace even though the route prefix is `v2`.
- The public vendor quotation portal endpoints live under the same `/api/v2` route tree at `GET` and `POST /vendor-quotation-portal/{token}`, but they sit outside JWT auth because invited vendors access them through signed invitation tokens.
- `GET /api/v2/public/vendors` is a public, unauthenticated, CORS-open vendor directory that returns active vendors with a restricted set of public fields (id, company_id, vendor_code, legal_name, display_name, phone, email, vendor_category, vendor_type, status).
- `GET /api/v2/public/vendor-transactions` is a public, unauthenticated, CORS-open endpoint that returns the grouped purchase orders, GRNs, and supplier invoices for a selected active vendor with public-safe resources, line-item details, optional vendor type/category and date-range filters, independent pagination, and per-section summaries. The vendor is identified by `vendor_code` (case-insensitive); `vendorId` remains a legacy alias. `companyId` is optional and, when omitted, returns transactions across all companies.
- Validation and response-shaping support lives under `app/Http/Requests` and `app/Http/Resources`.
- Cross-module business logic, document transitions, and reporting composition live under `app/Services`.
- Queued refresh and background work live under `app/Jobs`, with scheduler wiring in `app/Console/Kernel.php`.
- Persistent SCM domain models live under `app/Models`.
- The canonical SCM dashboard API is `GET /api/v2/dashboard-hub/*` (`DashboardHubController`, `app/Services/DashboardHub/*`). Shared workspace data still flows through `ScmReportingWorkspaceService` for overview and reports hub tabs.

## Structural revision status

The live backend and the updated implementation direction now require these canonical decisions:

1. `vendors` is the SCM supplier master. `dealers` should be treated as a separate legacy sales or distribution entity, not as the target purchasing master.
2. `sectors` are the physical stock-holding locations. Central store, quarantine, scrap, transit, and production should be modeled as sector roles or sector inventory states.
3. `sbus` and `cost_centers` are out of scope for the current backend. The March 19, 2026 cleanup removed their APIs, models, validation rules, and SCM foreign-key usage.
4. Where older batch docs still show dealer-based foreign keys or warehouse-based fields, use this guide and `BACKEND_BATCH_16_TO_21_STRUCTURE_MODIFICATIONS.md` as the current source of truth.
5. There is no separate SCM branch master in the current backend contract. Historical branch wording or transfer labels should not be implemented as a new location table unless the schema direction changes.

## Runtime status snapshot (April 21, 2026)

Validated active runtime areas:

- Foundation, workflow, approval, row-level access, product request, purchase requisition, RFQ, quotation, purchase order, GRN, QC, putaway, stock, transfer, issue, return, wastage, disposal, warranty, BOM, production, cycle count, and the mounted downstream exception-flow routes are present in `/api/v2`.
- Payment date automation is active in runtime through `payment_date_rules`, `payable_schedules`, `PaymentDateService`, and vendor-based payment-date routing.
- The SCM dashboard hub is the live backend contract through `DashboardHubController`, `app/Services/DashboardHub/*`, and `GET /api/v2/dashboard-hub/*`. `ScmReportingWorkspaceService` remains the shared read model for overview and reports tabs.
- Stock dashboard, current-stock snapshot, stock alert generation, replenishment, vendor KPI, and vendor scorecard refresh features are active runtime read and refresh surfaces against the live schema.
- QC departments, quarantine entries, repair orders, scrap sales, and their print-capable routes are present alongside the earlier procurement, receiving, stock, and warranty flows.

Completion modules now active in runtime:

- Batch 17 payment priority queue is active with `invoice_payment_priorities`, `PaymentPriorityService`, and `/api/v2/payables/*` queue endpoints. Queue rows nest invoice attribution (`creator` / `updater` / `submitter` / `approver`).
- Production and cycle-count list APIs expose attribution users (`creator` / `updater` / `submitter` / `approver`; production outputs also expose `producedBy` / `verifiedBy`) via migration `2026_07_15_140000_add_attribution_users_to_production_and_audit_tables`.
- Batch 18 QC warning and override logging is active with `qc_standards`, `qc_standard_details`, `qc_warning_logs`, and QC completion enforcement.
- Batch 19 stock-alert snooze and re-enable is active with `stock_alert_snoozes`, snooze metadata on `stock_alerts`, timed restore, and dedicated alert endpoints.
- Stock alert configuration (min/max per product+sector) is served from `sector_stock_policies` through `/api/v2/stock-alert-configurations/*`. `StockAlertService` low/overstock generation uses active sector policy thresholds when present. Details: `docs/stock-management.md`.
- Batch 20 lead-time replenishment is active with `reorder_policies`, `replenishment_recommendations`, `ReplenishmentService`, and conversion to `product_requests`.
- Batch 21 vendor product scoring is active with scorecards, factor scoring, review cycles, and `/api/v2/vendor-scorecards/*` endpoints.
- Batch 22 QC departments is active with `QcDepartmentController`, category and user-assignment workflows, and `/api/v2/qc-departments/*` endpoints.
- Batch 23 quarantine, repair, and scrap recovery is active with `QuarantineService`, `RepairOrderService`, `ScrapSaleService`, and `/api/v2/quarantine/*`, `/api/v2/repair-orders/*`, `/api/v2/scrap-sales/*`, and `/api/v2/scrap-buyers/*` endpoints.
- Batch 24 vendor sourcing portal is active with normalized vendor classifications, RFQ scope fields, invitation-token metadata on `rfq_vendors`, `RfqVendorInvitationMail`, and public `/api/v2/vendor-quotation-portal/{token}` read and submit endpoints.
- Public `GET /api/v2/build-info` (no JWT) returns the running PHP git SHA so the SPA footer can match GitHub `main`. Resolution order: `base_path('.scm-auto-update-sha')` (production updater), `base_path('.scm-image-sha')` (Docker bake), then `git rev-parse HEAD` when `.git` exists.

## Receiving workflow migration (May 2026)

- Runtime receiving contract is now `PO(sent) -> QC (anchored on PO lines) -> GRN generated from passed/waived QC -> GRN finalize (adjust-from-qc posts stock) -> invoice enablement`.
- `POST /api/v2/grn/{grn}/adjust-from-qc` is the canonical stock-posting trigger and performs idempotency-safe posting through stock-ledger source keys.
- Supplier invoice creation from GRN remains restricted to GRNs that are **completed + adjusted + stock-posted** (service gate: `status=completed` plus `adjustedAt` and `stockPostedAt`), with one-click prefilled payloads sourced from accepted QC quantities.
- Putaway runtime routes are retired from `routes/api.php`; historical putaway tables are retained for read-only continuity and audit reference.
- `POST /api/v2/grn/{grn}/verify` remains available for historical continuity only; active runtime UI must not surface verify-first receiving paths.
- `POST /api/v2/grn/from-qc/{po}` must source only QC inspections where `status=completed` and `result in (passed, waived)`.

## Quick-action parity snapshot (April 18, 2026)

The mounted SCM index pages that use the shared workflow modal now have dedicated backend transitions for every live exception-flow action that remained incomplete after the earlier audit:

- `POST /api/v2/warranties/{warranty}/transfer` validates a new owner name, keeps optional contact and remarks, marks active warranties as `transferred`, and appends a transfer summary into warranty remarks.
- `POST /api/v2/warranty-claims/{warrantyClaim}/cancel` requires cancellation remarks and blocks cancellation once the claim is already completed.
- `POST /api/v2/quarantine/{quarantineEntry}/close` closes only `decided` entries whose quarantine items no longer have pending decisions.
- `POST /api/v2/disposals/{disposal}/start` moves approved disposal records into `in_progress` before completion.

These routes are the canonical backend contract for the quick status-change modals on the live warranty, warranty-claim, quarantine, and disposal index pages.

## Runtime queue expectations

- SCM now uses the database queue as the default runtime connection. The heavy refresh flows for stock-alert generation, stock-alert notifications, replenishment runs, and vendor scorecard recalculation are dispatched as queued jobs instead of running inline on the request thread.
- `/api/v2/stock-alerts/generate`, `/api/v2/replenishment/run`, and `/api/v2/vendor-scorecards/recalculate` return `202 Accepted` with the current persisted payload plus a queued status message. Frontend callers should treat these as asynchronous refresh requests, not immediate recomputation.
- `VendorScoreController::byProduct()` now queues a background scorecard rebuild on a company-scoped cache miss instead of calculating fresh scorecards inline during a read.
- Local developers should rely on the workspace `supplychain.ps1` helper to start the backend HTTP server together with the queue worker. If that helper is not used, start `php artisan queue:work database --queue=default --sleep=3 --tries=1 --timeout=900` manually in the PHP 8.3 container.
- Scheduled stock-alert refreshes still depend on a running Laravel scheduler. Use `php artisan schedule:work` in the same container when local validation needs the scheduled jobs to fire.
- Stock valuation recalculation remains a manual flow until a valid scheduler scope for company and date range is explicitly defined.

## Current frontend wiring readiness notes

The April 2026 frontend cross-check shows that the backend now exposes the main contract families used by the mounted frontend route tree. The remaining frontend risk is targeted verification and smoke coverage depth, not missing route families for the core SCM workspaces.

Verified ready enough to wire, or already wired, now:

- Foundation masters already have live `/api/v2` endpoints for companies, sectors, projects, vendors, products, departments, workflows, approvals, and user data access.
- Lightweight selector endpoints are available for frontend dropdown and warmup payloads: `GET /api/v2/products/selector`, `GET /api/v2/vendors/selector`, `GET /api/v2/companies/selector`, `GET /api/v2/sectors/selector`, `GET /api/v2/boms/selector`, `GET /api/v2/get-cate-list`, and `GET /api/v2/acc-ledger-name-selector`. These are read-only, reduced-field contracts and should be preferred for option lists over full resource collection payloads. Product selectors intentionally include lightweight `companyId`, brand, and product type fields for frontend filtering; sector selectors intentionally include `salesPointName` for legacy option labels; BOM selectors intentionally omit BOM item arrays so work-order pages can fetch the chosen BOM detail lazily, and they return joined product fields (`productName`, `productCode`) plus `bomCategory` / `outputUom` for work-order labels and Unit/Production-type prefills; account-ledger selectors intentionally return only option-safe ledger fields plus party metadata needed by bank-ledger filters.
- Vendor scorecard reads now have separate payload sizes: `GET /api/v2/vendor-scorecards` remains the detailed factor-score workspace contract, while `GET /api/v2/vendor-scorecards/scope` and `GET /api/v2/vendor-scorecards/summary` are compact read-only contracts for reporting filters and report scorecard rows. Reporting pages should use the compact routes instead of deriving dropdown scope from full factor-score records.
- Product request, purchase requisition, RFQ, quotation, purchase order, GRN, supplier invoice, QC inspection, putaway, stock, stock ledger, stock valuation, stock alert, stock reservation, stock transfer, material return, and payable queue route families are present with the mounted action surfaces used by the frontend.
- SCM dashboard pages use `GET /api/v2/dashboard-hub/{tab}/summary-cards`, `charts/{chartKey}`, `tables/{tableKey}`, and `alerts` with required `start_date` and `end_date` filters. Inventory sector summaries still read materialized views via `InventoryDashboardService`. Current-stock pages continue to use `GET /api/v2/stock/current-snapshot`.
- Later lifecycle route families for QC departments, quarantine, repair orders, scrap sales, vendor returns, warranties, warranty claims, BOM, work orders, production outputs, cycle counts, and compliance reports are present in the backend route tree.

Recently aligned for procurement and reporting wiring:

- Purchase-side validators and model relationships now resolve `vendorId` and `preferredVendorId` against `vendors` rather than `dealers`.
- Vendor-facing endpoints such as approved vendors, vendor performance, and rating refresh now live under `VendorController` routes.
- **`GET /api/v2/vendors` index filters** (all optional, combinable): `vendor_id`, `vendor_code`, `vendor_name` (display/legal LIKE), `phone`, `email`, `vendor_category`, `vendor_type`, `status`, `approval_status`, `risk_level`, `company_id`, `product_category` (numeric category id or category name), `contract_no`, `bank_account_no`, `start_date`, `end_date` (both dates apply to the same contract row when provided together), and global `search`.
- RFQ vendor linkage, QC vendor scope, vendor return, warranty, payment-date scheduling, replenishment, and vendor scorecard refresh now use the vendor master as the supplier source.
- RFQ invitation emails and the unauthenticated vendor quotation portal now expose a stable frontend handoff for sourcing workflows without requiring invited vendors to sign in to the JWT-protected application.

Required rule for future work:

- Frontend SCM wiring should use canonical vendor terminology in UI and service naming.
- Any newly added purchase-side backend code that points `vendorId` to `dealers` is a regression.

Use `SCM_CODE_ALIGNMENT_PLAN_VENDOR_SECTOR.md` when preparing the later implementation-phase migration and naming cleanup.

## Canonical architecture decisions

### 1. API style

- Use `/api/v2/*` as the canonical SCM API namespace.
- Keep resource-oriented endpoints consistent with the API plan in `SCM_IMPLEMENTATION_PLAN.md`.
- Prefer controller actions that delegate state transitions to service classes.

### 1.1 Mounted grid listing contract

- Endpoints that back mounted SCM list pages should use the shared pagination helpers in `app/Http/Controllers/Controller.php` instead of open-coded page-size parsing.
- The current default for routed SCM list grids is `100` rows per page unless the endpoint is an intentional exception documented in `docs/PERFORMANCE_PAGINATION.md`.
- Full resource indexes should not raise their max page size just to support dropdowns. Product and vendor full collection indexes are capped at `100` rows per page; BOM, account-ledger, category, and other full collection indexes should also remain grid/detail contracts. Use the reduced-field selector endpoints for larger option lists and warmup payloads.
- Fast-loading index work must stay additive. The April 25 fast-loading migration `2026_04_25_120000_add_fast_loading_hot_filter_indexes.php` adds guarded composite indexes for production outputs, putaways, quarantine sector filters, and vendor type filters using `CREATE INDEX IF NOT EXISTS`; future performance index work should follow the same non-destructive pattern.
- `resolvePaginationLimit()` should accept `per_page`, `limit`, and `perPage` during the transition period so older frontend callers do not regress.
- Date-range filtering for mounted grids should prefer `startDate` and `endDate`. During transition work, controllers may continue accepting `fromDate` and `toDate`, but shared helpers should normalize them.
- When a list endpoint exposes a meaningful business date, apply the range inside the paginated query by reusing the shared `applyDateRangeFilter()` helper instead of bolting on page-local filtering after pagination.
- Product / category cascade filters on document indexes belong in `Controller::applyProductHierarchyFilter($request, $query, $productRelation)`. Use `items.product` for line-item documents, `product` when the header has `productId`, and a custom relation such as `details.product` when the child relation is not `items`. `productId` wins over category/sub/child. GRN is a special case: product/category must match `items` **or** `chunks.items`.
- Paginated SCM endpoints should keep returning the shared `paginationMeta()` shape so frontend services can normalize one response contract.

### 1.2 API payload shaping program

- The active endpoint-by-endpoint payload restructuring pass is tracked in `SCM_API_PAYLOAD_OPTIMIZATION_TRACKER.md`.
- Process endpoint families in the sidebar order documented in that tracker, then handle shared route families that are not direct sidebar entries.
- Index/list endpoints should return compact row payloads only. Detail, edit, print, and action endpoints may return richer graphs, but those relationships should not be loaded for the default index response.
- Selector/dropdown reads should use dedicated reduced-field contracts instead of full resource indexes.
- After changing an endpoint payload, verify the associated frontend page, update the tracker row with exact files and validation, and keep related frontend services aligned in the same task.

### 2. Security model

All protected SCM routes must preserve the four documented control layers:

1. JWT authentication
2. RBAC permission check using `{module}.{action}` style permissions
3. Row-level data access using `user_data_access`
4. Workflow approval enforcement for submit, approve, reject, escalate, and delegate actions

### 3. Data ownership and scoping

- SCM documents are company-scoped by default.
- Sector is the canonical operational location for stock, issue, transfer, QC holding, and receiving.
- Non-admin stock APIs clamp to `user_manages_sectors` via `App\Traits\SectorFilter`. Empty sector filter never means company-wide. Transfers and receives are visible when **from or to** is managed. Transfer index may filter **to** any sector (still AND the touch clamp); receive index may filter **from** any sector. Product-request transfer writes assert **to**; quarantine writes assert **from**. Quarantine index origin is clamped, quarantine-sector destination is open, and empty lists OR both columns. Repair orders are visible when return sector **or** linked quarantine origin/dest is managed. Scrap sales clamp through the quarantine entry; wastage clamps `sectorId`. `VehicleController` index/selector use the same clamp. Show/print/write of a foreign-sector document returns 403. Admin / Super Admin bypass Stage A. See `ACCESS_CONTROL.md`.
- Project may be used when CAPEX or initiative tracking is needed.
- SBU and cost center are not part of the current backend scope.
- Row-level access is not optional for sensitive sector, project, and company views.

### 4. Stock truth

- `stocks` is the current-state table.
- `stock_ledgers` is the movement truth and audit trail.
- No usable stock should be considered available before QC completion and GRN completion posts accepted quantity to stock.
- Inventory valuation must be derived through the documented valuation structures and services, not improvised per controller.

### 5. Current vendor naming rule

Vendor is the canonical SCM supplier entity in active runtime code. Historical migrations or older docs may still show dealer-based supplier references, but current purchase-side services, validation, relationships, and routes should resolve through `vendors`. Dealers remain a separate sales-side business concept and should not be used as the procurement vendor master.

Sales and distribution modules that intentionally use `dealerId`, including dealer commission and dealer-ledger flows, remain outside the SCM procurement contract and are not regressions.

### 6. Existing finance integration rule

The SCM payable flow must integrate with the existing accounting and payment modules. It should not create a separate parallel finance subsystem.

## Full backend module map

| Domain | Core tables and models | Main services and controllers | Primary outcome |
|---|---|---|---|
| Foundation | sector inventory profile, `projects` | sector and project controllers | Organization and location hierarchy for all SCM flows |
| Security and approvals | `workflows`, `workflow_steps`, `workflow_approvals`, `approval_delegations`, `approval_history`, `user_data_access` | `WorkflowService`, access middleware, approval endpoints | Maker-checker, row access, delegated approvals |
| Master data | enhanced `products`, `vendors`, AVL, vendor price and lead-time history, QC parameter master | product and vendor enhancement logic | Product controls, vendor capability, costing and QC defaults |
| Demand | `product_requests`, `product_request_items`, `request_approvals` | product request controller and workflow processing | Department demand capture and approval |
| Requisition | `purchase_requisitions`, `purchase_requisition_items`, `requisition_requests` | requisition controller, conversion service | Approved demand consolidated for sourcing; planner snapshot/process: [PURCHASE_REQUISITION_PLANNER.md](./PURCHASE_REQUISITION_PLANNER.md) |
| Sourcing | `rfqs`, `rfq_items`, `rfq_vendors`, `vendor_quotations`, `vendor_quotation_items`, `quotation_comparisons` | procurement and quotation services | Vendor competition and selection |
| Ordering | `purchase_orders`, `purchase_order_items`, `po_delivery_schedules` | purchase order controller and workflow service | Approved commercial commitment to vendor |
| Receiving and AP entry | `goods_receive_notes`, `grn_items`, `supplier_invoices`, `supplier_invoice_items`, `credit_notes`, `debit_notes` | GRN, invoice, matching services | Receipt control and payable registration |
| QC and receiving completion | `qc_plans`, `qc_parameters`, `qc_inspections`, `qc_inspection_details`, `goods_receive_notes`, `grn_items` | `QcService`, `GrnService` | PO-first QC gate and GRN completion stock posting |
| Inventory core | `stocks`, `stock_ledgers`, `stock_valuations`, `stock_alerts`, `stock_reservations` | `StockService`, `InventoryService` | Current stock, movement history, alerts, valuation |
| Transfers and issues | `stock_transfers`, `stock_transfer_items`, `material_issues`, `material_issue_items`, `material_returns`, `material_return_items` | transfer and issue services | Internal movement and consumption |

**Stock transfer approve validation:** `StockTransferService::approve` (and auto-lines on `create` from a product request) compare each transfer line `requestedQty` to **computed** remaining demand on the linked `product_request_items` row: `max(0, approvedQty − issuedQty)` (fallback to `requestedQty` when `approvedQty` is null). The stored `pendingQty` column is refreshed after approve and on final product-request approval, but approve must not reject solely because `pendingQty` was stale (often `0` while remaining issuable qty is positive). Regression: `php artisan test --filter=StockTransferApprove`.
| Advanced recovery and warranty | `wastages`, `wastage_items`, `vendor_returns`, `vendor_return_items`, warranty tables, disposal and scrap tables | wastage, RTV, warranty, disposal services | Loss, recovery, replacement, and compliance |
| Production | BOM, BOM item, BOM version, work order, production output tables | production and inventory services | Raw material consumption to finished goods |
| Audit | cycle count plan, count, count item, variance tables | audit and stock adjustment services | Stock accuracy and compliance |
| Reporting | report services and dashboard service | `DashboardService`, report services | Operational and management analytics |

## Canonical end-to-end lifecycle

### A. Foundation and setup

The system starts with organization setup, sector inventory roles, projects, product controls, vendor enhancements, permissions, and workflow definitions. No transactional module should assume a separate warehouse or bin hierarchy exists, and no current SCM module should depend on SBU or cost center.

### B. Demand and approval

Departments or sectors create `product_requests` for consumption, production, repair, maintenance, or CAPEX demand. Requests follow workflow approval before fulfillment. Approved requests can either be fulfilled directly from stock or pushed into the procurement path.

### C. Procurement conversion

Procurement converts approved demand into `purchase_requisitions`, then creates RFQs, collects vendor quotations, compares commercial terms, and creates approved purchase orders. Vendor evaluation already exists in the docs through rating and quotation score concepts, and should be extended into a product-aware scorecard rather than replaced.

### D. Receipt and quality gate

Goods arrive against a PO and are inspected through PO-line QC first. GRN is generated and adjusted from QC outcomes, and accepted quantity is posted to stock at GRN completion.

### E. Accounts payable release

Supplier invoices enter the system after PO and or GRN reference. Three-way matching verifies PO, GRN, and invoice consistency. Only matched or properly adjusted invoices should move into approval and payment scheduling.

Supplier invoice tax and round adjustments are invoice-level (September 2026): `supplier_invoices.taxRate` (decimal 8,4) and `supplier_invoices.roundAmount` (decimal 15,2) are nullable columns set once per invoice. `SupplierInvoice::calculateTotals()` applies `taxRate` to the sum of line totals after per-line discounts and adds `roundAmount` once to the grand total; GRN `unloadBill` stays outside the tax base. When both columns are `NULL` the invoice is treated as legacy and per-line `supplier_invoice_items.taxRate`/`roundAmount` are summed instead — no data backfill is required. `store`, `update`, and `POST /supplier-invoices/from-grn` all accept top-level `taxRate`/`roundAmount`; `view_scm_supplier_invoice_snapshot` exposes both so `show()` and edit-mode hydration round-trip them.

### F. Inventory operations

After GRN completion posting, inventory becomes available for issue, transfer, reservation, return, valuation, alerting, and reporting. Every movement must write a stock ledger entry. No module is allowed to alter stock quantities without ledger impact.

### G. Advanced downstream operations

The same inventory base supports wastage, disposal, vendor return, warranty replacement, production consumption, production output, and audit adjustments. These are not separate inventory systems; they are branch flows on the same stock and ledger foundation.

### H. Reporting and dashboards

Dashboards and reports consume the same canonical tables and services. Analytics must reflect the same states and approval history used by transactional modules.

## Canonical document and state model

The following states should be preserved because they appear repeatedly across the docs and batch plans.

| Entity | Canonical states from docs | Implementation note |
|---|---|---|
| Product Request | `draft`, `submitted`, `pending_approval`, `approved`, `partially_fulfilled`, `fulfilled`, `rejected`, `cancelled` | The request is the first approved demand record |
| Purchase Requisition | `draft`, `submitted`, `pending_approval`, `approved`, `rfq_created`, `po_created`, `partially_ordered`, `closed`, `rejected`, `cancelled` | Preserve request-to-PR linkage |
| RFQ | `draft`, `sent`, `quotations_received`, `under_evaluation`, `po_created`, `closed`, `cancelled` | RFQ controls vendor invitation stage |
| Vendor Quotation | `received`, `under_review`, `selected`, `rejected` | Quotation score is already documented |
| Purchase Order | `draft`, `pending_approval`, `approved`, `sent`, `acknowledged`, `partially_received`, `received`, `invoiced`, `closed`, `cancelled` | PO drives both receiving and invoice context |
| GRN | `draft`, `received`, `pending_qc`, `qc_in_progress`, `qc_completed`, `completed`, `cancelled` | `completed` means stock-posted for accepted quantity |
| GRN Item | `received`, `pending_qc`, `qc_passed`, `qc_failed`, `partial_pass` | Item-level status matters for QC and invoice consistency |
| QC Inspection | `pending`, `in_progress`, `completed`, `cancelled` plus result `pending`, `passed`, `failed`, `partial`, `waived` or `conditional_pass` | There is slight variation in docs; normalize at service layer |
| Supplier Invoice | `draft`, `pending_verification`, `verified`, `three_way_match_pending`, `matched`, `mismatch`, `pending_approval`, `approved`, `scheduled_for_payment`, `partially_paid`, `fully_paid`, `disputed`, `cancelled` | Payment scheduling belongs after matching and approval |
| Stock Alert | `active`, `acknowledged`, `resolved`, `ignored` | Extend with snooze metadata rather than inventing a parallel alert store |
| Stock Transfer | `draft`, `pending_approval`, `approved`, `dispatched`, `in_transit`, `partially_received`, `received`, `cancelled`, `rejected` | Source and destination updates must both hit ledgers |
| Material Issue | `draft`, `pending_approval`, `approved`, `issued`, `partially_returned`, `closed`, `cancelled` | Links back to request fulfillment |
| Material Return | `draft`, `pending_approval`, `approved`, `received`, `inspected`, `restocked`, `scrapped`, `cancelled` | Return condition determines next path |
| Wastage | `draft`, `pending_approval`, `approved`, `processed`, `disposed`, `cancelled` | Wastage reduces quantity and value |
| Work Order | `draft`, `pending_approval`, `approved`, `released`, `materials_allocated`, `in_progress`, `on_hold`, `completed`, `closed`, `cancelled` | Release tops up local stock from the source sector; output records consume raw materials and post finished goods; completion finalizes any un-consumed material and returns leftover stock |
| Production Output | `posted`, `reversed` | **Stock and ledger are posted on `recordOutput`** (finished goods `production_in` plus raw-material `production_out`); `POST /work-orders/{id}/complete` finalizes consumption/return; reversal per `ProductionService` rolls back both finished goods and consumption |
| Cycle Count Plan | `draft`, `scheduled`, `in_progress`, `completed`, `approved` | Variance approval posts stock adjustment |

### Production runtime notes (May 2026)

- `ProductionOutput` remains a create-and-reverse contract in live runtime; update, verify, and send-to-QC transitions are not part of the current API behavior.
- Output rows store production location in `sectorId`. New postings default `destinationSectorId` to `sectorId` when not supplied. Finished-goods stock posts to `destinationSectorId` (fallback `sectorId`) immediately when the output is recorded.
- **Work-order destination sector (September 2026)** — `work_orders.destinationSectorId` and `work_order_items.destinationSectorId` are always equal to the work-order's `sectorId`. The create, create-from-BOM, update, and item-update APIs reject a `destinationSectorId` that differs from the production sector and default it when omitted. This invariant is enforced at the controller, service, and `WorkOrder`/`WorkOrderItem` model `saving` event layers.
- `production_outputs`: `isLabourBill`, `labourId` (nullable, no FK yet), `labourCost` — validated on `RecordOutputRequest` when `isLabourBill` is true.
- `work_order_items`: `isExtraItem` (default false), `extraItemReason`; `POST /api/v2/work-orders/{workOrder}/items` adds extra lines while WO is `in_progress` (`work_order.update`).
- Finished-goods `production_in` and raw-material `production_out` ledger rows are created when `ProductionService::recordOutput` is called; `WorkOrderService::complete` finalizes any un-consumed raw material and returns leftover local stock to the sector.
- `GET /api/v2/work-orders/reports/*` and `GET /api/v2/production-outputs/reports/*` are registered **before** parameterized `GET /{id}` routes so report paths are not captured as numeric IDs.
- BOM, work-order, and production-output routes use `permission:` middleware aligned with `config/rbac_permissions.php` (JWT still required on the `v2` group).
- `WorkOrderController` report and item routes now have matching service compatibility methods (`updateItem`, `getAnalytics`, `generateVarianceReport`) in `WorkOrderService`.
- `ProductionService` yield analysis is BOM-scoped through the related work order (`workOrder.bomId`) instead of querying a non-existent `production_outputs.bomId` column.
- **BOM UOM validation (June 2026):** `BomController` validates `outputUom` and item `uom` against `units.name` for active units (`status` = `active`, null, or empty). Values remain stored as unit name strings on `boms` / `bom_items`.
- **BOM category / dates (August 2026):** `boms.bomCategory` nullable string; store/update accept `effectiveFrom`, `effectiveTo`, and `bomCategory` (`Finished Feed` | `Engineering` | `General` | `Wood Works` | `Interior`).
- **BOM show finished good (August 2026):** `BomController::show` eager-loads `product:id,productName,productId` plus `items.product` so work-order Output product can use the finished-good name (not BOM `name`).
- **BOM print payload (August 2026):** `BomController::index` accepts `?withItems=1` to include `items.product:id,productName,productId` and the owning `company` for print rendering; pass `withItems=1` only for print/report fetches, not for normal grid loads. `BomController::show` and `BomController::print` also eager-load `company` so the single-record print can show the company logo/name.
- **Work order production type / UOM (August 2026):** `work_orders.productionType` nullable string (same enum as BOM category); create-from-BOM / store / update accept `productionType` and persist planned output `uom` from BOM `outputUom` when provided.
- **Work-order local stock top-up (September 2026):** `WorkOrderLocalStockService::topUp` accepts an explicit `sourceSectorId` from the production-output page. When provided, stock is pulled from that sector (not the work order's stored `sectorId`). Quantities are converted to the product base UOM before the sector stock is reduced, and after a successful top-up `WorkOrderStock.issuedToProductionQty` is auto-synced in base UOM from `WorkOrderItem.issuedQty` when local stock is sufficient, so the local-stock "Issued" column and completion consumption stay correct.
- **Production output raw-material consumption (September 2026):** `ProductionService::recordOutput` consumes raw materials proportionally to the output's `goodQty + rejectQty + reworkQty`. Consumption is recorded in base UOM on `WorkOrderStock`/`WorkOrderItem`, creates `work_order_stock_movements` (`productionOutputId` is populated), and writes non-live-balance `production_out` `StockLedger` rows under the `wip` pool.
- **Production output 100% planned cap (September 2026):** The sum of `good + reject + rework` across all non-reversed `ProductionOutput` rows for a work order cannot exceed the work order's `plannedQty` (converted to base UOM). `RecordOutputRequest` and `ProductionService` both enforce the cap; reversing an output restores the available capacity. `production_outputs.baseTotalQty` stores the base-UOM total quantity for this calculation.
- **Work-order completion with rework (September 2026):** `WorkOrder` tracks `reworkedQty` and `WorkOrderService::complete` allows completion when `completedQty + rejectedQty + reworkedQty >= plannedQty`.
- **By-product stock posting (September 2026):** `ProductionService::recordByproduct` and `disposeByproduct` with `disposition=stock` use `StockService::addStock` to post the by-product to available stock and create a `production_in` ledger row keyed to the by-product document.
- **Production wastage (September 2026):** `ProductionService::recordWastage` reduces the matching `WorkOrderStock` and creates a non-live `wastage` ledger row under the `wip` pool; it prevents wastage from exceeding the on-hand local stock.
- **Output-create page remaining raw materials (September 2026):** `WorkOrderLocalStockService::getLocalStockSummary` filters to raw-material lines where `consumed + returned < required` and exposes `remainingUnconsumedQty`; `assertReadyForOutput` checks only the still-required quantity against unconsumed local stock.
- **Product base price auto-update (September 2026):** `Product.basePrice` is recalculated automatically by `StockObserver` on every `Stock` save/delete/restore. It is the batch-weighted average `SUM(quantity * COALESCE(unitCost, 0)) / SUM(quantity)` across all active `Stock` rows for the product, across all sectors, pools, and conditions. `ProductPricingService` re-aggregates from source stock rows and rounds the result to two decimals; if total quantity is zero, the existing `basePrice` is left unchanged.
- **Production FIFO batch costing (September 2026):** `WorkOrderLocalStockService::pullFromSector` pulls the oldest `Stock` batches first (by `acquiredAt`, then `created_at`, then `id`) and records each batch's `unitCost` on the `work_order_stock_movements` `in` row. `ProductionService::recordOutput` then consumes from those oldest `in` rows first, writing one `production_out` StockLedger row per consumed batch. The output's material cost is the weighted average of the consumed batch costs. Leftover raw material returned on `WorkOrderService::complete` goes back to the same source `batchNo`/`lotNo` with the source batch `unitCost`.

## Cross-cutting implementation rules

### Workflow and maker-checker

- Submit actions should create workflow approval records.
- Approve and reject actions should be processed through `WorkflowService` or an equivalent orchestration service.
- Document creators must not approve their own documents when creator context is available.
- Delegations must respect date validity and optional document-type limits.

### Stock mutation rules

- Controllers must not write direct quantity changes without ledger entries.
- Reservation, issue, transfer, return, production, wastage, and disposal all need explicit stock ledger transaction types.
- Bin, batch, lot, expiry, and serial context should be preserved wherever the source document captures it.

### Query access rules

- List endpoints should apply row-level access filtering where the docs expect area-specific visibility.
- “No matching `user_data_access` records means no rows” is intentional and should be preserved.
- Keep list filters, search terms, and date ranges in the same database query before paginating so the row-level access scope, totals, and frontend page counts stay consistent.

### Reporting rules

- Report endpoints should aggregate from canonical transactional tables and approval history.
- Report services should own query composition rather than duplicating query logic across controllers.

### Performance-owned summary endpoints

- `/api/v2/dashboard-hub/*` is the canonical SCM dashboard API. Each tab exposes section endpoints (`summary-cards`, `charts/{chartKey}`, `tables/{tableKey}`, `alerts`) backed by services under `app/Services/DashboardHub/`. Callers must pass `start_date` and `end_date`; optional `company_id` and `sector_id` scope inventory and accounts sections.
- `/api/v2/dashboard-hub/meta` returns tab and section metadata (permissions, cache TTLs, date presets) for the mounted hub UI.
- `/api/v2/stock/current-snapshot` remains the canonical current-stock read endpoint for the live current-stock page. It returns aggregated product-and-sector rows with low-stock and expiry flags so the browser does not need to merge stock rows and alert rows on its own.
- Current-stock pagination for the grouped product grid uses `groupBy=product` (default). `meta.total` counts distinct SKUs; each page returns all sector/batch lines for the SKUs on that page. Pass `groupBy=line` only when callers need legacy flat-line pagination. Print fetchers may pass `forPrint=1` to skip pool/sector summary queries on large export reads.
- Extend dashboard behavior in `DashboardHub` services and `DashboardHubController` rather than adding new page-local aggregation endpoints. Hub sections use short-lived Laravel cache keys per tab, section, and filter set.
- Removed legacy routes: `GET /api/v2/scm-reporting/workspace`, `GET /api/v2/stock/dashboard`, and `GET /api/v2/account/dashboard-summary`. Their underlying services (`ScmReportingWorkspaceService`, `InventoryDashboardService`, `AccountsDashboardService`) remain in use by the hub.

## Required completion extensions

The current docs are strong on core SCM structure, but several completion features are only partial or implied. These should be added explicitly so the revised diagram and the backend build path stay aligned.

### 1. Automated payment scheduling and invoice priority

Current docs cover due dates and scheduled payment state but do not define a priority management module for multiple unpaid invoices from the same vendor.

Recommended additions:

- `payable_schedules` to hold calculated due date, planned date, approval readiness, and payment batch linkage
- `invoice_payment_priorities` to hold manual rank, rationale, effective scope, and who set the priority
- a payment scheduling service that calculates due date from GRN date, product type, payment terms, holiday rules, and approval completion
- APIs such as:
  - `POST /api/v2/supplier-invoices/{id}/schedule`
  - `POST /api/v2/payables/{id}/priority`
  - `GET /api/v2/payables/queue`

Alignment rule:

- Keep `supplier_invoices` as the payable entry point and extend around it. Do not create a disconnected invoice store.

### 2. QC standards, warnings, and override logging

Current docs cover QC plans, QC parameters, tolerance, and result capture, but they do not explicitly define a warning and override flow when entered values are below standard.

Recommended additions:

- `qc_standards` and `qc_standard_details` if the team wants standards separated from generic QC parameter master
- `qc_warning_logs` or an equivalent audit structure to record threshold breach, override reason, and approving authority
- service logic that compares parameter input against standard and tolerance at entry time
- explicit override actions for accept with note, hold, escalate, or reject

Alignment rule:

- Reuse existing `qc_parameters`, `qc_plans`, `qc_inspections`, and `qc_inspection_details` rather than inventing an isolated QC engine.

### 3. Low-stock snooze and re-enable behavior

The current runtime now defines governed snooze behavior for stock alerts rather than treating ignore as an unstructured terminal action.

Current runtime structures and rules:

- `stock_alerts` carries snooze metadata such as `isSnoozed`, `snoozedUntil`, `snoozeReason`, and `lastSnoozedBy`
- `stock_alert_snoozes` records product, sector, user, reason, review date, end date, and restore history
- service logic restores expired snoozes automatically and keeps snoozed alerts out of active alert summaries unless explicitly requested

Alignment rule:

- Extend the documented `stock_alerts` model and keep alert scope sector-aware rather than introducing a separate warehouse-level notification subsystem.

### 4. Lead-time coverage based replenishment

The current runtime now defines lead-time-aware replenishment rather than leaving it as a future planning note.

Current runtime structures and rules:

- `reorder_policies` stores company, product, optional sector, optional vendor, demand rate, lead time, safety stock, reorder point, and preferred order quantity
- `replenishment_recommendations` stores the calculated recommendation, stock cover, and optional conversion to `product_requests`
- the replenishment engine uses demand rate, lead-time history, safety stock, on-order quantity, and in-transit quantity without introducing a separate warehouse hierarchy

Alignment rule:

- This remains an extension of the documented product, vendor, stock, sector, and alert data; it should not become a separate planning subsystem.

### 5. Product-wise vendor scoring

Current docs cover vendor rating, quotation score, AVL, and vendor performance reports. They do not fully define a product-level scorecard that continuously feeds sourcing.

Recommended additions:

- `vendor_scorecards`
- `vendor_score_factors`
- `vendor_product_scores`
- `vendor_review_cycles`
- score calculation from quotation competitiveness, on-time delivery, QC pass rate, RTV frequency, warranty response, and service behavior

Alignment rule:

- Keep global vendor rating as a rolled-up indicator, but use product-level score to drive sourcing recommendations and RFQ invite lists.

## Dedicated extension batch docs

The six completion extensions are now broken into separate beginner-friendly backend batch docs:

1. `BACKEND_BATCH_16_PAYMENT_DATE_AUTOMATION.md`
2. `BACKEND_BATCH_17_PAYMENT_PRIORITY_QUEUE.md`
3. `BACKEND_BATCH_18_QC_STANDARDS_WARNING_OVERRIDE.md`
4. `BACKEND_BATCH_19_LOW_STOCK_SNOOZE_REENABLE.md`
5. `BACKEND_BATCH_20_LEAD_TIME_REPLENISHMENT.md`
6. `BACKEND_BATCH_21_VENDOR_PRODUCT_SCORING.md`

Supplementary runtime onboarding guide for invoice-to-payment behavior and dealer-side adaptation:

- `SUPPLIER_INVOICE_AND_DEALER_PAYMENT_GUIDE_BN.md`
- `SUPPLIER_PAYMENT_MECHANISM_BUILD_GUIDE_BN.md`

Because batches 16 through 21 were first documented under older dealer and warehouse assumptions, use `BACKEND_BATCH_16_TO_21_STRUCTURE_MODIFICATIONS.md` as the reconciliation bridge when reading historical notes.

## Alignment decisions and inconsistencies resolved

The docs are broadly coherent, but several points need an explicit decision so developers and Copilot do not drift.

### Dealer vs vendor naming

- Business language and physical SCM storage should both use `vendors`.
- Existing `dealers` references inside SCM code or docs are legacy items to be migrated, not the target architecture.

### Sector vs warehouse naming

- Business language and physical SCM storage should use sectors as stock-holding locations.
- Central store, quarantine, scrap, transit, and production should be represented through sector role or sector inventory metadata.
- Any warehouse-specific batch text should be treated as historical unless a future physical-process change explicitly reintroduces warehouses.

### SBU and cost center usage

- SBU and cost center are not part of the current backend.
- Do not add SBU or cost-center tables, APIs, validation rules, request fields, or row-access types back into current SCM work.
- Use company, sector, department, and optional project as the active organizational context for current SCM flows.

### QC detail naming

- Some docs mention `qc_inspection_results`; others define `qc_inspection_details` and JSON `parameterResults`.
- Recommended implementation path: keep `qc_inspections` as the header, use `qc_inspection_details` as the normalized detail table, and treat JSON summary fields as cached or convenience data.

### Stock valuation naming

- Some docs say “average”; the stock valuation batch uses `weighted_average`.
- Recommended implementation path: use `weighted_average` as the stored enumeration value and treat “average” as business shorthand.

### Payment subsystem boundary

- The current backend already has payment and accounting modules.
- Recommended implementation path: SCM generates payable-ready records and scheduling metadata, then posts through existing payment and accounting structures.

### Request-to-stock shortcut

- Some requests should be fulfilled immediately from stock rather than forced through procurement.
- Recommended implementation path: treat approved `product_requests` as the common demand origin, whether the fulfillment source becomes direct issue or purchase flow.

## Recommended build sequence for backend developers

Follow the documented dependency order. Do not start downstream modules before the control layer is in place.

1. Foundation and control: sector inventory roles, project scope, row access, workflow engine, approval history, product controls, and vendor enhancements
2. Demand capture: product requests and request approval
3. Procurement conversion: PR, RFQ, quotation comparison, PO
4. Receipt and AP entry: PO-linked QC, GRN completion (stock posting), supplier invoice, three-way match
5. Inventory core: stock, ledger, valuation, alerting, transfers, issue, return
6. Advanced operations: wastage, disposal, vendor return, warranty
7. Production and audit: BOM, work order, cycle count, variance posting
8. Reporting and dashboard services
9. Batch 16: payment date automation
10. Batch 17: payment priority queue
11. Batch 18: QC standards, warning, and override
12. Batch 19: low-stock snooze and re-enable
13. Batch 20: lead-time based replenishment
14. Batch 21: vendor product scoring

## Practical guidance for GitHub Copilot and backend contributors

When extending this system, follow these rules.

### Naming and schema discipline

- Reuse documented table names and model names.
- Do not reintroduce dealer-based procurement mappings or mix `dealers` and `vendors` implicitly inside new SCM code paths.
- Preserve `prId`, `poId`, `grnId`, `vendorId`, `companyId`, `sectorId`, and the existing camelCase column style already shown in the docs.

### Service-first state transitions

- Put approval, stock mutation, and matching logic into services.
- Keep controllers thin and resource-oriented.
- Centralize stock updates, QC completion logic, and invoice matching rules.

### Approval and access discipline

- Every approve, reject, dispatch, receive, complete, issue, adjust, or dispose action should check both permission and workflow context where applicable.
- Apply row-level filtering to list and detail views when the document is sector, zone, company, or project scoped.

### Reporting discipline

- Reports should use report services and documented filters.
- Current SCM reporting and dashboard aggregation should be driven by company and sector. Use project only where a report explicitly needs CAPEX or initiative tracking.
- Do not introduce warehouse/bin, SBU, or cost-center report dimensions into current backend work.
- Avoid embedding direct raw analytics queries inside transactional controllers.

### Extension discipline

- Add new capabilities by extending the documented module that already owns the business concept.
- Examples:
  - payment priority extends supplier invoice and payable scheduling
  - QC warning extends QC plan, parameter, and inspection flow
  - lead-time replenishment extends stock alerts and lead-time history
  - vendor product score extends vendor rating, quotation score, and performance reporting

## Deliverables that should now be treated as core references

- `SCM_IMPLEMENTATION_PLAN.md`
- `ACCESS_CONTROL.md`
- `BACKEND_BATCH_01_FOUNDATION_WAREHOUSE.md` to `BACKEND_BATCH_21_VENDOR_PRODUCT_SCORING.md`, with batch 01 understood as the sector-first foundation document despite its historical filename
- the revised vertical full-system diagram in `mermaid_diagrams/procurement_asset_lifecycle_flow`
- this guide as the backend consolidation reference for further development

## Final alignment summary

The backend docs already define the majority of the SCM system well: phases, tables, routes, and services are present. The main remaining risk is fragmentation across documents and stale historical wording. This guide closes that gap by keeping the active runtime model explicit across the canonical references.

If developers continue implementation using this guide together with the batch documents and the regenerated lifecycle diagram, they should remain aligned with the intended SCM structure.

## Phone quotation workflow (PR-based)

- `vendor_quotations` now supports RFQ-less rows used by phone/manual capture (`rfqId` nullable, `captureSource=phone_pr`, plus `prId`, `companyId`, `sectorId`).
- `vendor_quotation_items` can store PR-linked lines directly through `prItemId` when `rfqItemId` is null.
- New approval pipeline for phone quotations:
  - submit -> `pending_approval` with assigned approver
  - approve -> PO-eligible status (`selected` in current implementation)
  - reject -> `rejected`
- API additions under `/api/v2/quotations`:
  - `POST /phone-pr`
  - `POST /phone-pr/batch-approve` — PR-scoped award: body `{ prId, lines: [{ quotationItemId, awardedQty }], comments? }`; approves quotations with selected lines (`isAwarded` + `awardedQty`), rejects other `pending_approval` phone/PR quotations on that PR with no selected lines
  - `PUT /{vendorQuotation}/phone-pr`
  - `POST /{vendorQuotation}/phone-pr/submit`
  - `POST /{vendorQuotation}/phone-pr/award-lines`
  - `POST /{vendorQuotation}/phone-pr/approve`
  - `POST /{vendorQuotation}/phone-pr/reject`
- `vendor_quotation_items.awardedQty` (nullable) stores partial award quantity; PO-from-quotation and PR procurement progress use `awardedQty ?? quantity` for awarded lines.
- PO conversion from quotation now accepts `selected` and `approved` statuses and prefers `vendor_quotation_items.prItemId` before `rfq_items.prItemId` to preserve PR traceability for phone quotations.
- Phone-PR create/update validation now resolves scope from selected PR items and enforces consistent company/sector across all selected lines before quotation persistence.
- Manual quotation remaining demand (create/edit from approved PRs):
  - `vendor_quotations.quotationGroupId` (nullable uuid) groups every vendor block saved in one create. Coverage per PR line is `SUM(MAX(quoted qty) per group)` on active `captureSource=phone_pr` rows (`cancelled`/`rejected` excluded). Missing group ids use `q:{quotationId}`.
  - Remaining quote qty is `PR line quantity − coverage` (not PO `pendingQty`). Create/update `phone-pr` rejects qty above remaining. Sending the same `quotationGroupId` on sequential creates in one save does not double-consume.
  - `GET /api/v2/purchase-requisitions?forManualQuotation=1` (and show with the same flag) attaches `quotedQty`, `remainingQuoteQty`, `isQuoteComplete` on items and keeps a PR in the list only while any line still has remaining quote qty. `includePrId` + `excludeQuotationId` keep the PR being edited and ignore that quotation’s group when computing remaining.

## Date-only field handling (September 2026)

Calendar-date fields must be preserved as dates, not shifted by timezone conversion.

- The backend stores and serializes date-only values as raw `YYYY-MM-DD` strings.
- Use `App\Casts\DateOnlyCast` (backed by `App\Support\DateOnly`) on Eloquent model attributes that were previously cast as `'date'`. Do not use `'date'` for these fields.
- Keep the application timezone set to `Asia/Dhaka` in `config/app.php`.
- API resources and model `toArray()` output must emit date-only fields as `YYYY-MM-DD`.
- True timestamp fields (`createdAt`, `recordedAt`, `verifiedAt`, `adjustedAt`, `stockPostedAt`, etc.) remain `datetime` casts and are formatted as instants by the frontend.
- Add regression coverage to `tests/Unit/Support/DateOnlyCastTest.php` for any new date-only model.