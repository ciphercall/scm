# SCM Stock Management Enhancement

This document describes the stock pool model, custody sub-ledger, sector policies, and related APIs introduced in the June 2026 enhancement.

## 2026-10-07 — Serial assignment to entity-held stock lines

- **Holder linkage on the serial master.** `inventory_serials` gained `holderType`, `holderId` and `custodyAssignmentId` (migration `2026_10_07_100000`); the lifecycle ledger `inventory_serials_transactions` gained `fromHolderType` / `fromHolderId` / `toHolderType` / `toHolderId`. Until now several services wrote holder fields that had no columns and were silently dropped — migration `2026_10_07_100100` rebuilds holders for issued/`in_use` serials from their material-issue lineage (employee/vehicle/department/project/flock columns) and links them to unambiguous active custody assignments (best effort, chunked).
- **Assignment workspace API** (`InventorySerialAssignmentController`, under `/api/v2/inventory-serials/`): `assignable-products` (serial-tracked products with entity-held stock in a sector, with line/item/serialised counters), `stock-lines` (active custody lines **plus uncovered `used + in_custody` sector leftovers**, holder names resolved, per-line serial counters), `stock-lines/{line}/items` (per-item slots: locked rows for already-assigned serials, empty rows for the rest), `stock-lines/{line}/assign` (attaches serial numbers with optional index-aligned barcodes).
- **Ownership rules on assign.** A typed serial that already exists for the same product in `in_stock`/`returned` (same sector, or no sector) is **linked** to the holder (`status → issued`, custody link + ledger row); a serial already held by the same holder is an idempotent skip; a serial held by a different holder, another product, another sector, or in a non-reusable status is rejected with a readable 422. *(Superseded 2026-10-14 — see Serial versioning: existing serials are now versioned, not linked or rejected.)* Unknown serials are registered new. Writes are transactional with a per company+product advisory lock; capacity is `floor(assignedQty − returnedQty)` minus already-assigned serials, and fractional balances report `fractional: true` (only whole items are serialisable).
- **Three-way serial consistency.** Every assignment writes an `inventory_serials_transactions` row (`transactionType = custody_assign`; `referenceType = stock_custody` with the assignment id — or `stock` with the stock-row id for sector leftovers), keeps the legacy comma-separated blobs on the custody assignment and the backing `used + in_custody` stock row in step, and upserts `product_serials` with status `in_custody`.
- **Index/summary support.** `GET /api/v2/inventory-serials` accepts `per_page` and returns `meta` + `summary` (`total`, `inStock`, `withEntities`, `warrantyExpiring30d`); `InventorySerialResource` exposes `holderType` / `holderId` / `custodyAssignmentId`; `UpdateInventorySerialRequest` accepts holder changes. `GET /api/v2/inventory-serials/available` is live again (stock-issue serial picker).
- **Frontend.** `/inventory-serial-create` is the new assignment workspace (sector → product → entity stock line → per-item serial grid with paste/Enter flows and optional barcodes); `/inventory-serials` is a server-paged register with holder/status/product/sector filters and holder names; the serial transactions ledger shows from/to holders on `custody_assign` rows.

## 2026-10-14 — Serial versioning (duplicate resolution)

- **Taken serials are renamed, never rejected or reused.** Serial numbers are globally unique per company (`UNIQUE(companyId, serial_no)` includes soft-deleted rows), so every registration path — manual store (single + bulk), the entity assignment workspace, source-document assignment (receive/issue/transfer), stock-issue lines, and QC serial capture (`recordResults`, bulk chunk create) — now resolves an already-registered serial to the next free versioned variant (`SN-1` → `SN-1_v2`, `SN-1_v3`, …) via `App\Services\SerialVersionResolver`. Matching is case-insensitive; a serial's own entry in the submitted/reserved list is exempt exactly (case-sensitive), and soft-deleted rows count as taken.
- **Resolution reporting.** Responses carry the `submitted → assigned` mappings so the UI can tell the user what was actually stored: top-level `resolutions` sibling on `POST /api/v2/inventory-serials` (store), `POST /api/v2/inventory-serials/assign` (source documents) and the QC bulk chunk create; `data.resolutions` on QC `record-results` and the stock-line assign; the material-issue create/update/item responses report them inside `data`.
- **Pre-save duplicate check.** `POST /api/v2/inventory-serials/resolve-duplicates` (`{ productId, serials[], reserved? }`; company derived from product/user) performs the same resolution without creating anything — the QC form, stock issue and assignment grid call it on blur to flag duplicates and rewrite the input to the versioned serial.
- **Own-serial idempotency.** A stock-issue line re-saved with the serials it already names keeps them as-is (no re-versioning); the assignment workspace only skips a serial that is already held by the exact same holder. Everything else — held by another holder, in stock, another sector/product, or soft-deleted — versions.

## 2026-10 (post-plan) — Employee return and all-issue-type verification

- **Employee return identity fix.** `EmployeeSyncService::fetchGroupedBySector()` now includes the local SCM `employees.id` (as `id`) and `emp_id` (as `emp_id`) alongside the upstream HRM `employeeId`. The Material Return create form, Current Stock employee filter, Used Stock Details employee filter and GRN unload-by-employee dropdown all use the local id, so employee returns match the custody assignments and issue records that store `employeeId` as the local `employees.id`.
- **"Others" removed from Material Return.** The Material Return create form now requires one of the six entity issue types (Department, Project, Employee, Flock, Vehicle, Sector); the non-entity "Others" option is no longer selectable.
- **End-to-end verification script.** `scripts/verify-material-return-all-types.php` issues and returns stock for each supported issue type in a rolled-back transaction, asserting custody products, source-stock restoration, used-row drawdown, ledger entries, and issue returned-quantity updates.

## 2026-09-10 — Material Return custody-based product dropdown

- **Issue-specific product options now mirror Current Stock custody.** The Material Return create form's product dropdown for a selected `Issue Type` (Department, Project, Employee, Flock, Vehicle, or Sector) is built from active `stock_custody_assignments` rather than from completed `material_issues` only. This means every product that has an active custody balance of that type in the selected sector appears, even if the underlying issue is still `issued`/`partially_issued` or has no matching issue record at all.
- `GET /api/v2/material-returns/custody-products?sectorId={id}&issueType={type}&issueTypeValueId={id}` returns one row per physical stock row with an active, type-matched custody balance. The response includes `stockId`, `productId`, `productName`, `sku`, `qty`, `stockQuantity`, `uom`, `uomId`, and batch/lot/serial. The `qty` is clamped to `LEAST(assignment-balance, physical-stock-quantity)` so a stale over-stated assignment can never offer more units than are actually in custody. `issueTypeValueId` is optional and narrows the filter to a specific department/project/employee/flock/vehicle.
- **Employee mapping** treats legacy `user`/`custody` custody types as employee assignments, matching the Current Stock used-by-recipient split.
- **Sector mode uses a multi-select product picker.** The user can select one or more custody stock rows in Step 2; each selected row generates a direct `stockId`-based return line in Step 4 with `custodyType` and `custodyHolderId` persisted on the item. This lets one material return contain multiple products returned against the same sector.
- Direct `stockId`-based return lines render in Step 4 with Returned Qty, Condition, UOM, and Line Note. Price-related inputs (Unit Cost and Est. value) have been removed from the return form; the backend resolves cost from issue/stock data.
- When the selected product has one or more matching issues, the Issue Reference list loads those issues and the return can still be issue-linked (`issueItemId`). When no matching issue exists, the form creates a direct `stockId`-based return line (`issueIds: []`) and restocks as `good + available` on acceptance.
- The `material-issues` index now accepts `issueTypeId` and a comma-separated/array `statuses` filter so the frontend can locate the original sector-to-sector issues (where used stock lives in the destination `issueTypeId`) and include `issued`/`partially_issued`/`completed` records without being limited to `completed`.

## 2026-09-10 — Material Return "Others" (deprecated)

> **The "Others" issue type has been removed from the Material Return create form.** Under the two-condition model, `used` stock is always custody-backed by an entity assignment (employee, department, project, flock, vehicle or sector; legacy `user`/`custody` are treated as employee). There is no longer a separate non-entity used stock path.

- `GET /api/v2/material-returns/unassigned-items` still exists for backward compatibility but is no longer exposed in the UI; it returns `used + in_custody` stock without an active entity assignment. In a properly reconciled system this should be empty.
- **Current Stock used filter** now treats `Used (Custody)` as the `In Custody` pool. `GET /api/v2/stock/current-snapshot?stockCondition=used` (or `?stockPool=in_custody`) returns only `used + in_custody` rows. Each in-custody row reports `qty` as the used quantity, `inCustodyQty` as the same quantity, and `availableQty` as `0` so it is not mistaken for issuable stock.

## 2026-09-10 — Direct custody return correctness (stock/assignment drain)

- **Accepted direct returns now drain custody assignments.** Previously, `MaterialReturnService::accept()` only updated `stock_custody_assignments.returnedQty` when a line was linked to a `material_issue_items` row via `issueItemId`. Direct `stockId`-based returns (e.g., sector custody and "Others" returns) reduced the physical `stocks.quantity` but left the custody assignment balance unchanged, so Current Stock's "In Custody" stayed stale while "Total Used" fell to zero.
- `MaterialReturnService::drainCustodyAssignmentsForItem` now runs for every accepted line, whether issue-linked or direct. It drains the matching `stock_custody_assignments` rows using `CustodyService::returnQty` with `skipStockCredit=true`, updates status to `partially_returned` or `returned`, and is idempotent through the `material_return:{id}:item:{id}:restock` ledger source key.
- `MaterialReturnService::validateLineQty` now caps direct custody lines at the outstanding custody balance for the resolved stock row (instead of a simple stock-quantity check), so users cannot return more than the assignment covers.
- `material_return_items` gained `custodyType` and `custodyHolderId` columns (migration `2026_09_10_110000`) so the line can carry the exact assignment bucket for multi-holder stock rows.
- Migration `2026_09_10_110100` repairs any over-stated assignments on `in_custody` stock rows where `SUM(active assignment balances)` exceeds the physical `quantity`; the excess is written off as returned and fully-covered assignments are marked `returned`.

## 2026-09-08 (PM) — Sector-issue restock condition + strict used-source ban

- **Sector issues always restock as `used`.** `material_issues.destinationCondition` is always `used` for `issueType = 'sector'` (default `used`; migrations `2026_09_08_150000` and `2026_09_08_155555`). The stock lands in `used + in_custody` in the destination sector and creates a `custodyType = 'sector'` custody assignment (`custodyHolderId` = destination `issueTypeId`), so the quantity shows on used-stock-details under issue type `sector` and in the Current Stock "In Custody" pool. Exposed by `MaterialIssueResource`; accepted by `StoreMaterialIssueRequest`/`UpdateMaterialIssueRequest`; normalized to `null` for non-sector issue types.
- **Used stock can never be an issue source until returned as good.** Auto-FIFO (`addItemAutoFifo` / `conditionQuery`) no longer accepts `stockCondition = 'any'` — sources are always `good + available`, matching `StoreMaterialIssueItemRequest` (`in:good`) and `resolveStockForItem`. The issue-form source picker only offers `good` rows.
- **Non-sector issues must resolve a custody holder.** `createUsedStockForIssueItem` now throws a `ValidationException` when an entity issue has no resolvable holder instead of silently restocking `good + available` in the same sector (a net-zero move).
- **Issue reversal only moves the still-outstanding quantity.** `reverseItem` subtracts the assignment's already-`returnedQty` before drawing down the used row and restoring the source — reversing after a partial/full return no longer crashes (`Insufficient available stock`) or double-credits the source. Custody close on reversal now uses operational units (matching `assignedQty`/`returnedQty`).
- **Bugfix:** `update()` no longer overwrites the source `sectorId` with `issueTypeId` for sector issues.
- **Verification:** `scripts/verify-material-issue-stock-flow.php` runs a transaction-scoped (rolled back) end-to-end check per issue type — stock move, custody assignment, ledger pair (`issue` + `issue_used_in`), used-stock-details visibility, reissue ban, return-to-good reissue, and reversal.

## 2026-09-09 — Two-condition model: `used` IS custody

Client requirements changed: there are only two item conditions — `good` and `used` — and **`used` always means "in custody"**. The enforced invariant is:

```
stockCondition = 'used'  <=>  stockPool = 'in_custody'   (live rows only)
```

Enforced at the database level by the `stocks_used_requires_in_custody_chk` CHECK constraint (migration `2026_09_09_120000`), on both `stocks_good`/`stocks_used` partitions.

- **Issuable stock** = `good + available` only. Every picker, FIFO query, availability read, alert, report, and view filters on `stockPool = 'available'`; `used` rows never appear in the available pool.
- **`used + in_custody`** = stock currently held by a custody assignment (employee/vehicle/department/project/flock/sector; legacy `user`/`custody` display as employee).
- **Custody returns** come back as `good`: `CustodyService::returnQty` accepts `returnPool` — `available` (default, restock as `good + available`, ledger `custody_out` + `return_in`) or `quarantine` (damaged/unusable returns → `good + quarantine`, ledger `custody_out` + `quarantine_in`).
- **Holder transfer** (`CustodyService::transferHolder`) is a real two-step move — return the original assignment to `good + available`, then assign that qty to the new holder (new `used + in_custody` row + new assignment). No metadata-only reassignment.
- **Entity issues** (employee/vehicle/department/project/flock) create `used + in_custody` + a custody assignment. **Sector issues** always land `used + in_custody` in the destination sector with a `custodyType = 'sector'` assignment (see the 2026-09-08 PM section).
- **Material returns** map inspection condition to pool: `good` → `good + available`; `damaged`/`expired`/`needs_repair`/anything else → `good + quarantine`. The used/custody backing row is reduced (`custody_out` for `in_custody`, `issue_reversal_out` for legacy rows).
- **Serial tracking**: `serialNo` columns added to `material_issue_items`, `material_return_items`, `stock_ledgers` (migration `2026_09_09_100000`, backfilled from linked stock rows). Batch/lot/serial follow stock through issue, custody, transfer, and return.
- **Per-serial registry** (`product_serials`, migration `2026_09_29_100000`): every serialNo string still persists as a comma-separated blob on the legacy columns, but each flow additionally explodes it into one row per serial keyed `UNIQUE(productId, serialNo)` via `App\Services\ProductSerialService`. `stockId`/`stockCondition` are plain columns — no hard FK to the partitioned `stocks` table. Statuses mirror the stock pools (`in_stock`, `in_custody`, `quarantine`, `in_repair`, `warranty_hold`, `qc_failed`, `wip`) plus terminal/documented states (`vendor_returned`, `scrapped`, `sold`, `disposed`, `unknown`). Write coverage: `StockService::addStock`, `StockObserver::saved`, `StockPoolService` (`findOrCreatePoolRow` on create, `transferPool`, `addToPool`, `addToAvailablePool`), QC chunk logs + GRN items (`QcService`, `GrnService`), warranties, custody assignments, quarantine/repair/putaway lines, sector stock imports, and terminal transitions on vendor-return deduction and claim resolution. Legacy data is normalized by `scm:backfill-product-serials {--apply|--dry-run}` — a chunked, idempotent, four-pass command (discovery → stocks → active custody → terminal documents) auto-dispatched on deploy by migration `2026_09_29_100100` via `BackfillProductSerialsJob` (5-minute delayed dispatch so the queue worker restarts first). Read API: `GET /api/v2/product-serials` and `GET /api/v2/products/{product}/serials`; frontend page `ProductSerialIndex` ("Product Serials" under Inventory).
- **Transfers**: dispatch draws `good + available` only (`requestedStockCondition` accepts `good` only); `StockTransferService::receive`/`addToDestination` are fully implemented — partial + repeated receipts, destination rows land `good + available` preserving batch/lot/serial/expiry/UOM/cost, idempotent `transfer_in` ledger legs keyed by source.
- **Stock receives** (`StockReceiveService::approve`) land destination rows `good + available` too: a transfer item may still carry `stockCondition = 'used'` (pre-invariant dispatches synced from the source row by the partitioning trigger) — the condition is normalized to `good` on receipt rather than violating `used <=> in_custody`. `StockService::getOrCreateStock` and `StockPoolService::addToAvailablePool` reject `used` + non-`in_custody` combos with a ValidationException instead of surfacing SQLSTATE 23514.
- **Quarantine/repair/warranty/wastage** release-to-available paths all normalize to `good`; `stock_used` is no longer a quarantine source.
- **Sector stock imports**: `used_qty` becomes `used + in_custody` + a `custodyType = sector` assignment (replace/set semantics, not additive).
- **Migrations**: `2026_09_09_110000` converges all live `used + available` (and `used` in hold pools) into `in_custody`/`good`, creates sector custody assignments for uncovered quantities (passes A–D, chunked to avoid PostgreSQL shared-lock exhaustion); `2026_09_09_120000` adds the CHECK constraint; `2026_09_09_130000` rebuilds the stock summary/custody views for the new model.
- **`php artisan stock:reconcile-availability`** additionally asserts: every active custody assignment points at an `in_custody` row, every `used` row is `in_custody`, every `in_custody` row is `used`, and `in_custody` quantities are fully covered by active assignments.
- **Frontend**: shared constants in `src/constant/stockDomain.js`; `StockService.getCurrentSnapshot` defaults to `good + available`; custody-return UI offers an available/quarantine `returnPool` choice; used quantities are labeled "Used (Custody)" and split by holder type (Employee/Vehicle/Department/Project/Flock/Sector).

### Superseded: 2026-09-08 — In-custody stock pool

Custody-backed stock is held in a dedicated `in_custody` pool:

- `Stock::POOL_IN_CUSTODY = 'in_custody'`; custody rows are written as `stockPool = in_custody`, `stockCondition = used`, `status = reserved`.
- Physical `quantity` / `totalValue` still include custody rows (they remain on the books); `availableQty`-driven views, pickers, reports and alerts exclude them.
- `CustodyService::assign` deducts from a `good` **available** row and parks the qty in a `used + in_custody` row (`custody_out` / `custody_in` ledger types). `hybridSectorUsed` is accepted but no longer changes behavior.
- Issue `cancel` is rejected once any item has `issuedQty > 0` — use `reverse`.
- Migration `2026_09_08_110000_migrate_custody_stock_to_in_custody_pool` backfills active custody balances into `in_custody` rows and repoints `stock_custody_assignments.stockId`.
- `view_scm_stock_sector_summary` exposes `inCustodyQty`; `view_scm_expiring_stock` exposes `stockPool`; `view_scm_stock_pressure_points` counts expiring stock from the `available` pool only. All three preserve MATERIALIZED VIEW form when Phase C materialized them.
- Frontend: `CurrentStockIndex` shows an "In Custody" pool tab, summary card, and per-product/batch custody column; pickers (issue, transfer, receive, work-order, cycle-count, reservation, adjustment) request `stockPool = 'available'`.

## Stock dimensions

Each row in `stocks` is identified by:

- **Location:** `sectorId`
- **Pool (`stockPool`):** `available`, `in_custody`, `quarantine`, `in_repair`, `warranty_hold`, `qc_failed`
- **Condition (`stockCondition`):** `good`, `used`

Unique key: `(productId, sectorId, batchNo, lotNo, stockCondition, stockPool)`

### Pool meanings

| Pool | Purpose |
|------|---------|
| `available` | Issuable stock (`good` condition only) |
| `in_custody` | Assigned to an employee/vehicle/entity — on the books but never issuable (always `used`) |
| `quarantine` | Items under quarantine review |
| `in_repair` | Items with active repair orders |
| `warranty_hold` | Items tied to open warranty claims |
| `qc_failed` | QC failed quantities isolated from issuable stock (see `BACKEND_QC_FAILED_ITEMS.md`) |

### Condition meanings

| Condition | Meaning |
|-----------|---------|
| `good` | Ordinary warehouse stock — the only condition that can sit in `available`, `quarantine`, `in_repair`, `warranty_hold`, or `qc_failed` |
| `used` | Always custody-backed — every live `used` row is `in_custody` and covered by a `stock_custody_assignments` row (enforced by CHECK constraint) |

## Valuation and depreciation

Products may set `monthlyDepreciationPercent` (0–100) when `isAsset = true`.

Stock rows track:

- `acquiredAt` — first inbound date
- `originalUnitCost` — frozen at acquisition
- `bookValue` — depreciated value

Formula:

```
bookValue = originalUnitCost × (1 - monthlyDepreciationPercent/100) ^ monthsElapsed
```

Scheduled job: `php artisan stock:apply-monthly-depreciation` (daily at 02:00).

## Stock pool transfers

`StockPoolService::transferPool()` moves quantity between pools while preserving cost/book value and writing ledger `transfer_out` / `transfer_in` entries.

Integrated flows:

- **Quarantine submit** → `available` → `quarantine`
- **Repair start** → `quarantine` → `in_repair`
- **Repair return** → `in_repair` → `available` + `good` (destination sector chosen at return: source sector or main inventory)
- **Quarantine return** → `quarantine` → `available` (same destination choice; cross-sector uses `transfer_out` + `return_in`)
- **Warranty claim release** → `warranty_hold` → `available` (complete/reject/cancel; same destination choice)
- **Warranty claim submit** → `available` → `warranty_hold`
- **Warranty claim close/reject/cancel** → release to `available`
- **Wastage approve** → deduct + ledger `wastage`
  - Manual wastage: deducts **available** sector pool
  - Quarantine-sourced wastage (`referenceType = QuarantineEntry`): deducts **quarantine** pool (same company/sector/product, prefer matching batch)
- **Wastage return-to-stock** → partial restore + ledger `wastage_reversal`

## Custody sub-ledger

Table: `stock_custody_assignments`

- `custodyType`: `user` (legacy, displays as employee) | `vehicle` | `employee` | `department` | `project` | `flock` | `sector`
- Balance = `assignedQty - returnedQty`
- **Assign with deduction (default):** deduct qty from a `good` **available** row (good-only — `used` stock is never a source) and park it in a `used + in_custody` row; the custody assignment points at the in-custody row. Open custody is therefore **excluded from available stock** — `usedQty` on sector overview counts all `used` rows, which by invariant equal `in_custody`.
- **Return:** `returnQty` accepts `returnPool` — `available` → `good + available` (`custody_out` + `return_in`); `quarantine` → `good + quarantine` (`custody_out` + `quarantine_in`). Returned stock is always `good`.
- **Holder transfer:** `transferHolder` returns the original assignment to `good + available` then creates a new assignment (and `used + in_custody` row) for the new holder. There is no metadata-only reassignment.
- **Record unrecorded entity stock** (`CustodyService::recordUnrecordedEntityStock` / `POST /api/v2/quarantine-entities/record-stock`): add a `used + in_custody` row (default `unitCost=0`) then custody with `skipStockDeduction` — **no available deduction**. Used when the entity already held the item but it was never booked.
- Material issue employee complete records custody without a second deduction (`skipStockDeduction`) where wired.

## Stage A sector access

Non-admin users only see and mutate stock for sectors in `user_manages_sectors`. Empty list filters clamp to that set; show/print/write of a foreign-sector document returns 403. Transfers and receives match if **from or to** is managed. Transfer index `toSectorId` and receive index `fromSectorId` may be any sector; the other side stays Stage A. Product-request creates assert destination; quarantine creates assert source (quarantine destination may be any sector). Repair orders match return sector **or** linked quarantine origin/dest. Scrap sales clamp through the quarantine entry; wastage clamps `sectorId`. Vehicles index/selector clamp to managed `sectorId`. Admin / Super Admin are unrestricted. Details: `ACCESS_CONTROL.md`.

## Sector stock policies / stock alert configuration

Table: `sector_stock_policies` — normalized one row per `(sectorId, productId)` with `minQty`, `maxQty`, `reorderLevel`, `safetyStock`, `isActive`.

**Do not store sector thresholds as JSON on the product.** Indexed row lookups are used for Settings CRUD, GRN/transfer missing-config checks, and alert generation.

Effective thresholds for alert generation (`StockAlertService`):

- Low stock: `COALESCE(active policy.reorderLevel, active policy.minQty, products.reorderLevel)`
- Overstock: `COALESCE(active policy.maxQty, products.maxQuantity)` (evaluated per product+sector)

### Configuration vs runtime alerts

| Store | Purpose |
|-------|---------|
| `sector_stock_policies` | **Configuration** — min/max/status per product+sector (Settings → Stock Alert Configuration) |
| `stock_alerts` | **Runtime events** — generated low_stock / overstock / expiry rows with snooze/ack/resolve (Inventory → Stock Alerts) |

### Stock alert configuration APIs

Permissions: `sector_stock.read` / `sector_stock.update` (same as sector stock policies).

```
GET    /api/v2/stock-alert-configurations
GET    /api/v2/stock-alert-configurations/summary
POST   /api/v2/stock-alert-configurations/check   { sectorId, productIds[] } → { configured[], missing[] }
POST   /api/v2/stock-alert-configurations
GET    /api/v2/stock-alert-configurations/{id}
PUT    /api/v2/stock-alert-configurations/{id}
DELETE /api/v2/stock-alert-configurations/{id}     # deactivates (isActive=false); does not hard-delete
```

`StockAlertConfigurationService` eager-loads `company:id,nameEn,nameBn` (not `name` — `companies` has no `name` column). Incorrect `company:id,name` caused SQLSTATE 42703 on GRN/transfer “Configure stock alert” save after create (July 2026).

Existing sector-scoped policy routes remain:

```
GET/POST /api/v2/sector-stock/{sector}/policies
PUT      /api/v2/sector-stock/policies/{policy}
```

Listing indexes: `(companyId, isActive)`, `(productId)`.

## Stock ledger running balance

`stock_ledgers.balanceQty` is the running total of **issuable/live stock** (`stockPool=available`) for each product/sector. Movements in non-issuable pools (for example `qc_failed`, `quarantine`) still appear in the ledger with IN/OUT quantities for audit, but do not change `balanceQty`.

Recalculate after upgrading ledger logic on existing data:

```bash
php artisan stock-ledger:recalculate-balances
```

See [BACKEND_QC_FAILED_ITEMS.md](./BACKEND_QC_FAILED_ITEMS.md) for QC-specific ledger types.

## Material issue → used stock

When a material issue is posted (`POST /api/v2/material-issues/{id}/issue`):

1. The source `good + available` stock is reduced by the issued base quantity. Source stock is always `good` — `used` rows are custody-backed and rejected as issue sources (`StoreMaterialIssueItemRequest` validates `stockCondition: in:good`).
2. A `stocks` row is created/merged for the destination; condition and pool depend on the target:
   - `issueType = sector` → `used + in_custody` in the destination sector (destinationCondition is always `used`).
   - `project` / `flock` → `used + in_custody` in the entity's `sectorId` (falling back to the source sector).
   - `employee` / `department` / `vehicle` → `used + in_custody` in the **issuing sector** — `material_issues.vehicleId` stores the external transport-API id and is never resolved against local `vehicles.id` (that legacy lookup parked custody in whatever unrelated vehicle row collided on the PK, flipping diesel issues to "Transport (Farm)"). Excluded from available stock until returned; the `custodyType`/`custodyHolderId` assignment preserves the holder identity.
3. `material_issue_items.usedStockId` is set to the destination row (the `in_custody` row for entity issues). `stockCondition`, `batchNo`, `lotNo`, and `serialNo` are persisted on the item.
4. `stock_ledger` writes `issue`/`custody_out` (out from source) and `issue_used_in`/`custody_in` (in to destination) rows.
5. A `stock_custody_assignments` row is created for the sub-entity (`employee` / `vehicle` / `department` / `project` / `flock`) where applicable, pointing at the `in_custody` row.

Backfill migration `2026_09_06_140100_backfill_used_stock_from_material_issues` runs automatically on deploy and creates used-stock rows + custody records for existing `issued`, `partially_issued`, and `completed` material issues. It is idempotent and uses the same rules as new issues.

### Historical correction (2026-11)

Vehicle issues created before the issuing-sector rule could park their `used + in_custody` stock row, `issue_used_in` ledger leg, and custody assignment in a foreign sector (`material_issues.vehicleId` is the external transport id and was resolved against local `vehicles.id`). Migration `2026_11_02_120000_repair_vehicle_issue_used_in_sector_attribution` re-homes those rows to the issuing sector during `migrate --force`, reusing `scm:repair-vehicle-issue-custody-sector` (idempotent), then replays the running balances for the affected product/sector pairs.

The repair also covers soft-deleted issues. Rows whose wrong-sector quantity has already been drained cannot be moved: their ledger sector is corrected, the live custody assignment is left consistent (sector and stock row together), and the command reports it. Return/reversal legs (`custody_out`, `return_in`, `issue_reversal_out`) whose sector cannot be reconstructed are listed for manual review (up to 20) on the repair run; the command never rewrites them. Failures are logged under `[issue-used-in-sector-repair]`; if a deploy aborts mid-run, re-run `php artisan scm:repair-vehicle-issue-custody-sector --apply`, then replay balances with `php artisan stock-ledger:recalculate-balances`.

## Material issue reversal

`POST /api/v2/material-issues/{id}/reverse` (permission: `stock_issue.update`)

Allowed for issues with status `issued`, `partially_issued`, or `completed` and at least one item that is not fully reversed.

For each reversible item:

1. The used-stock row (the `in_custody` row for entity issues) is reduced by the issued quantity (`issue_reversal_out` / `custody_out`).
2. The original source stock is restored as `good + available` (`issue_reversal_in`).
3. Any active or partially-returned custody assignment tied to the issue is closed (marked `returned` / `partially_returned`).
4. The item gets `reversedQty`, `reversedAt`, `reversedBy`, and `status = reversed`.

The issue status becomes `reversed` (all items fully reversed) or `partially_reversed` (partial reversal). The issue itself records `reversedAt`, `reversedBy`, and `reversalReason`.

## API reference

### Current snapshot

```
GET /api/v2/stock/current-snapshot?stockPool=available&stockCondition=good
```

Params: `stockPool` (`available`|`in_custody`|`quarantine`|`in_repair`|`warranty_hold`|`all`), `stockCondition` (`good`|`used`|`all`). Issuable pickers should pass `stockPool=available` (which under the invariant is always `good`). Additional recipient filters: `employeeId`, `vehicleId`, `departmentId`, `projectId`, `flockId`. When any of these is supplied — or when the caller requests the by-recipient rollup — the response switches to recipient mode (`mode: "recipient"`) and returns one row per product/custody-holder showing the custody quantity held by that holder.

Recipient mode is computed **from active/partially-returned `stock_custody_assignments`** (joined to `stocks`, `stockCondition = 'used'`), not from historical issue ledgers — so it reflects who currently holds the stock, including `flock` and `sector` custody types. Legacy `user`/`custody` types are folded into employee.

Each snapshot row also includes a per-product used-by-recipient split:

- `employeeUsedQty` — custody balance (`assignedQty - returnedQty`) for `employee`/`user`/`custody` types
- `vehicleUsedQty`, `departmentUsedQty`, `projectUsedQty`, `flockUsedQty` — same for their custody types
- `sectorUsedQty` — custody balance for `sector`-type assignments (e.g. imported sector custody)

These values are computed from active custody assignments scoped to the same `companyId` and effective sectors as the main snapshot. The dimensions are summed independently. They are returned per row but are product-level values.

### Stock list (row-level picker)

```
GET /api/v2/stock?sectorId={id}&stockPool=available&stockCondition=good&availablePoolOnly=1
```

Use this endpoint (not `current-snapshot`) when the UI must bind a specific `stocks.id` — for example the quarantine create `stock_good` source (`stock_used` is no longer offered — `used` stock is custody-backed). Additional index filters: `stockPool`, `stockCondition`, `availablePoolOnly` (`availableQty > 0` and `stockPool=available`). `StockResource` exposes flat `productId`, `sectorId`, `batchNo`, `lotNo`, `availableQty`, `stockPool`, and `stockCondition`.

### Wastage return

```
POST /api/v2/wastages/{id}/return-to-stock
GET  /api/v2/wastages/{id}/return-history
```

### Custody

```
GET  /api/v2/stock-custody?custodyType=user&holderId={id}&productId={id}&sectorId={id}
POST /api/v2/stock-custody/assign
POST /api/v2/stock-custody/{id}/return    # body: { returnQty, returnSectorId?, returnPool? } — returnPool: available|quarantine
POST /api/v2/quarantine-entities/ensure
GET  /api/v2/quarantine-entities/custody?source=vehicle&holderId={id}&sectorId={id}&productId={id}
POST /api/v2/quarantine-entities/record-stock
```

### Serial assignment (entity-held stock)

```
GET  /api/v2/inventory-serials/assignable-products?sectorId={id}&search=
GET  /api/v2/inventory-serials/stock-lines?productId={id}&sectorId={id}&search=
GET  /api/v2/inventory-serials/stock-lines/{line}/items?lineType=custody|sector_stock
POST /api/v2/inventory-serials/stock-lines/{line}/assign
     body: { lineType, serial_numbers: [...], barcodes: [...] }   # barcodes index-aligned, optional
POST /api/v2/inventory-serials/resolve-duplicates
     body: { productId, serials: [...], reserved?: [...] }   # dry-run versioning check — { data: { resolutions: [{ submitted, assigned }] } }
GET  /api/v2/inventory-serials/available?productId={id}&sectorId={id}&itemId=
```

Read routes require `inventory_serial.read`; the assign route requires `inventory_serial.create`. "Lines" cover active/partially-returned `stock_custody_assignments` plus uncovered `used + in_custody` sector leftovers (`lineType: custody | sector_stock`). Already-recorded serials come back locked with `source: linked | matched | legacy`; `items` also reports `fractional` and `countMismatch` flags. Assign no longer re-links an existing serial: a serial already registered anywhere in the company gets a versioned variant (see the 2026-10-14 section), only a serial already held by the exact same holder is skipped, and the response reports `resolutions`. Assign writes ledger + blobs + `product_serials` atomically.

### Material issues

```
POST /api/v2/material-issues
POST /api/v2/material-issues/{id}/items
POST /api/v2/material-issues/{id}/submit
POST /api/v2/material-issues/{id}/approve
POST /api/v2/material-issues/{id}/issue
POST /api/v2/material-issues/{id}/reverse   # body: { reason? }
```

The issue endpoint creates used stock and custody; the reverse endpoint undoes it. `MaterialIssueResource` / `MaterialIssueItemResource` expose `usedStockId`, `reversedQty`, `reversedAt`, `reversedBy`, and `reversalReason`.

### Sector stock

```
GET  /api/v2/sector-stock/{sectorId}/overview
GET  /api/v2/sector-stock/{sectorId}/products
GET  /api/v2/sector-stock/{sectorId}/policies
POST /api/v2/sector-stock/{sectorId}/policies
```

### Vehicles

```
GET  /api/v2/vehicles
POST /api/v2/vehicles
```

## Used stock details

```
GET /api/v2/used-stock/details
GET /api/v2/used-stock/details/{summaryKey}/lines
```

`GET /api/v2/used-stock/details` returns a unified, filterable, paginated list of used-condition stock broken down by destination type:
`sector`, `department`, `employee`, `vehicle`, `project`, `flock`.

The `issueType` filter maps `user` to `employee` and matches both custody types.

Filters: `issueType`, `sectorId`, `productId`, `categoryId`, `subcategoryId`, `employeeId`, `vehicleId`, `departmentId`, `projectId`, `flockId`, `batchNo`, `lotNo`, `startDate`, `endDate`, `search`, `page`, `per_page`.

Response:
```json
{
  "success": true,
  "data": [ /* UsedStockDetailsResource rows */ ],
  "summary": { "totalQty": 42, "totalValue": 12345.67, "productCount": 8, "holderCount": 15, "issueCount": 32 },
  "meta": { "current_page": 1, "last_page": 3, "per_page": 25, "total": 64 }
}
```

`GET /api/v2/used-stock/details/{summaryKey}/lines` decodes the colon-delimited `summaryKey` (`productId:sectorId:issueType:holderId:batchNo:lotNo`) and returns the underlying detail lines:
- `issueType = sector`: `material_issue_items` linked to the used-stock row.
- Other issue types: the active / partially-returned `stock_custody_assignments` rows.

Each row's `id` is the raw colon-delimited key; the frontend should `encodeURIComponent` the key when building the detail-line URL.

## Artisan commands

| Command | Purpose |
|---------|---------|
| `stock:dedup-location-rows` | Merge duplicate rows before unique index |
| `stock:backfill-pools` | Backfill pool/condition/valuation fields |
| `stock:apply-monthly-depreciation` | Apply monthly depreciation to asset stock |
| `stock-ledger:recalculate-balances` | Replay live-stock IN/OUT and running balances in `stock_ledgers` |
| `stock:reconcile-availability [--apply]` | Resync `availableQty`, assert used⟺in_custody invariant + custody assignment coverage |
| `scm:repair-vehicle-issue-custody-sector [--issue=] [--apply]` | Re-home mis-sectored vehicle `issue_used_in` stock/custody rows to the issuing sector |
| `stock:verify-enhancement` | Schema, permissions, routes, and services smoke check |
| `stock:run-scenarios --fresh` | Seed smoke data and run the 12-scenario verification matrix |

## Stock ledger transaction types

The following ledger types support the issue/custody/reversal flow:

- `issue` — outbound from source `good + available` stock
- `issue_used_in` — inbound to destination `used + in_custody` stock (entity issues)
- `issue_reversal_out` — outbound from the issued row during reversal
- `issue_reversal_in` — inbound to source `good + available` stock during reversal
- `custody_out` — outbound from a `used + in_custody` row (custody return / holder transfer)
- `custody_in` — inbound to a `used + in_custody` row (custody assignment)
- `return_in` — inbound to `good + available` on a clean return
- `quarantine_in` / `quarantine_out` — inbound/outbound to the `good + quarantine` pool

These types are recorded in `stock_ledgers.transactionType` and are validated by the `stock_ledgers_transactiontype_check` constraint.

## Permissions

- `stock_custody.create|read|update|return`
- `sector_stock.read|update|adjust`
- `vehicle.create|read|update`

## Table partitioning

The `stocks` and `stock_ledgers` tables are PostgreSQL declarative partitioned tables:

- `stocks` is LIST-partitioned by `stockCondition` (`stocks_good`, `stocks_used`, `stocks_condition_default`).
- `stock_ledgers` is HASH-partitioned by `(productId, sectorId)` into 16 partitions (`stock_ledgers_p00`–`stock_ledgers_p15`).

Because the partitioned primary keys must include the partition key, child tables now use composite `(stockId, stockCondition)` foreign keys. PostgreSQL triggers keep the condition columns in sync with the referenced `stocks` row, so existing code that only sets `stockId` continues to work. The conversion, verification, and rollback process is documented in [stock-partitioning.md](./stock-partitioning.md) and automated by the `scm:partitioning-pre-check`, `scm:partition-stock-tables`, and `scm:verify-stock-partitioning` Artisan commands.

## Related documentation

- [BACKEND_BATCH_10_STOCK_MANAGEMENT.md](./BACKEND_BATCH_10_STOCK_MANAGEMENT.md) — pre-enhancement baseline
- [BACKEND_BATCH_23_QUARANTINE_REPAIR_SCRAP.md](./BACKEND_BATCH_23_QUARANTINE_REPAIR_SCRAP.md) — quarantine/repair return destination API
- [stock-partitioning.md](./stock-partitioning.md) — PostgreSQL table partitioning conversion
