# Supply Chain Management System

Backend API built with Laravel 12.

## Requirements

- PHP >= 8.3
- PostgreSQL
- Composer

## SCM module notes

- **Transport stock integration (September 2026)** — two public endpoints under `/api/v2/integration/transport/` (no JWT, registered in `routes/integration.php`): `GET sector-stock?sector=<name>&product=Diesel` returns a sector's issuable (good + available) stock resolved by names (sector matching is case/space/punctuation-insensitive, and a numeric value is treated as the sector id), and `POST vehicle-stock-issue` creates a fully-issued Vehicle-Wise issue from the Diesel Store — vehicle/driver/mechanic names are resolved against the live Transport API, `externalReference` gives retry-safe dedup via the unique `material_issues.externalRef` column. Handover doc for external integrators: [docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md](docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md).
- **Vehicle master sync + company selection (November 2026)** — `POST /api/v2/vehicles/sync-transport` mirrors the transport active list into the signed-in user's company by `externalTransportId` (plate adoption, missing synced rows marked `inactive`, empty/unreachable transport responses skipped without changes; non-super-admins cannot target another company). Company resolution order: explicit `companyId` → the user's saved default (`users.defaultCompanyId`) → `users.companyId` where present → single company across managed sectors → single company in the DB. `GET /api/v2/vehicles/sync-companies` and `PUT /api/v2/vehicles/sync-company` (both `permission_any:vehicle.create,vehicle.update`) back the SPA's **Profile → Vehicle Sync** picker, which appears only when the account has no unambiguous company and remembers the choice per user. Employee sync (`GET /api/v2/sync-sales-employees`, `permission:employee.update`) mirrors HRM employees globally. Both manual syncs remain available with their toast feedback. In addition, a silent backend scheduled task `scm:sync-employees-and-vehicles` runs both syncs once every 48h (cron `0 0 */2 * *`) for all companies, with no user-facing toast; results are logged only. Post-login auto-sync has been removed in favor of this schedule. Details: [docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md](docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md).
- **Product data-entry sheet** — [docs/PRODUCT_DATA_ENTRY_SHEET.md](docs/PRODUCT_DATA_ENTRY_SHEET.md) describes the flat Google Sheets / Excel template for bulk Category → SubCategory → ChildCategory → Product entry ([docs/templates/SCM_Product_Data_Entry_Template.xlsx](docs/templates/SCM_Product_Data_Entry_Template.xlsx)). Insert-only import from `SCM_ERP_Product_Migration_Master.csv` (skip on Product Full Name or Old Product ID only), Excel unique-list taxonomy realign, the Transport/Vehicle → Transport merge, and the final uniqueness check are documented in [docs/PRODUCT_DATA_IMPORT.md](docs/PRODUCT_DATA_IMPORT.md).
- **Product Request workflow and aggregate status** — [docs/PRODUCT_REQUEST_WORKFLOW.md](docs/PRODUCT_REQUEST_WORKFLOW.md) describes how submit/approve sync `product_requests.status` with `request_approvals` and how step names map to header statuses.
- **Purchase requisition planner (demand planning)** — [docs/PURCHASE_REQUISITION_PLANNER.md](docs/PURCHASE_REQUISITION_PLANNER.md) describes reference main-sector selection, per-category draft PRs, `productRequestReferences` JSON, and acknowledgment linkage (no stock transfers).
- **Production workflow contract (Batch 13)** — [docs/BACKEND_BATCH_13_PRODUCTION_BOM.md](docs/BACKEND_BATCH_13_PRODUCTION_BOM.md) documents canonical state transitions, action matrix, completion-time stock-posting policy, and regression runbook. Shorter API/permissions summary: [docs/PRODUCTION_WORKFLOWS.md](docs/PRODUCTION_WORKFLOWS.md).
- **Material return stock ledger (May 2026)** — accepting a return now posts inbound stock through `StockService::addStock` with `transactionType: return_in` and an idempotent per-line `sourceKey`, so `stocks` and `stock_ledgers` stay aligned. Workflow, field mapping, and regression commands: [docs/MATERIAL_RETURN_STOCK_LEDGER.md](docs/MATERIAL_RETURN_STOCK_LEDGER.md).
- **Vendor return stock ledger (May 2026)** — approving an RTV now posts outbound stock through `StockService::removeStock` with `transactionType: return_out` and an idempotent per-line `sourceKey`; ship/receive/close do not move stock. Details: [docs/VENDOR_RETURN_STOCK_LEDGER.md](docs/VENDOR_RETURN_STOCK_LEDGER.md).
- **Receiving runtime contract (May 2026)** — live receiving flow is now `PO -> QC -> GRN adjustment -> stock posting -> supplier invoice`; putaway runtime endpoints are retired and historical putaway records remain read-only in the database. After each auto chunk GRN (`GrnService::createOrAppendChunkFromQcChunk`), `PurchaseOrderService::syncReceivingState` promotes the PO from `approved` / `sent` / `acknowledged` to `partially_received` or `fully_received` based on cumulative accepted chunk quantities (`tests/Feature/PoReceivingStatusSyncTest.php`).
- **Parent/chunk GRNs + strict-parent invoice merge (May 12, 2026)** — every `qc_chunk_logs` row now auto-spawns a child GRN through `GrnService::createOrAppendChunkFromQcChunk`, idempotent on a UNIQUE `goods_receive_notes.qcChunkLogId`. Child GRNs hang off a per-PO parent GRN via `parentGrnId` (cascade on delete); the parent rolls up totals and lifecycle timestamps from its children via `GoodsReceiveNote::recomputeFromChunks()` and exposes `isParent`, `chunks`, and `qcChunkLog` on the resource. Supplier invoices merge multiple chunks under a single parent through the new `supplier_invoice_grns` pivot — the `POST /api/v2/supplier-invoices/from-grn` payload is now `{ parentGrnId, chunkGrnIds: [...], invoiceDate, dueDate }`, and the strict-parent rule (every chunk must belong to the supplied parent and be `status='completed'` and unattached) is enforced in `SupplierInvoiceService::createFromGrns`. The six delivery fields (`deliveryDate`, `deliveryNoteNo`, `vehicleNo`, `driverName`, `driverPhone`, `receivingRemarks`) were dropped from `goods_receive_notes` with a reversible down migration. The PO dropdown on QC create now reads from `GET /api/v2/qc-inspections/eligible-pos`, which marks POs with `qcStatus = in_progress | not_started`. End-to-end smoke coverage lives in `tests/Feature/ChunkGrnInvoiceMergeFlowTest.php`.
- **PostgreSQL table partitioning (September 2026)** — `stocks` is LIST-partitioned by `stockCondition` and `stock_ledgers` is HASH-partitioned by `(productId, sectorId)` to reduce load on the single stock table. The conversion is scripted, preserves every row including soft-deleted records, recreates composite foreign keys and condition-sync triggers, and recaptures all dependent views. Run `php artisan migrate --force` to convert on a fresh dump; verify with `php artisan scm:verify-stock-partitioning`. Details: [docs/stock-partitioning.md](docs/stock-partitioning.md).
- **Per-serial registry (September 2026)** — `product_serials` keeps one row per `(productId, serialNo)` with a lifecycle status and last-known location, dual-written by `ProductSerialService` from every serial-touching flow while the legacy comma-separated `serialNo` columns keep working unchanged. Read API: `GET /api/v2/product-serials` and `GET /api/v2/products/{id}/serials`; frontend "Product Serials" page under Inventory. Legacy data is normalized by the idempotent `scm:backfill-product-serials {--apply|--dry-run}` command, auto-dispatched as a delayed queue job on deploy. Details: [docs/stock-management.md](docs/stock-management.md).
- **Entity serial assignment (October 2026)** — assigning serial numbers to the stock that entities already hold is now a first-class workspace: pick a sector, a serial-tracked product, the entity's assigned stock line, then give each item its serial number (optional barcode per item). `inventory_serials` gained the `holderType` / `holderId` / `custodyAssignmentId` columns the services always wrote (previously silently dropped), and `inventory_serials_transactions` gained from/to holder fields — migrations `2026_10_07_100000` + best-effort backfill `2026_10_07_100100`. New endpoints under `inventory-serials/`: `assignable-products`, `stock-lines`, `stock-lines/{line}/items`, `stock-lines/{line}/assign` (reuses and links existing in-stock serials, skips same-holder repeats, rejects foreign holders/sectors with a readable 422, and keeps the ledger + legacy blobs + `product_serials` in sync atomically). `GET inventory-serials` now accepts `per_page` and returns `meta` + `summary` for the server-paged frontend register, and `GET inventory-serials/available` is live again for the Stock Issue serial picker. Details: [docs/stock-management.md](docs/stock-management.md); frontend guide: `frontend/docs/SCM_INVENTORY_SERIAL_PAGE.md`.
- **Material issue used stock + reversal (September 2026)** — issues always draw `good + available` stock (`used` stock is custodied and can never be re-issued until returned to good). Issuing creates a `used + in_custody` `stocks` row in the destination sector — the issuing sector for employee/vehicle/department issues (`material_issues.vehicleId` is the external transport id, never resolved against `vehicles.id`), the entity's `sectorId` for project/flock — links it via `material_issue_items.usedStockId`, writes `stock_ledger` entries (`issue` out, `issue_used_in` in), and creates a `stock_custody_assignments` row for employee/vehicle/department/project/flock targets. Sector issues always restock as `used`: `material_issues.destinationCondition = 'used'` (default) lands `used + in_custody` in the destination sector with a `custodyType = 'sector'` assignment (surfaced on used-stock-details under issue type `sector`). `POST /api/v2/material-issues/{id}/reverse` restores source stock, removes or reclaims the used row/custody — only the still-outstanding quantity is moved when part of it was already returned — and sets the issue to `reversed` or `partially_reversed`. End-to-end verification: `php scripts/verify-material-issue-stock-flow.php` (transaction-scoped, rolls back). Details: [docs/stock-management.md](docs/stock-management.md).
- **Material return custody-based product dropdown (September 2026)** — the Material Return create form lists products from active `stock_custody_assignments` for the selected issue type and sector, matching the Current Stock used-by-recipient split. `GET /api/v2/material-returns/custody-products` returns the eligible products per sector + issue type (+ optional issue-type value). Products with no matching issue record fall back to a direct `stockId`-based return rendered with the full issue-line input grid in Step 4; issue-linked returns still use `issueItemId`. Accepted direct returns become `good + available` and are immediately issuable again through Stock Issue and Material Issue. The material-issues index now supports `issueTypeId` and `statuses` filters. The non-entity "Others" option has been removed from the form, and `employees/by-sector` now returns the local `employees.id` so employee returns match the custody/issue `employeeId`.
- **GRN creation from QC hardening** — `grn/from-qc` now preserves required GRN-item quantity lineage (including `orderedQty`) when building GRN lines from QC outcomes.
- **Stock insights + product flow trace (October 2026)** — new read-only insight endpoints `GET /api/v2/stock-insights/{overview|movements|flow}` (permission `stock.read`, sector-ACL clamped). `overview` returns current pool/condition/sector aggregates plus in-window movement rollups; `movements` returns paginated `stock_ledgers` rows enriched with from/to counterparties resolved from each row's document (transfers, receives, issues, custody, vendor returns, quarantine, wastage, production); `flow` aggregates movements into a per-product nodes+links graph with a per-product timeline (top-12 products by volume, optional ≤8 explicit picks, 30-day default window, capped at 200 links / 40 nodes). Frontend workspace: Inventory → Stock Insights. Details: [docs/STOCK_INSIGHTS.md](docs/STOCK_INSIGHTS.md).
- **Supplier invoice quantity mapping hardening** — create-from-GRN uses defensive quantity fallback (`accepted` -> adjusted/posted) and strict eligibility checks so non-posted GRNs are blocked with explicit validation messaging.
- **Legacy GRN runtime paths** — `from-po`, `receive`, `verify`, `complete`, and manual-create-first flows are deprecated compatibility paths and should not be used for active integration guidance.
- **QC module May 2026 changes** — the QC module was overhauled in three areas:
	- `QcPlan` is fully removed. The model, controller, form requests, resource, routes, `qc_plan.*` RBAC entries, the `qcPlanId` columns on `qc_inspections` and `qc_standards`, and the `qc_plans` table itself are all gone. Frontend `QcPlanService.js`, the `qcPlan` permission block, sidebar entry, and inspection-form dropdown are removed alongside.
	- `QcParameter` is now **scope-xor**: every row must be either category-scoped or product-scoped, never both. `StoreQcParameterRequest` / `UpdateQcParameterRequest` enforce the rule, the model exposes a `scope` accessor, and the new resolver endpoint `GET /api/v2/qc-parameters/for-product/{productId}` returns the deduped union of category-scoped and product-scoped rows for a given product (deduped by `parameterName`, product-scoped wins on conflict for `minValue` / `maxValue` / `unit` / `tolerance`).
	- `QcService::recordResults` is now progressive: it accepts optional `passedQty`, `failedQty`, `markComplete`, and `result` (cumulative totals per inspection, not deltas). It auto-promotes `status` from `pending` to `in_progress` on the first call, recomputes `pendingQty` and the new `inspectedQty` mirror column on `qc_inspections`, and only delegates to `completeInspection` when `markComplete=true` and progress is at 100% (or the operator marks `partial` / `failed` / `waived` explicitly). Over-receipt (`passedQty + failedQty > receivedQty`) is rejected with HTTP 422.
	- New `inspectedQty` column on `qc_inspections` is a stored mirror of `passedQty + failedQty`; the `QcInspection` model exposes a `progressPercent` accessor (`min(100, round((passedQty+failedQty)/receivedQty*100, 2))`) that is included on `QcInspectionResource`.
	- `VendorReturnService::createFromQcFailure` no longer references the nonexistent `items()` relation on `QcInspection`; it now iterates `details()` so the vendor-return-from-QC path works the first time it is exercised.
	- Two new migrations support the overhaul: `2026_05_11_132529_remove_qc_plan.php` (drops `qcPlanId` from `qc_inspections` / `qc_standards` and drops the `qc_plans` table, guarded by `Schema::hasColumn` / `Schema::dropIfExists`) and `2026_05_11_132530_add_inspected_qty_to_qc_inspections.php` (adds the `inspectedQty` column with a backfill `update`).
	- Test coverage: new `tests/Feature/QcParameterResolutionTest.php` and `tests/Feature/QcProgressiveInspectionTest.php` cover the resolver dedup behavior and the progressive lifecycle (`pending` → `in_progress`, mid-progress save retains status, full-progress `markComplete` completes, over-receipt 422). `tests/Unit/QcParameterTest.php` was extended with a scope-xor validation case.
	- Run the new migrations with the canonical Docker helper: `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan migrate --force`.
- **QC module May 2026 — multi-line create + chunk audit** — follow-up to the May 2026 QC overhaul that adds a multi-line create flow and an append-only chunk audit log:
	- New `qc_chunk_logs` table (FK to `qc_inspections.id`, indexed on `(inspectionId, recordedAt)`) with columns `challanNo`, `passedQtyDelta`, `failedQtyDelta`, `passedQtyTotal`, `failedQtyTotal`, `recordedBy`, `recordedAt`, `remarks`, plus standard timestamps. The table is append-only and read-only to the FE; no downstream GRN / putaway / vendor-return flow depends on it.
	- New `challanNo` (varchar 100, nullable) column on `qc_inspections` that mirrors the latest challan recorded against the inspection for fast listing.
	- New route `POST /api/v2/qc-inspections/po/{purchaseOrder}/bulk` gated by `permission:qc_inspection.create` — orchestrates per-line `recordResults` calls inside a single transaction and returns `{ data: QcInspectionResource[] }`.
	- `RecordQcResultsRequest` now accepts optional `challanNo: nullable|string|max:100`; `QcService::recordResults` writes a `qc_chunk_logs` row whenever either of `passedQty` / `failedQty` actually changed (skips remarks-only saves; still logs with `challanNo: null` when counters move without an accompanying challan number) and updates `qc_inspections.challanNo` to the latest value.
	- `QcService::bulkCreateFromPo` reuses the newest pending / in_progress inspection per `poItemId` (or creates a fresh one via `createInspectionFromPoItem`, which still seeds details via `resolveForProduct`) and funnels through `recordResults` so all chunk-log writes go through one path. The legacy single-inspection `POST /qc-inspections` and `POST /qc-inspections/{id}/record-results` endpoints stay untouched.
	- `QcInspectionResource` exposes `challanNo` on every response and `chunkLogs[]` on detail / show responses; each chunk-log entry has `{ id, challanNo, passedQtyDelta, failedQtyDelta, passedQtyTotal, failedQtyTotal, remarks, recordedBy, recordedByName, recordedAt }`. The controller now eager-loads `chunkLogs.recordedByUser:id,name,username,email` on the detail path and adds `'challanNo'` to `INSPECTION_COLUMNS`.
	- **Chunk correction (July 2026):** `PUT /api/v2/qc-inspections/{qcInspection}/chunks/{chunk}` (`UpdateQcChunkLogRequest`, `QcService::correctChunkLog`) updates a single audit row while the parent inspection is `pending` or `in_progress`. Allowed fields: challan/lot/batch/serial/expiry, remarks, passed/failed deltas, and `parameterResults`. The service recomputes cumulative `passedQtyTotal` / `failedQtyTotal` across all chunks, syncs inspection counters, updates linked chunk GRN lines when a `goods_receive_notes.qcChunkLogId` child exists, and refreshes `QcFailedItem` qty when failed delta &gt; 0. Completed/cancelled inspections return 422. Frontend: `QcInspectionIndex` per-chunk edit modal + `QcInspectionService.updateChunk`. Tests: `QcChunkLogTest` (`test_correct_chunk_log_*`).
	- Two new migrations: `2026_05_11_140001_add_challan_no_to_qc_inspections.php` and `2026_05_11_140002_create_qc_chunk_logs_table.php` (PostgreSQL-safe up / down, run via the standard `udw.ps1 ... php artisan migrate --force` flow).
	- Test coverage: new `tests/Feature/QcBulkCreateTest.php` (5 cases — selective per-line creation, idempotent re-run against the same `poItemId`, cross-PO over-receipt 422, response shape, and challan persistence) and `tests/Feature/QcChunkLogTest.php` (4 cases — single chunk write, cumulative deltas across two saves, remarks-only no-op, and challan-less counter move). `tests/Feature/QcProgressiveInspectionTest.php` was extended with challan persistence and bulk auto-promotion assertions. Total QC test slice (`php artisan test --filter=Qc`) is now 27 passed / 119 assertions.
- **Stock Receive runtime contract (May 2026)** — the stock-receive flow now has its own header / detail tables and a normalized JSON contract:
	- New tables `stock_receives` and `stock_receive_details` are created by migrations `2026_05_11_133538_create_stock_receives_table.php` and `2026_05_11_133545_create_stock_receive_details_table.php`. Run them with the canonical Docker helper: `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan migrate --force`. The previous `SQLSTATE[42P01] relation "stock_receives" does not exist` 500 on `GET /api/v2/stock-receives` was caused by missing these tables on the dev DB.
	- `StockReceiveResource` now exposes `totals.transferredQty` alongside `itemsCount`, `receivedQty`, `deviationQty`, and `totalCost`. All `totals.*` fields, the `labour.labourBill`, and every `quantities.*` / `valuation.*` field on `StockReceiveDetailResource` are returned as JSON numbers (via `round((float) ..., n)`), not `number_format` thousand-separator strings. This unblocks the frontend `Quantities` column on the stock-receive index, where `Number("1,234.5678")` was previously coercing to `NaN` and falling through to `0`.
- **Current stock grid recipient split (August 2026)** — `GET /api/v2/stock/current-snapshot` now returns per-product `employeeUsedQty`, `vehicleUsedQty`, `departmentUsedQty`, and `projectUsedQty`, derived from `stock_ledger` issue entries joined to `material_issues`. The four dimensions are summed independently and scoped to the same company and sectors as the main snapshot.
- **BOM print component detail (August 2026)** — `GET /api/v2/boms` accepts `?withItems=1` to return each BOM's `items.product` for the summary/single print views. `BomController::show` and `BomController::print` also eager-load `company` for the PDF header. The frontend `BomPrint` and `BomSinglePrint` render costs as plain numbers; currency symbols are not emitted because the PDF font cannot render them.
- **PO line packaging (September 2026)** — `purchase_order_items` now has `packagingType` (nullable string) and `withPackaging` (boolean, default false). These are exposed through `PurchaseOrderItemResource`, persisted by `PurchaseOrderService::syncItems` / `buildPurchaseOrderItemFromQuotationLine` / `createFromPr`, and validated as `packagingType` required when `withPackaging` is true. The frontend `PurchaseOrderForm` only shows the packaging-type select and the with-packaging checkbox for UOM `kg`, and clears packaging values when the UOM is changed away from `kg`.
- **QC inspection index sort (September 2026)** — the top-level PO groups on `QcInspectionIndex` are sorted by the newest `created_at` of any inspection in the group (descending), so newer records appear at the top.
- **QC batch-number generation hardening (September 2026)** — `QcService::generateBatchNo()` / `peekBatchNo()` now compute the next `B{yy}{productId}-NNNNN` number from the **maximum numeric suffix** across all `qc_inspections` rows (including soft-deleted ones) instead of ordering by `id`, so a manually typed or reordered batch can never make the next number collide. `generateBatchNo()` serializes minting per prefix with a `pg_advisory_xact_lock`, which prevents two concurrent saves from drawing the same number. A client-supplied `batchNo` is only accepted when no other row (even soft-deleted) owns it — `batchNo` is DB-unique. The save path in `recordResults` wraps the batch update in a nested `DB::transaction` (PostgreSQL SAVEPOINT) so a unique-violation retry mints a fresh number instead of dying on `SQLSTATE[25P02] current transaction is aborted`. `newBatchPerChunk=false` keeps the same batch across chunks appended to the same still-open inspection row; `newBatchPerChunk=true` (or a brand-new inspection cycle after the previous one is `received`) always mints a fresh number per chunk. Regression coverage: `tests/Feature/QcBatchGenerationTest.php`.
- **Sales vendor payable ledger sync (September 2026)** — creating or updating a vendor best-effort pushes a vendor payable ledger to the SCM Accounts (sales) app via `POST /api/sales-to-scm/vendor-ledger[/vendorId]`. No `companyId` is sent (ledgers are not tied to a sales company) and `vendorName` is sent as `Name(CODE)`. The vendor save never fails on sync errors; the response carries a `sales_sync` block and the vendor row stores `sales_ledger_id` / `sales_synced_at`. Backfill: `php artisan scm:sync-vendors-to-sales`, plus a deploy-time migration that queues a per-vendor backfill automatically on the server. Details: [docs/INTEGRATION_SALES_VENDOR_LEDGER.md](docs/INTEGRATION_SALES_VENDOR_LEDGER.md).
- **Quarantine vehicle stock record permission (September 2026)** — `POST /api/v2/quarantine-entities/record-stock` now requires the `quarantine.vehicle_stock_record` permission and rejects non-`vehicle` sources. `QuarantineEntityController::ensure()` uses `vehicle.vehicleNo` (`tVehicleNo`) as the primary label for vehicle-wise quarantine records, so the index `Source` column shows the vehicle number. The frontend stock-good source reference now lists all approved products and resolves the matching available-good stock row after selection.
- **Repair submodule workflow (September 2026)** — [docs/REPAIR_SUBMODULE_WORKFLOW.md](docs/REPAIR_SUBMODULE_WORKFLOW.md) documents the quarantine → repair order → return-to-stock lifecycle, stock pool and ledger effects, the financial fields that exist today, and the proposed design for posting external repair costs to the SCM Accounts app through the `sales-to-scm` API bridge. The workflow diagram is in [docs/diagrams/repair_order_workflow.png](docs/diagrams/repair_order_workflow.png) with source in the `mermaid_diagrams` project.
- **Production output / local-stock consistency (September 2026)** — work-order release now funds local stock from sector available stock in base UOM; top-up and output forms show shortfall highlighting; `ProductionOutputForm` auto-funds and caps issued quantities against local stock. New `POST /api/v2/work-orders/{workOrder}/byproducts` and `.../wastage` routes wire the existing `ProductionService` byproduct/wastage methods. See `AGENTS.md` for the full verification checklist.
- **Product base price batch-weighted average (September 2026)** — `Product.basePrice` is recalculated by `ProductPricingService` on every active `Stock` save/delete/restore as `SUM(quantity * COALESCE(unitCost, 0)) / SUM(quantity)`, rounded to two decimals. Zero total quantity leaves the previous `basePrice` unchanged. Work-order, BOM, and production-output APIs include `product.basePrice` for each material so the frontend can compare BOM-wise stored costs with live running costs.
- **Work-order cost estimation and overhead (September 2026)** — creating a work order from a BOM now populates `estimatedMaterialCost`, `estimatedLaborCost`, `estimatedOverheadCost`, and `totalEstimatedCost`. The `POST /api/v2/work-orders` and create-from-BOM endpoints accept `estimatedOverheadCost` from the client. `WorkOrderController::show` / `print` and `getItems` eager-load the related `product` and `sector` for name resolution.
- **Work-order destination sector lock (September 2026)** — the work-order create/update form and API now force `destinationSectorId` to equal the production `sectorId` for the header and every line item. The destination dropdown is disabled in the UI; direct API calls receive `422` if the sectors differ. The invariant is enforced at the controller, service, and `WorkOrder`/`WorkOrderItem` model `saving` event layers. Production-output cross-sector posting remains independent.
- **Date-only field handling (September 2026)** — calendar-date fields such as `requiredDate`, `grnDate`, `invoiceDate`, and `dueDate` are persisted and serialized as raw `YYYY-MM-DD` strings without timezone conversion. The backend uses `App\Casts\DateOnlyCast` with the `App\Support\DateOnly` value object; the application timezone is `Asia/Dhaka`. Cast date-only attributes with `DateOnlyCast::class` instead of Eloquent's `date` cast, and leave true datetime fields (e.g., `createdAt`, `verifiedAt`, `recordedAt`) as `datetime` casts. Regression coverage is in `tests/Unit/Support/DateOnlyCastTest.php`.

## Docker workspace setup

When you use the shared `Universal Docker World` environment for this backend:

- run the app with the PHP 8.3 workspace container
- set `DB_HOST=postgres` in `.env`
- keep `DB_DATABASE=scm`, `DB_USERNAME=postgres`, and `DB_PASSWORD=12345678`
- keep `QUEUE_CONNECTION=database` so queued SCM refresh jobs use the shared PostgreSQL-backed queue instead of blocking request paths
- access the API from Windows at `http://127.0.0.1:8003/api/v2`
- on a fresh Windows PC, prefer `..\setup_supplychain_docker_workspace.ps1` from the workspace root so the Docker role/database, backend `.env`, Composer install, and auth secrets are provisioned in one pass
- if you want to run the frontend manually but keep concurrent backend request handling, start only the backend with `..\supplychain.ps1 -Action start -Target backend`; that helper now starts the PHP server and the SCM queue worker, so avoid native Windows `php artisan serve`

For the canonical startup commands, use [SERVER_COMMANDS.md](../SERVER_COMMANDS.md) and the workspace `supplychain.ps1` helper rather than ad hoc local command sequences.

Queued refresh note:

- `/api/v2/stock-alerts/generate`, `/api/v2/replenishment/run`, and `/api/v2/vendor-scorecards/recalculate` now return `202 Accepted` with the current persisted payload plus a queued status message while the worker completes the heavy refresh in the background

## Testing safety

Automated backend tests must never run against the shared SCM dev database `scm`.

- `phpunit.xml` now forces `DB_DATABASE=scm_testing` for `phpunit` and `php artisan test`
- it intentionally keeps the normal DB host and credentials from `.env`, so the canonical Docker workflow still works without a second env file
- create and migrate the test database once inside the shared Docker workspace:
	- `docker exec universal-docker-world-postgres-1 psql -U postgres -d postgres -c "CREATE DATABASE scm_testing"`
	- `docker exec universal-docker-world-php83-1 sh -lc 'cd /workspace/backend && APP_ENV=testing DB_DATABASE=scm_testing php artisan migrate --force'`

## Root dump restore note

The workspace root file `..\scm.sql` is a PostgreSQL custom-format dump even though it uses a `.sql` extension.

The workspace root file `..\scm_data.dump` is a PostgreSQL custom-format data-only dump for the shared Docker workflow where a developer runs a fresh migration first and then restores the shared SCM data snapshot.

- restore it with `pg_restore`, not `psql`
- the canonical container-targeted restore commands live in [SERVER_COMMANDS.md](../SERVER_COMMANDS.md)
- when using `..\scm_data.dump`, restore it with `pg_restore --data-only --disable-triggers` after `php artisan migrate --force`; the dump intentionally excludes the `migrations` table
- after restore, run `php artisan migrate --force` inside the PHP 8.3 workspace container to reconcile the duplicate March SCM migrations safely
- the March 29, 2026 reconciliation pass fixed both failure modes: restored databases now move the formerly pending March duplicates to `Ran`, and fresh installs no longer fail on the duplicate March create-table migrations
- the detailed restore sequence and duplicate-migration reconciliation commands are kept in [SERVER_COMMANDS.md](../SERVER_COMMANDS.md); use `php artisan migrate:status` afterward if you want to confirm the formerly pending March duplicates now show as `Ran`

## Installation

1. Clone the repository
2. Run `composer install`
3. Copy `.env.example` to `.env`
4. Update database credentials in `.env`
5. Run `php artisan key:generate`
6. Run migrations (make sure you are using PHP 8.3+):
	- `php artisan migrate`
	- Or on Laragon: `C:\laragon\bin\php\php-8.3.30-Win32-vs16-x64\php.exe artisan migrate`
	- Every successful `migrate` run now re-syncs the canonical permission catalog automatically after the migration finishes.
7. Run seeders (includes the canonical permission catalog sync and RBAC bootstrap):
	- `php artisan db:seed`
	- Or on Laragon: `C:\laragon\bin\php\php-8.3.30-Win32-vs16-x64\php.exe artisan db:seed`
	- `php artisan migrate:fresh --seed` will rebuild the schema, sync the permission catalog, and run the RBAC bootstrap in one command.
	- To refresh the permission catalog only: `php artisan db:seed --class=PermissionSeeder`
	- To re-attach the default Admin / Super Admin role bootstrap after seeding permissions: `php artisan db:seed --class=RbacBootstrapSeeder`
8. Run `php artisan serve` / `C:\laragon\bin\php\php-8.3.30-Win32-vs16-x64\php.exe artisan serve`

## Vendor invitation mail setup

RFQ vendor invitation emails build the public quotation link from `FRONTEND_URL`, so set that value to the public frontend base URL whenever the backend API and the frontend are served from different origins.

- Local workspace default: `FRONTEND_URL=http://127.0.0.1:5173`
- Public quotation route: `/vendor-quotation-portal/:token`
- For local portable-page testing without a live SMTP capture service, set `MAIL_MAILER=log`, send the RFQ invitation normally, then copy the generated portal link from `storage/logs/laravel.log`.
- Real outbound delivery requires replacing the local Mailpit defaults in `.env` with a real mail provider:
	- `MAIL_MAILER`
	- `MAIL_HOST`
	- `MAIL_PORT`
	- `MAIL_USERNAME`
	- `MAIL_PASSWORD`
	- `MAIL_ENCRYPTION`
	- `MAIL_FROM_ADDRESS`
	- `MAIL_FROM_NAME`

If configuration is cached in a deployed environment, refresh it after updating these keys with `php artisan config:clear` or `php artisan config:cache`.

## Access Control (RBAC)

The API uses JWT authentication and RBAC permissions.

- The canonical permission list lives in `config/rbac_permissions.php`.
- `PermissionSeeder` syncs that catalog into the database and prunes stale manual permissions.
- Successful `php artisan migrate` and `php artisan migrate:fresh --seed` runs both re-sync the permission catalog automatically.
- Permissions are assignment-only: users should assign seeded permissions to roles rather than create or edit permission records directly.
- `RbacBootstrapSeeder` ensures there is an `Admin` role and a `Super Admin` role, attaches the full catalog when those roles are still empty, and links existing `isAdmin` / `isSuperAdmin` users to those bootstrap roles.
- Protected API routes are enforced by JWT middleware, and the active User & Admin, audit, and settings-master surfaces now also use backend `permission` middleware.
- The frontend reads effective permissions from `/api/v2/get-my-info` and uses that list for UI gating, but backend middleware remains the enforcement source of truth.
- `vendor.financial` is a field-level permission: `StoreVendorRequest` / `UpdateVendorRequest` strip `credit_limit` and `opening_balance` from the request when the acting user lacks it, so unauthorized users can save the rest of a vendor but can never set or change those two fields. The frontend hides the inputs on the vendor create/update page and the quick-add vendor modal in the Purchase Order form. Assign it to roles via the role-permission UI after deploy — it is seeded automatically after every `migrate`.
- `vendors.opening_balance` is set-once: `VendorService::updateVendor` silently keeps the stored value once it is non-zero — it can only be changed while it is `0`, to any positive or negative amount. The vendor form renders the input read-only on non-zero vendors, and the sales ledger sync accepts negative `openingBalance` (the sales-side `SalesToScmController` no longer applies `min:0`).

For the complete explanation (JWT + permissions + row-level access + workflows), see [docs/ACCESS_CONTROL.md](docs/ACCESS_CONTROL.md).

## API Documentation

The local API is available at `http://127.0.0.1:8003/api/v2`

## Public vendor directory

`GET /api/v2/public/vendors` is a public, unauthenticated endpoint that returns all active vendors with a small set of public fields:

- `id`
- `company_id`
- `vendor_code`
- `legal_name`
- `display_name`
- `phone`
- `email`
- `vendor_category`
- `vendor_type`
- `status`
- `created_at`
- `updated_at`

It requires no JWT token or RBAC permission and returns `Access-Control-Allow-Origin: *` so it can be called from any browser origin. Optional query parameters: `?company_id=`, `?limit=` (default 1000, max 5000) and `?updated_since=` (ISO 8601, incremental sync). Protected vendor management endpoints (`/api/v2/vendors/*`) remain unchanged and still require JWT. Sync-source contract for consumers (sales `ScmVendorLookupService`, HRM `hrm:sync-vendors`): [docs/PUBLIC_VENDOR_SYNC_EXPORT.md](docs/PUBLIC_VENDOR_SYNC_EXPORT.md).

## Public vendor transactions

`GET /api/v2/public/vendor-transactions` is a public, unauthenticated, CORS-open endpoint that returns the live procurement activity for a selected active vendor. It returns three grouped datasets:

- `purchaseOrders` — approved, sent, acknowledged, in-progress, partially received, and fully received POs (excludes `cancelled`).
- `grns` — GRN records that are not `completed` or `cancelled`.
- `supplierInvoices` — supplier invoices that are not `cancelled`.

Required query parameter: `?vendor_code=` (case-insensitive vendor code). `?vendorId=` is still accepted as a legacy alias, and if both are provided they must identify the same active vendor.

`?companyId=` is optional. When omitted, the endpoint returns the vendor's transactions across all companies. If multiple active vendors share the same `vendor_code`, provide `?companyId=` to disambiguate and to scope transactions to one company.

Optional filters: `?vendorType=`, `?vendorCategory=`, `?startDate=` / `?endDate=` (also `?fromDate=` / `?toDate=`). Each date range is applied to the record's own date column: `poDate` for purchase orders, `grnDate` for GRNs, and `invoiceDate` for supplier invoices.

Optional pagination: `?poPage=`, `?grnPage=`, `?invoicePage=`, `?perPage=` (default 50, max 200). If no page parameters are supplied, the endpoint returns all matching rows up to 1,000 per section.

The response shape is:

```json
{
  "success": true,
  "message": "Success!",
  "data": {
    "vendor": {
      "id": 1,
      "company_id": 3,
      "vendor_code": "VEND-26051",
      ...
    },
    "purchaseOrders": [...],
    "grns": [...],
    "supplierInvoices": [...]
  },
  "meta": { ... },
  "summary": { ... }
}
```

Line items (`items[]`) are included for each document through public-safe resources that omit user audit fields. The `summary` object provides counts and totals for each dataset. `OPTIONS` requests return `204 No Content` with CORS headers.

## Domain conventions

- `vendors` is the canonical procurement supplier master for SCM purchase flows.
- `dealers` remains a separate sales and distribution entity.
- sales and distribution features that intentionally use `dealerId` remain valid outside the SCM procurement contract.
- `sectors` are the canonical operational stock-holding locations for receiving, QC hold, putaway, transfers, issue, replenishment, scrap, transit, and production states.
- there is no separate SCM branch master in the active backend contract; historical branch-oriented wording should be read as sector-scoped behavior unless documented otherwise.
- `sbus` and `cost_centers` are not part of the current SCM backend scope.
- Current purchase-side modules such as RFQ, quotation, PO, GRN, QC, supplier invoice, warranty, vendor return, and payment-date scheduling should use `vendorId` against `vendors`.
- **PO from PR traceability:** Generic `POST /api/v2/purchase-orders` and `PUT /api/v2/purchase-orders/{id}` accept `prId` and `items.*.prItemId` so SCM “From PR” PO create/edit keeps purchase-requisition linkage (see `PurchaseOrderFromPrStoreTest`).
- **Quotation line awards:** `vendor_quotation_items.isAwarded` (default true) marks which lines count after a quotation is selected or manually approved. Optional `vendor_quotation_items.awardedQty` stores the awarded quantity when only part of a quoted line is taken (null falls back to full `quantity`). `POST` select / phone-approval payloads may send `awardedItemIds` to persist partial line awards; manual quotations pending approval may persist awards without approving via **`POST /api/v2/quotations/{id}/phone-pr/award-lines`** (`awardedItemIds` required). **PR-level batch award:** **`POST /api/v2/quotations/phone-pr/batch-approve`** accepts `{ prId, lines: [{ quotationItemId, awardedQty }], comments? }`, awards and approves quotations that have selected lines, and rejects every other `pending_approval` phone/PR quotation on that PR with no selected lines. `POST /api/v2/purchase-orders/from-quotation` only creates PO lines for awarded quotation lines (quantity = `awardedQty ?? quantity`) and rejects overrides for non-awarded lines; PO-from-quotation may exceed PR `pendingQty` (extra quantity is fulfilled on the PO/delivery side). Linked purchase requisitions expose `orderedPercentage` (PO-ordered qty vs PR line qty, may exceed 100% when over-ordered; stored as `decimal(8,2)`) and `procurementProgressPercentage` (ordered vs awarded qty per line using `awardedQty ?? quantity`, capped at PR qty).
- Vendor-payment approval limits now live in the sidecar approval-capability tables `approval_capabilities`, `role_approval_capabilities`, and `user_approval_capabilities`. The active capability key is `vendor_payment.approval_limit`, it remains gated by the unchanged parent RBAC permission `payable_queue.approve`, direct user-level assignments override inherited role-level values, company-scoped assignments override global ones, and `POST /api/v2/supplier-invoices/{supplierInvoice}/record-payment` enforces the resolved limit while Super Admin still bypasses the capability check.

## Local smoke data

To create a minimal local Batch 08 procurement dataset for PO, GRN, and supplier invoice smoke testing, run:

- `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan db:seed --class=Batch08LocalSmokeSeeder`

This seed is idempotent and creates one vendor, one sector, one product, one partially received PO, one GRN, and one supplier invoice for local Batch 08 validation.

On a freshly migrated local database, run these prerequisites first because `Batch08LocalSmokeSeeder` assumes at least one company and one user already exist:

- `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan db:seed --class=Batch12LocalSmokeSeeder`
- `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan db:seed --class=RbacBootstrapSeeder`
- `powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan db:seed --class=Batch08LocalSmokeSeeder`

It also resets the related Batch 09 QC and putaway workflow state on that seeded GRN so repeated local smoke runs start from a clean pre-QC, pre-putaway baseline.

## Active SCM completion modules

- Batch 16 payment date automation is active in runtime.
- Batch 17 payment priority queue is active through `/api/v2/payables/*` endpoints.
- Batch 18 QC standards, warning, and override logging is active through `/api/v2/qc-standards`, inspection warning routes, and QC completion enforcement.
- Batch 19 stock alert snooze and re-enable is active through `/api/v2/stock-alerts/*` snooze routes.
- Stock alert **configuration** (thresholds) reuses `sector_stock_policies` via `/api/v2/stock-alert-configurations/*`. Runtime alert events remain on `/api/v2/stock-alerts/*`. See [docs/stock-management.md](docs/stock-management.md).
- Batch 20 lead-time replenishment is active through `/api/v2/reorder-policies` and `/api/v2/replenishment/*` routes.
- Batch 21 vendor product scoring is active through `/api/v2/vendor-scorecards/*` routes.
- Batch 22 QC departments is active through `/api/v2/qc-departments/*` routes.
- Batch 23 quarantine, repair orders, scrap sales, and scrap buyers is active through `/api/v2/quarantine/*`, `/api/v2/repair-orders/*`, `/api/v2/scrap-sales/*`, and `/api/v2/scrap-buyers/*` routes.
- The canonical SCM dashboard API is `GET /api/v2/dashboard-hub/*` (`DashboardHubController` and `app/Services/DashboardHub/*`). Tab-scoped sections include overview, procurement, receiving, inventory, production, recovery, accounts, and reports. Legacy `scm-reporting/workspace`, `stock/dashboard`, and `account/dashboard-summary` routes were removed in favor of this hub contract.
- Financial Audit reports: `GET /api/v2/financial-audit-reports/{tab}` (`FinancialAuditReportController` + `Services/FinancialAudit/FinancialAuditReportService`). Tabs: `ap_aging`, `workflow_approvals`, `invoice_payments`, `purchase_cost`, `three_way_match`, `debit_credit_notes`, `spending_analysis`. Permission `report.read`. See [docs/BACKEND_BATCH_15_REPORTS_DASHBOARD.md](docs/BACKEND_BATCH_15_REPORTS_DASHBOARD.md).
- Production / Vendor / Inventory reports: `GET /api/v2/production-reports/{tab}`, `GET /api/v2/vendor-performance-reports/{tab}`, `GET /api/v2/inventory-reports/{tab}` (`Services/Reports/*`). Primary tabs: `bom_cost`, `vendor_scorecard`, `stock_accuracy`. Permission `report.read`.

## Material Return "Others" (non-entity) used stock

- The Material Return create form now uses the **Issue Type** cascade. Selecting **"Others"** suppresses the issue-reference flow and loads `used + in_custody` stock that is not covered by an active custody assignment of one of the six entity types (employee, department, project, flock, vehicle, sector — plus legacy `user`/`custody` employee variants).
- `GET /api/v2/material-returns/unassigned-items` lists these rows per sector, filtered from stock with `stockCondition = used`, `stockPool = in_custody`, `quantity > 0`, and no active/partially-returned custody assignment of the entity types.
- "Others" returns are created without an issue reference and do not require a mandatory `returnType`. Each line carries the exact `stockId` of the source row.
- On acceptance, the source `used + in_custody` row is reduced by the accepted quantity and a new `good + available` row is created, so the quantity is immediately issuable again through the normal Material Issue flow.
- Material Return items now support a nullable `stockId`; `material_returns.returnType` remains in the schema but is optional and defaulted by the backend.
- Current Stock `Used (Custody)` condition filter now behaves like the `In Custody` pool tab and returns `used + in_custody` rows. In-custody rows report `qty` as the used quantity and `availableQty` as `0`.

## Developer Docs

- Access control: [docs/ACCESS_CONTROL.md](docs/ACCESS_CONTROL.md)
- Backend consolidation guide: [docs/SCM_BACKEND_DEVELOPMENT_GUIDE.md](docs/SCM_BACKEND_DEVELOPMENT_GUIDE.md)
- Batch 16-21 structure reconciliation: [docs/BACKEND_BATCH_16_TO_21_STRUCTURE_MODIFICATIONS.md](docs/BACKEND_BATCH_16_TO_21_STRUCTURE_MODIFICATIONS.md)
- Batch 22 QC departments: [docs/BACKEND_BATCH_22_QC_DEPARTMENTS.md](docs/BACKEND_BATCH_22_QC_DEPARTMENTS.md)
- Settings / Account / Sales attribution: [docs/BACKEND_SETTINGS_ACCOUNT_SALES_ATTRIBUTION.md](docs/BACKEND_SETTINGS_ACCOUNT_SALES_ATTRIBUTION.md)
- Batch 23 quarantine, repair, and scrap: [docs/BACKEND_BATCH_23_QUARANTINE_REPAIR_SCRAP.md](docs/BACKEND_BATCH_23_QUARANTINE_REPAIR_SCRAP.md)
- Pagination and reporting infrastructure: [docs/PERFORMANCE_PAGINATION.md](docs/PERFORMANCE_PAGINATION.md)
- Public vendor sync export (`GET /api/v2/public/vendors`): [docs/PUBLIC_VENDOR_SYNC_EXPORT.md](docs/PUBLIC_VENDOR_SYNC_EXPORT.md)

## Supplier invoice payment context

- `supplier_invoices` persists `paymentType`, `paymentStatus`, `accountHead`, and `paymentHead` for draft supplier invoices.
- `POST /api/v2/supplier-invoices/from-grn` accepts the new payment fields and returns them through `SupplierInvoiceResource`.
- `QcInspectionController::index` supports `vendorId` and `grnId` filters so the supplier-invoice create form can load vendor-scoped QC records.
