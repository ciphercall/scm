# Agent Notes — SCM Production Module

## Build / run stack (Windows, from `c:\Users\ciphe\Documents\GitHub`)

```powershell
# Build and start SCM staging
powershell -ExecutionPolicy Bypass -File .\scm-deploy.ps1 -Action build
powershell -ExecutionPolicy Bypass -File .\scm-deploy.ps1 -Action up -Build
powershell -ExecutionPolicy Bypass -File .\scm-deploy.ps1 -Action migrate
```

App: `http://127.0.0.1:8090`  
Postgres (host): `127.0.0.1:5433`

## Run migrations inside Universal Docker World (bind-mount)

```powershell
powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan migrate --force
```

**Caution:** the UDW PHP container resolves `postgres` to `universal-docker-world-postgres-1`, a *different* database than the SCM staging stack. To migrate the real staging DB (`scm-staging-postgres-1`, DB `scm`), run artisan inside the baked API container or via the deploy script:

```powershell
docker exec scm-staging-api-1 php artisan migrate --force
# or
powershell -ExecutionPolicy Bypass -File .\scm-deploy.ps1 -Action migrate
```

## Two-condition stock model (September 2026)

**Invariant:** `stockCondition = 'used' <=> stockPool = 'in_custody'` for live rows, enforced by CHECK constraint `stocks_used_requires_in_custody_chk` (migration `2026_09_09_120000`).

- `used` stock is ALWAYS custody-backed — never issuable, never in the available pool. Issuable stock = `good + available` only. Every picker, FIFO query, availability read, alert, report, and view filters on the pool.
- `CustodyService::assign` drains a `good + available` row into `used + in_custody` (`custody_out`/`custody_in`). `returnQty` accepts `returnPool`: `available` → `good + available` (`return_in`), `quarantine` → `good + quarantine` (`quarantine_in`). `transferHolder` does a real return-to-good + new assignment — no metadata-only reassignment.
- Entity material issues (employee/vehicle/department/project/flock) create `used + in_custody` + custody assignment; sector issues always land `used + in_custody` + a `custodyType='sector'` assignment (`material_issues.destinationCondition` is always `used`). Vehicle custody lands in the **issuing sector** — `material_issues.vehicleId` is the external transport-API id, never resolved against `vehicles.id` (that lookup caused the Diesel Store/Transport alternation). `scm:repair-vehicle-issue-custody-sector {--apply}` re-homes already-misplaced rows, auto-queued by migration `2026_09_28_120000`. The Restock As choice has been removed from the issue form. Material returns map `good`→available, anything else→`good + quarantine`.
- `StockTransferService::receive`/`addToDestination` are implemented — partial/repeated receipts, destination `good + available`, batch/lot/serial preserved.
- `serialNo` columns exist on `material_issue_items`, `material_return_items`, `stock_ledgers` (migration `2026_09_09_100000`).
- **Per-serial registry:** `product_serials` keeps one row per `(productId, serialNo)` with status + last-known location, maintained by `ProductSerialService` alongside (not instead of) the legacy comma-separated `serialNo` columns. All stock landings (`StockService::addStock`, `StockObserver`, `StockPoolService`) and serial-document writes (QC/GRN/warranty/custody/quarantine/repair/putaway/vendor-return) feed it. `scm:backfill-product-serials {--apply|--dry-run}` normalizes legacy data — chunked, idempotent, auto-dispatched via delayed job on deploy. API: `GET /api/v2/product-serials`, `GET /api/v2/products/{id}/serials`. Frontend: "Product Serials" page under Inventory.
- `php artisan stock:reconcile-availability` resyncs `availableQty` and asserts the used⟺in_custody invariant plus custody-assignment coverage.
- `stock_ledgers.transactionType` accepts `custody_out`, `custody_in`, `issue_used_in`, `issue_reversal_out`, `issue_reversal_in`, `return_in`, `quarantine_in`, `quarantine_out` (see migration `2026_09_08_100000`).
- `view_scm_stock_sector_summary` exposes `inCustodyQty`; `view_scm_expiring_stock` exposes `stockPool`; `view_scm_stock_pressure_points` counts expiring stock from the `available` pool only. The view migrations preserve MATERIALIZED VIEW form when Phase C materialized them.
- `MaterialReturnService::accept()` drains custody assignments for every accepted line — issue-linked or direct `stockId`-based — through `drainCustodyAssignmentsForItem`. `material_return_items` carries `custodyType`/`custodyHolderId` for direct lines. See `docs/stock-management.md` (2026-09-10 direct-custody section).
- Frontend: `CurrentStockIndex` has an "In Custody" pool tab/card/column and a per-holder-type custody split (Employee/Vehicle/Department/Project/Flock/Sector); pickers pass `stockPool: 'available'` and `stockCondition: 'good'`. "Total stock" includes good + used/in-custody; the pool tab formerly labeled "Quarantine" is now "Recheck" (display-only rename — `stockPool` stays `quarantine`). See `docs/stock-management.md` (2026-09-09 section).

## Production verification checklist

After any production-output / work-order / stock/ledger change, run a scripted end-to-end check inside the API container:

1. Create a work order from a BOM with at least one raw material.
2. Ensure raw material stock exists in the source sector.
3. Submit → approve → release (funds local stock from sector).
4. Allocate → release materials (sets `WorkOrderItem.issuedQty` and `WorkOrderStock.issuedToProductionQty` in base UOM).
5. Start work order.
6. Record production output (`goodQty > 0`).
7. Expect:
   - `Stock` for raw material reduced by the BOM quantity.
   - `Stock` for finished good created in `destinationSectorId` (or `sectorId`).
   - `StockLedger` `production_in` row for the output.
   - `StockLedger` `production_out` row(s) for raw-material consumption (`stockPool = wip`, non-live balance).
   - `WorkOrderStock.consumedQty` updated in base UOM.
   - `WorkOrderItem.consumedQty` updated in operational UOM.
   - `WorkOrder.actualMaterialCost` updated.
8. Complete the work order:
   - Finalizes any un-consumed issued material.
   - Returns leftover local stock (`WorkOrderStock.quantity - consumed - returned`) to the source sector via `StockService::addStock`.
9. Reverse the output:
   - `ProductionOutput.status = reversed`.
   - Finished-goods stock removed.
   - `production_out` ledger reversed by an in-entry.
   - `WorkOrderStock.consumedQty` and `WorkOrderItem.consumedQty` decremented.
   - `WorkOrder.rejectedQty`/`reworkedQty` decremented and output capacity is restored.

## Output cap / remaining raw-material verification

1. Record output for 60 good → success.
2. Record output for 30 good + 10 reject → success (total = planned).
3. Record another output for 5 good → fails with "Output would exceed the planned quantity".
4. Reverse the second output.
5. Record output for 10 rework → success.
6. Record output for 30 reject → success (total reaches planned with good + reject + rework).
7. Complete the work order.
8. `WorkOrderLocalStockService::getLocalStockSummary` should hide raw-material lines once `consumed + returned >= required`.

## Known gotchas

- `production_outputs.baseTotalQty` is required for the cap. Migrations backfill existing rows from `quantity`, `conversionFactor`, `goodQty`, and `baseGoodQty`.
- Raw-material consumption uses a **cumulative share** (`used + this output / planned`) so multi-segment outputs consume the correct total amount, not `this output / remaining`.
- `qc_inspections.batchNo` is DB-unique. `QcService::generateBatchNo` mints `B{yy}{productId}-NNNNN` from the max numeric suffix (`withTrashed`) under a `pg_advisory_xact_lock`. Never catch a Postgres statement error mid-transaction and keep querying — a failed statement aborts the transaction (`25P02`); wrap risky writes in a nested `DB::transaction` (SAVEPOINT) before retrying, as `recordResults` does for the batchNo update.

## Key files

- `app/Services/ProductionService.php` — output, reverse, by-product, wastage.
- `app/Services/WorkOrderLocalStockService.php` — fund, top-up, issue plan, finalize/return.
- `app/Services/WorkOrderService.php` — work-order lifecycle, complete.
- `app/Models/WorkOrderStock.php` — local stock; `unusedReturnableQty()` now returns `remaining - consumed`.

## Product base price and FIFO batch costing

### Product base price auto-update

- `Product.basePrice` is maintained by `App\Observers\StockObserver` watching `Stock` `saved`/`deleted`/`restored` events.
- The price is the batch-weighted average of all active `Stock` rows for that product: `SUM(quantity * COALESCE(unitCost, 0)) / SUM(quantity)`, rounded to 2 decimals.
- It includes all sectors, pools, and conditions. When total quantity is zero the existing `basePrice` is left unchanged.
- `App\Services\ProductPricingService::recalculateBasePrice()` is the single calculation point.

### Production raw-material FIFO costing

- `WorkOrderLocalStockService::pullFromSector` now picks `Stock` rows oldest-first (`acquiredAt`, then `created_at`, then `id`).
- Each pull creates a `WorkOrderStockMovement` `in` row with:
  - `unitCost` = the source `Stock` batch unit cost.
  - `remainingQty` = pulled quantity (decremented as consumption happens).
  - `stockLedgerId` = the issue ledger for that batch.
- `ProductionService::recordRawMaterialConsumptionForOutput` consumes from the oldest `in` rows first and writes one `production_out` StockLedger row per consumed batch. The output's `totalCost` is the weighted average of those batch costs.
- `ProductionService::reverseRawMaterialConsumptionForOutput` restores the consumed quantities to the original `in` rows.
- Leftover raw material on `WorkOrderService::complete` is returned to the same source `batchNo`/`lotNo` and `unitCost`.
- `work_order_stock_movements` has `unitCost`, `remainingQty`, and `sourceMovementId` columns.

### Key files for pricing / costing

- `app/Observers/StockObserver.php`
- `app/Services/ProductPricingService.php`
- `app/Services/WorkOrderLocalStockService.php` (`pullFromSector`, `consumeFromWorkOrderStockMovements`, `returnUnused`, `restoreOnCancel`, `finalizeConsumeOnComplete`)
- `app/Services/ProductionService.php` (`recordRawMaterialConsumptionForOutput`, `reverseRawMaterialConsumptionForOutput`)
- `app/Services/WorkOrderService.php` (`complete` now accepts an optional `$userId`)
- `app/Models/WorkOrderStockMovement.php`

## Supplier invoice feature verification

```powershell
# Run migrations inside Universal Docker World (bind-mount)
powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan migrate --force

# Run supplier-invoice feature tests
powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan test --filter=SupplierInvoice

# Cache routes after changes
powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan route:cache
```

### Supplier invoice unprocessed GRN summary

`GET /api/v2/grn/unprocessed-summary?vendorId={id}&currentInvoiceId={id}`
Returns the count and PO-price value of invoice-eligible GRNs for a vendor, plus the top 5 GRNs. Used by `SupplierInvoiceForm`.

### Supplier invoice payment and QC context fields

- `supplier_invoices` has `paymentType` and `paymentStatus` columns. `paymentStatus` is independent from the workflow `status` column.
- `StoreInvoiceRequest`, `UpdateInvoiceRequest`, and `CreateInvoiceFromGrnRequest` accept `paymentType`, `paymentStatus`, `accountHead`, and `paymentHead` as optional fields.
- `SupplierInvoiceService::create`, `update`, and `createFromGrns` persist `paymentType` and `paymentStatus`.
- `SupplierInvoiceController::show` snapshot mapping and `SupplierInvoiceResource` expose `paymentType` and `paymentStatus`.
- `QcInspectionController::index` supports `vendorId` and `grnId` query filters so the supplier-invoice form can list vendor-scoped QC records and pull full details for selected-GRN QCs.

## Sales vendor payable ledger sync (September 2026)

- `VendorController::store` / `update` call `App\Services\SalesVendorLedgerSyncService` (`syncOnCreate` / `syncOnUpdate`) after commit - best-effort, never rolls back the vendor save; the JSON response carries a top-level `sales_sync` block.
- Client: `App\Services\Integration\SalesVendorLedgerClient` -> `POST {SALES_API_BASE_URL}/api/sales-to-scm/vendor-ledger[/vendorId]`. `vendorId` = `vendors.id` (sales `partyId`), `vendorName` = `display_name(vendor_code)` (the sales grid shows `Name(CODE)`), `openingBalance` = `vendors.opening_balance`. No `companyId` is sent - ledgers are not tied to any sales company (`company_id` stays NULL).
- Update 404s auto-fall back to create. `vendors.sales_ledger_id` / `sales_synced_at` track the link.
- `opening_balance` is set-once: `VendorService::updateVendor` silently keeps a non-zero stored value (editable only while 0; negatives allowed). The vendor form/modal render the field read-only when non-zero. Sales-side `SalesToScmController` accepts negative `openingBalance` (no `min:0`) and applies the opening-balance diff to `current_balance`.
- Backfill: `php artisan scm:sync-vendors-to-sales [--dry-run] [--vendor=] [--company=]`. On the server, migration `2026_09_07_010000_dispatch_vendor_sales_ledger_backfill` queues one `SyncVendorToSalesLedgerJob` per vendor during the updater's `migrate --force`, so a full backfill runs automatically after any `main` push (no .env or scheduler needed; the `queue` container processes `database` jobs).
- Env keys are passed through `scm-deploy/docker-compose.yml` and `scm_deployment/docker/docker-compose*.yml`. Env vars are optional - code-level defaults carry the production URL so the server needs no .env update; disable only via `SALES_SYNC_ENABLED=false`.
- Details: `docs/INTEGRATION_SALES_VENDOR_LEDGER.md`.

## Production output / local-stock consistency (September 2026)

- `WorkOrderLocalStockService::getLocalStockSummary` returns per-material `quantity`, `onHandQty`, `issuedToProductionQty`, `consumedQty`, `returnedQty`, `remainingUnconsumedQty`, `remainingAfterIssue`, `unusedReturnableQty`, `requiredQty`, `shortfallQty`, `remainingRequiredQty`, `uomId`, `uomName`, and `conversionFactor`. Shortfall and leftover flags are `hasShortfall` and `hasLeftover`.
- `WorkOrderLocalStockService::topUp` and `pullFromSector` convert work-order item quantities to base UOM before allocating, fund partial quantities, and sync `WorkOrderStock.issuedToProductionQty`.
- `WorkOrderService::releaseMaterials` validates total base issued quantity against locally funded stock before setting `WorkOrderItem.issuedQty`, preventing over-issue when local stock has not been allocated.
- `WorkOrderService::addItem` and `updateItem` resolve UOM/conversion factors and validate issued base quantities against local stock.
- `WorkOrderController` top-up response carries funded results and a refreshed local-stock summary; `releaseMaterials` returns 422 on over-issue.
- New work-order API routes: `POST /api/v2/work-orders/{workOrder}/byproducts` and `POST /api/v2/work-orders/{workOrder}/wastage`, wired to `ProductionService::recordByproduct` / `recordWastage` with UOM name resolution and schema-safe field mapping.
- Frontend `ProductionOutputForm` auto-funds local stock from the selected sector, shows sector available stock, highlights shortfall rows in red, caps issued quantities against local stock using UOM-aware base quantities, and shows remaining unconsumed material after output.
- Frontend `WorkOrderExecution` shows local-stock funding status, shortfall counts, red shortfall rows, and a one-click `Top up shortfall` action that funds from the work-order sector.

### Verification run (September 2026)

- SCM staging stack built and started via `scm-deploy.ps1`.
- Smoke verified: work-order local-stock summary, top-up funding, production output posting, FG/stock-ledger creation, raw-material consumption, byproduct posting, and wastage posting.

## Production output cost preview + extras visibility (September 2026)

- **Snake-case relation keys**: `ProductionOutput` serializes `work_order`/`destination_sector` (Eloquent `$snakeAttributes` default). The frontend `ProductionOutputService.normalizeRecord` now reads `record?.destinationSector || record?.destination_sector` — same pattern as `work_order`. The old bug rendered `"Destination sector #<id>"` because only the camelCase key was read.
- **`ProductionOutput::unit()`** relation added (`belongsTo Unit via uomId`) and eager-loaded on index/show/store/print along with `workOrder.items.product` + `workOrder.items.unit`, so extras (`isExtraItem`) and the output UOM label reach the frontend without extra calls.
- **`GET /api/v2/work-orders/{workOrder}/output-cost-preview`** (permission `production_output.create`) — read-only `ProductionService::previewOutputCost`. Mirrors `recordOutput` math: cumulative-share consumption per product, costed against the oldest `WorkOrderStockMovement` in-layers via `WorkOrderLocalStockService::peekFifoLayers` (no writes), plus labour and `actualOverheadCost × outputBase/plannedBase`. Verified parity: preview total/unit equals the posted `totalCost`/`unitCost` when the same payload is submitted.
- **Extra material items** — `POST /work-orders/{id}/items` (`extraItemReason` required) creates `WorkOrderItem(isExtraItem=1)` + a `WorkOrderStock` row; fund it via top-up (sector pull creates `in` FIFO layers at batch `unitCost`). Consumption at output posting + `production_out` ledger rows behave identically to BOM lines (verified end-to-end: add → top-up → post → consume → reverse restores `consumedQty`).
- **Frontend** — `ProductionOutputForm` is sector-first (WO dropdown disabled + filtered until a sector is picked; sector change clears WO + local-stock state), shows the selected extra product's sector `available` stock beside the "Add extra material item" title, and shows a live unit-cost card (instant estimate refined by the preview endpoint). Index/details render extras as amber pills/tables and show `unitCost`/`totalCost` per `uom`. `WorkOrderService.normalizeRecord` exposes adaptive `unitCost` (`totalActualCost/completedQty` actual, else `totalEstimatedCost/bom.outputQty` estimated) + `unitCostBasis`. All remaining native `<select>` in the production module (work-order index filters, work-order form, BOM form) are now `ScmSearchableSelect`/`ScmAsyncProductSelect`.

## Date-only field handling (September 2026)

- Date-only attributes (e.g., `requiredDate`, `grnDate`, `invoiceDate`, `dueDate`, `prDate`, `quotationDate`) use `DateOnlyCast::class` on Eloquent models. They are stored and serialized as raw `YYYY-MM-DD` strings.
- The application timezone is `Asia/Dhaka` in `config/app.php`.
- API resources and model arrays must return these fields as `YYYY-MM-DD`; do not let Carbon cast them to timezone-sensitive instants.
- Keep `createdAt`, `recordedAt`, `verifiedAt`, `adjustedAt`, `stockPostedAt`, etc. as `datetime` casts.
- Frontend helpers are in `frontend/src/utils/dateOnly.js` and are covered by `tests/unit/dateOnly.test.mjs`.


## Quarantine source display names (September 2026)

- `App\Services\QuarantineSourceDisplayResolver` sets `sourceDisplayName` on quarantine index/show/print responses: `Product`/`Stock` sources → `{productName} · {productId sku}`, `Vehicle` sources → real plate (own name → sibling by `externalTransportId` → cached transport active list), other entities → model name only when the stored reference is opaque. Render `sourceDisplayName` with `sourceReference` as fallback.
- `php artisan scm:repair-transport-vehicle-names {--dry-run}` repairs `vehicles` rows holding `TRANSPORT-{id}` / `{id} — {plate}` names from the live transport list and refreshes `quarantine_entries.sourceReference`. `TransportVehicleEnsureService` no longer overwrites real names with the `TRANSPORT-{id}` fallback. On deploy, migration `2026_09_15_130000_dispatch_transport_vehicle_name_repair` queues `RepairTransportVehicleNamesJob` (delayed dispatch), so the server repairs itself during the updater's `migrate --force`.
