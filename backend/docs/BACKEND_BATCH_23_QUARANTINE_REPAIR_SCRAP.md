# Backend Batch 23 — Quarantine, Repair Orders & Scrap Sales

## 2026-10-08 — Quarantine dispatch reads the stock pool; cancel releases the pool row

- `StockTransferService::deductFromSource()` quarantine-sourced lines (`stock_transfer_items.quarantineItemId` set) now match source rows by `stockPool = quarantine` — the authoritative bucket — instead of the legacy display `status` column, which drifts when rows are re-flagged outside `StockPoolService`. `findSourceStock(..., quarantine: true)` uses the same predicate.
- `QuarantineService::cancel()` now undoes a submitted entry as a real pool move: each line's quantity is released `quarantine → available` in the entry's origin sector via `StockReturnDestinationService::releaseFromPoolToAvailable()`, writing the entry-numbered ledger pair. Rows are never left with `stockPool = quarantine` but a non-quarantine `status`, and cancel refuses (422) when a line's stock is no longer fully inside the quarantine pool instead of silently re-adding quantity to an arbitrary row.
- **"Recheck Source" transfers must source from the entry's Origin sector** (`quarantine_entries.sectorId` — where the damaged return was restocked into the quarantine pool) **and target the Recheck sector** (`quarantineSectorId` — reference-only, never holds stock). Transfers saved in the inverted direction find no quarantine stock in their `fromSectorId` and fail dispatch with `Insufficient available stock for product … in quarantined stock in the source sector (available: 0, requested: …)`. Audit on any environment and swap `fromSectorId`/`toSectorId` on the returned rows:

  ```sql
  SELECT st.id, st."transferNo", st.status, st."fromSectorId", st."toSectorId",
         qe."sectorId" AS origin, qe."quarantineSectorId" AS recheck
    FROM stock_transfers st
    JOIN quarantine_entries qe ON qe.id = st."quarantineId"
   WHERE qe."quarantineSectorId" IS NOT NULL AND qe."sectorId" IS NOT NULL
     AND qe."quarantineSectorId" <> qe."sectorId"
     AND st."fromSectorId" = qe."quarantineSectorId"
     AND st."toSectorId" = qe."sectorId"
     AND st.status IN ('draft','pending_approval','approved');
  ```

  Pinned `batchNo`/`lotNo` line values must have available quarantine rows at the origin, or dispatch still (correctly) reports insufficient stock.
- **Deploy-time data repair:** migration `2026_10_08_190000_dispatch_repair_inverted_recheck_transfers.php` queues `RepairInvertedRecheckTransfersJob` (5-minute delay so the deploy's `queue:restart` lands first), which runs `scm:repair-inverted-recheck-transfers --apply`. The server updater executes `php artisan migrate --force` on every new `main` SHA, so existing inverted transfers are repaired automatically on deploy — no operator action. The command swaps `fromSectorId`/`toSectorId` only for draft / pending_approval / approved records whose quarantine-linked lines all belong to the transfer's own entry; it is idempotent and dry-runs by default (`php artisan scm:repair-inverted-recheck-transfers` without `--apply` lists candidates; `--transfer=<id>` scopes to one record). After the repair, the audit SQL above returns no rows.
- Coverage: `tests/Feature/StockTransferQuarantineDispatchTest.php` (drifted `status` still dispatches; empty pool still reports the readable error), `tests/Feature/QuarantineCancelTest.php` (cancel restores the pool and leaves no drifted rows) and `tests/Feature/RepairInvertedRecheckTransfersTest.php` (apply/idempotency, dry-run, guards, queued-job path).

## 2026-09-09 — Vehicle stock record permission and quarantine source reference fixes

- Added `quarantine.vehicle_stock_record` to `config/rbac_permissions.php` and seeded via migration `2026_07_30_000000_assign_quarantine_vehicle_stock_record_permission.php`. The migration creates the permission and assigns it to admin/super-admin roles.
- `POST /api/v2/quarantine-entities/record-stock` is now gated by the `quarantine.vehicle_stock_record` permission and rejects non-`vehicle` sources at the service/controller level. Only vehicle sources can record unrecorded entity stock into custody.
- `QuarantineEntityController::ensure()` now uses `vehicle.vehicleNo` (`tVehicleNo`) as the primary `sourceReference`/`label` over `registrationNo`, so vehicle-wise quarantine records display the transport vehicle number in the index.
- `QuarantineForm` source lists (frontend) now paginate through `receiving` (GRNs), `production` (outputs), `stock_check` (cycle-count plans), and `qc_failed` (inspections) to avoid the backend per-page limit from dropping valid source references.
- `Current Stock (Good)` source references are now product-driven on the frontend, with the matching available-good stock row resolved after product selection, ensuring all approved products are selectable even when they have no current stock row.

## 2026-08-13 — Index product-hierarchy filters

- Quarantine: `applyProductHierarchyFilter(..., 'items.product')`.
- Repair orders: same helper plus `vendorId` mapped to `repairVendorId`.
- Scrap sales: same helper; `buyerId` / `scrapBuyerId` already filtered.

**Scope**: Quarantine stock isolation, repair order tracking, and scrap sale revenue recovery  
**Dependencies**: Batch 10 (Stock), Batch 12 (Wastage/Disposal), Accounts (Transaction posting and ledger selection)

---

## Overview

This batch implements the complete quarantine → triage → repair / scrap / wastage pipeline:

1. **Quarantine Entry** — Isolate damaged, defective, or suspect stock into a quarantine record.
2. **Item Triage** — Decide each quarantined item's fate: `repair`, `scrap`, `wastage`, or `return_to_stock`.
3. **Repair Orders** — Track internal or external repairs. Return repaired items to available inventory.
4. **Scrap Sales** — Sell recoverable items as scrap. Track buyer, delivery, and payment. Record recovery revenue through the SCM transaction-posting flow.

Items triaged as `wastage` continue through the existing wastage → disposal pipeline.

---

## Database Tables

### `quarantine_entries`
| Column | Type | Description |
|--------|------|-------------|
| id | bigint PK | |
| entryNo | varchar(50) | Auto-generated QRN-YYYYMMDD-nnn |
| companyId | FK → companies | |
| sectorId | FK → sectors | Origin sector (stock lookup / pool moves on submit) |
| quarantineSectorId | FK → sectors | nullable | Reference-only quarantine destination sector (no stock transfer) |
| entryDate | date | |
| source | enum | production / receiving / stock_good / stock_used / stock_check / sector / department / employee / vehicle / project / flock / customer_return / qc_failed / other (legacy `transport_vehicle` normalized to `vehicle`) |
| sourceReference | varchar | |
| totalItems / totalQty / totalValue | numeric | Computed aggregates |
| status | enum | draft → pending_review → under_review → decided → closed / cancelled |
| reviewedBy / reviewedAt | FK → users / timestamp | |
| createdBy | FK → users | |

**API append (July 2026):** Quarantine index/show payloads include `replacementTransferSent` (bool), derived from whether any `stock_transfers` row has `quarantineId` equal to the entry id. Used by Repair Order create to default planned return destination to main store when a replacement transfer was already sent. No new quarantine column.

### `quarantine_items`
| Column | Type | Description |
|--------|------|-------------|
| id | bigint PK | |
| quarantineEntryId | FK → quarantine_entries | |
| productId | FK → products | |
| stockId | FK → stocks | nullable |
| quantity / uom / unitCost / totalCost | numeric | |
| batchNo / lotNo / serialNo | varchar | |
| condition | enum | Product condition: good-intact / good-used / used / damaged / defective / expired / contaminated / suspected / other |
| decision | enum | pending / repair / scrap / wastage / return_to_stock |
| decisionQty | numeric | |
| decidedBy / decidedAt | FK → users / timestamp | |

### `repair_orders`
| Column | Type | Description |
|--------|------|-------------|
| id | bigint PK | |
| repairNo | varchar(50) | Auto-generated RPR-YYYYMMDD-nnn |
| companyId | FK → companies | |
| quarantineEntryId | FK → quarantine_entries | nullable |
| repairDate | date | |
| repairType | enum | internal / external |
| repairVendorId | FK → vendors | nullable (for external) |
| returnSectorId | FK → sectors | |
| totalItems / totalQty | integer | |
| estimatedCost / actualCost | numeric | |
| estimatedDays | integer | |
| status | enum | draft → pending_approval → approved → in_repair → completed → returned_to_stock / failed / cancelled |

### `repair_order_items`
| Column | Type | Description |
|--------|------|-------------|
| id | bigint PK | |
| repairOrderId | FK → repair_orders | |
| quarantineItemId | FK → quarantine_items | nullable |
| productId | FK → products | |
| quantity / uom / unitCost | numeric | |
| estimatedRepairCost / actualRepairCost | numeric | |
| repairOutcome | enum | pending / repaired / partially_repaired / unrepairable |
| repairedQty / failedQty | numeric | |

### `scrap_sales` (modified)
| Column | Type | Description |
|--------|------|-------------|
| quarantineEntryId | FK → quarantine_entries | **Added** — nullable link to quarantine source |
| disposalId | FK | **Made nullable** — scrap sales can now originate from quarantine |

---

## Models

| Model | File | Relationships |
|-------|------|---------------|
| QuarantineEntry | `app/Models/QuarantineEntry.php` | company, sector, reviewer, creator, items, repairOrders, scrapSales |
| QuarantineItem | `app/Models/QuarantineItem.php` | quarantineEntry, product, stock, decider |
| RepairOrder | `app/Models/RepairOrder.php` | company, quarantineEntry, repairVendor, returnSector, approver, completer, creator, items |
| RepairOrderItem | `app/Models/RepairOrderItem.php` | repairOrder, quarantineItem, product |
| ScrapSale | `app/Models/ScrapSale.php` | **Rewritten** — added quarantineEntry relationship |
| ScrapSaleItem | `app/Models/ScrapSaleItem.php` | **Rewritten** — full relationships and casts |

---

## Services

### QuarantineService
- `create()` / `update()` / `delete()` — CRUD for draft entries
- `addItem()` / `updateItem()` / `removeItem()` — Manage line items
- `submit()` — Deduct stock (status → quarantine), create StockLedger entries
- `startReview()` / `decideItem()` — Triage workflow; auto-advances to "decided" when all items decided
- `returnToStock()` — Restore decided items (return_to_stock) back to available inventory
- `close()` — Finalize a fully decided entry when no quarantine items remain pending
- `cancel()` — Restore stock if post-submit, set status to cancelled

### RepairOrderService
- `create()` / `update()` / `delete()` / `createFromQuarantine()` — CRUD + auto-creation from quarantine repair items
- `submit()` / `approve()` / `startRepair()` — Approval workflow
- `complete()` — Record item-level outcomes (repaired/partially_repaired/unrepairable)
- `returnToStock()` — Find or create Stock records, addQty for repairedQty, create StockLedger
- External repair orders now require `repairVendorId` when `repairType` is `external`.
- `complete()` now requires a full `itemOutcomes` entry for every repair item and validates repairedQty + failedQty = queued quantity plus non-negative actual repair costs before the order can close.

### ScrapSaleService
- `create()` / `update()` / `delete()` / `createFromQuarantine()` — CRUD + auto-creation from quarantine scrap items
- `confirm()` / `markDelivered()` — Delivery workflow
- `recordPayment()` — Update received/pending balances and payment status, then post through the repository's `Transaction`-based ledger mapping (`ScrapSalePayment` voucher type). Successful posting depends on eligible receiving-account and revenue-ledger setup, with explicit ledger selection required when the accounting configuration is ambiguous.
- `cancel()` — Block if status is paid
- Draft create and update now require either a registered buyer or a manual `buyerName`; when a registered buyer is selected, manual buyer fields are cleared before persistence so the sale keeps one buyer source of truth.
- Scrap-sale search now resolves sale number, manual buyer text, buyer contact, remarks, registered buyer name, and quarantine entry number on the server.

---

## API Routes

All routes under `/api/v2/` with permission middleware:

### Quarantine (`quarantine.*`)
| Method | Path | Permission | Action |
|--------|------|-----------|--------|
| GET | /quarantine | quarantine.read | index |
| POST | /quarantine | quarantine.create | store |
| GET | /quarantine/{id} | quarantine.read | show |
| PUT | /quarantine/{id} | quarantine.update | update |
| DELETE | /quarantine/{id} | quarantine.approve | destroy |
| POST | /quarantine/{id}/items | quarantine.update | addItem |
| PUT | /quarantine/{id}/items/{itemId} | quarantine.update | updateItem |
| DELETE | /quarantine/{id}/items/{itemId} | quarantine.update | removeItem |
| POST | /quarantine/{id}/submit | quarantine.update | submit |
| POST | /quarantine/{id}/start-review | quarantine.approve | startReview |
| POST | /quarantine/{id}/decide-item/{itemId} | quarantine.approve | decideItem |
| POST | /quarantine/{id}/return-to-stock | quarantine.approve | returnToStock |
| GET | /quarantine/{id}/return-history | quarantine.read | returnHistory |
| POST | /quarantine/{id}/close | quarantine.approve | close |
| POST | /quarantine/{id}/cancel | quarantine.approve | cancel |
| GET | /quarantine/{id}/print | quarantine.print | print |

**Price UI:** `quarantine_price.read` is a **frontend-only** gate for Value/cost columns (`canReadPrice`). Index/show APIs require `quarantine.read` only — do not AND `quarantine_price.read` on those routes (July 2026 ACL fix). The same contract applies to repair-order and scrap-sale list/show (`repair_order.read` / `scrap_sale.read`).

### April 18, 2026 quick-action follow-up

- The live quarantine index modal now has backend parity for its final step through `POST /api/v2/quarantine/{quarantineEntry}/close`.
- Focused endpoint verification is covered by `tests/Feature/QuickActionWorkflowEndpointTest.php`, which passes in the Dockerized PHP 8.3 runtime.
- Batch 23 workflow and accounting coverage is currently reinforced by `tests/Feature/QuarantineRepairStockLedgerReferenceTest.php`, `tests/Feature/ProcurementChainWorkflowRepairTest.php`, and `tests/Feature/ScrapSalePaymentPostingTest.php`.

### Repair Orders (`repair_order.*`)
| Method | Path | Permission | Action |
|--------|------|-----------|--------|
| GET | /repair-orders | repair_order.read | index |
| POST | /repair-orders | repair_order.create | store |
| POST | /repair-orders/from-quarantine/{quarantine} | repair_order.create | createFromQuarantine |
| GET | /repair-orders/{id} | repair_order.read | show |
| PUT | /repair-orders/{id} | repair_order.update | update |
| DELETE | /repair-orders/{id} | repair_order.approve | destroy |
| POST | /repair-orders/{id}/items | repair_order.update | addItem |
| PUT | /repair-orders/{id}/items/{itemId} | repair_order.update | updateItem |
| DELETE | /repair-orders/{id}/items/{itemId} | repair_order.update | removeItem |
| POST | /repair-orders/{id}/submit | repair_order.update | submit |
| POST | /repair-orders/{id}/approve | repair_order.approve | approve |
| POST | /repair-orders/{id}/start-repair | repair_order.update | startRepair |
| POST | /repair-orders/{id}/complete | repair_order.update | complete |
| POST | /repair-orders/{id}/return-to-stock | repair_order.approve | returnToStock |
| GET | /repair-orders/{id}/return-history | repair_order.read | returnHistory |
| POST | /repair-orders/{id}/cancel | repair_order.approve | cancel |
| GET | /repair-orders/{id}/print | repair_order.print | print |

### Scrap Sales (`scrap_sale.*`)
| Method | Path | Permission | Action |
|--------|------|-----------|--------|
| GET | /scrap-sales | scrap_sale.read | index |
| POST | /scrap-sales | scrap_sale.create | store |
| POST | /scrap-sales/from-quarantine/{quarantine} | scrap_sale.create | createFromQuarantine |
| GET | /scrap-sales/{id} | scrap_sale.read | show |
| PUT | /scrap-sales/{id} | scrap_sale.update | update |
| DELETE | /scrap-sales/{id} | scrap_sale.approve | destroy |
| POST | /scrap-sales/{id}/items | scrap_sale.update | addItem |
| PUT | /scrap-sales/{id}/items/{itemId} | scrap_sale.update | updateItem |
| DELETE | /scrap-sales/{id}/items/{itemId} | scrap_sale.update | removeItem |
| POST | /scrap-sales/{id}/confirm | scrap_sale.update | confirm |
| POST | /scrap-sales/{id}/mark-delivered | scrap_sale.update | markDelivered |
| POST | /scrap-sales/{id}/record-payment | scrap_sale.approve | recordPayment |
| POST | /scrap-sales/{id}/cancel | scrap_sale.update | cancel |
| GET | /scrap-sales/{id}/print | scrap_sale.print | print |

### Scrap Buyers (`scrap_buyer.*`)
| Method | Path | Permission | Action |
|--------|------|-----------|--------|
| GET | /scrap-buyers | scrap_buyer.read | index |
| POST | /scrap-buyers | scrap_buyer.create | store |
| GET | /scrap-buyers/{id} | scrap_buyer.read | show |
| PUT | /scrap-buyers/{id} | scrap_buyer.update | update |
| DELETE | /scrap-buyers/{id} | scrap_buyer.delete | destroy |

---

## Permissions (19 new)

```
quarantine.approve, quarantine.create, quarantine.print, quarantine.read, quarantine.update, quarantine.vehicle_stock_record
repair_order.approve, repair_order.create, repair_order.print, repair_order.read, repair_order.update
scrap_buyer.create, scrap_buyer.delete, scrap_buyer.read, scrap_buyer.update
scrap_sale.approve, scrap_sale.create, scrap_sale.print, scrap_sale.read, scrap_sale.update
```

`DELETE /scrap-buyers/{id}` now uses the dedicated `scrap_buyer.delete` permission so scrap-buyer removal follows the same create, read, update, delete split used elsewhere in the SCM RBAC catalog.

---

## Workflow Diagrams

### Quarantine → Triage → Downstream
```
Stock (damaged/suspect)
  └→ Quarantine Entry (draft → pending_review → under_review)
       └→ Item Decision:
            ├─ repair     → Repair Order → completed → return to stock
            ├─ scrap      → Scrap Sale → confirm → deliver → record payment (Transaction posting)
            ├─ wastage    → Existing wastage → disposal pipeline
            │               (QRN-sourced wastage validates and deducts
            │                `stockPool=quarantine`, not available sector stock)
            └─ return_to_stock → Direct restore to inventory
```

### Scrap Sale Payment Accounting
```
Transaction posted on recordPayment():
  Voucher type: ScrapSalePayment
  Debit: selected or auto-resolved receiving account
  Credit: selected or auto-resolved scrap revenue ledger
  Amount: payment amount received
  Reference: ScrapSale model + sale id
```

---

## Batch 23 Follow-Up Fixes (Post-Implementation)

### Workflow Source Enforcement

All downstream forms now require a source record selection:
- **Repair Orders, Scrap Sales, Wastage** — require a "Source Quarantine Entry" selector that populates items from the quarantine entry's triaged items (repair/scrap/wastage respectively).
- **Disposals** — require a "Source Wastage Record" selector that populates items from the selected wastage record.
- **Quarantine Entries** — the frontend now drives `sourceReference` from source-specific selectors: `receiving` uses GRNs, `production` uses production outputs, `stock_good` uses all approved products and resolves the matching available-good stock row after selection, `stock_used` uses `GET /api/v2/stock` (available pool, used condition) and require `items[].stockId`, `stock_check` uses completed or approved cycle-count plans, entity sources (`sector` / `department` / `employee` / `vehicle` / `project` / `flock`) use `POST /api/v2/quarantine-entities/ensure` plus `GET /api/v2/quarantine-entities/custody` (optional `productId`), vehicles still use the Transport active-list proxy, and `qc_failed` uses failed QC inspections. When a live source record is selected, the existing backend fields `sourceReference`, `sourceType`, and `sourceId` are populated without a schema change. `customer_return` and `other` currently have no dedicated API-backed source list, so the selector remains empty until those source providers are wired.
- **Current-stock quarantine (June 2026)** — `POST /api/v2/quarantine` accepts `source=stock_good|stock_used` with required `items[].stockId`. `QuarantineService::resolveStock()` enforces sector match, `stockPool=available`, condition match (`good` vs `used`), and `quantity <= availableQty`. Draft create does not move pools; `submit()` transfers `available` → `quarantine` via `StockPoolService`. Coverage: `tests/Feature/QuarantineStockSourceTest.php`.
- **Entity-source quarantine + custody (July 2026)** — Sources `sector|department|employee|vehicle|project|flock` (legacy `transport_vehicle` → `vehicle`) require `sourceId` holder + `items[].stockId` covered by open custody for that holder/product. **Quarantine modal record path** (`POST /api/v2/quarantine-entities/record-stock` → `CustodyService::recordUnrecordedEntityStock`): requires `quarantine.vehicle_stock_record` and is restricted to `vehicle` source; credits sector **used available** (`unitCost=0` by default) and opens custody with `skipStockDeduction` — **does not** deduct good stock (for belongings already on the entity but never booked). Separate **hybrid assign** on `POST /api/v2/stock-custody/assign` (default when deducting) still moves good→used when intentionally issuing from sector inventory. Quarantine **submit** closes custody (`skipStockCredit`) and prefers `transferPool` used→quarantine (legacy off-books custody still falls back to `addToPool`). APIs: `POST /api/v2/quarantine-entities/ensure`, `GET /api/v2/quarantine-entities/custody`, `POST /api/v2/quarantine-entities/record-stock`. Coverage: `tests/Feature/QuarantineEntityRecordUnrecordedStockTest.php`, `tests/Feature/QuarantineEntityHybridCustodyTest.php`, `tests/Feature/QuarantineTransportVehicleSourceTest.php`. Migrations: `2026_07_23_170000_expand_quarantine_entity_sources.php`, `2026_07_30_000000_assign_quarantine_vehicle_stock_record_permission.php`.
- **Origin vs quarantine sector (July 2026)** — `sectorId` remains the origin sector used for stock resolution and pool moves. `quarantineSectorId` is stored as a reference-only destination label and does **not** trigger transfers. `items[].condition` (UI: Product condition) accepts `good-intact`, `good-used`, and `used` in addition to the original triage values. Return-to-stock maps `used` / `good-used` / `damaged` → stock condition `used`, otherwise `good`. Migration: `2026_07_12_180000_add_quarantine_sector_and_expand_product_condition.php`.

This enforces the correct flow: `stock → quarantine → repair / scrap / wastage → disposal`.

`QuarantineController@index` now eager-loads quarantine items so downstream create/update pages can filter entries by decided item type (`repairItems`, `scrapItems`, `wastageItems`) without a second list endpoint.

### Company Derivation from Sector

Forms with a sector dropdown no longer include a company dropdown. The backend derives `companyId` from the selected source relation in these cases:
- `QuarantineController@store` — removed `companyId` from validation rules
- `WastageController@store` — removed `companyId` from validation rules
- `DisposalController@store` — removed `companyId` from validation rules

Repair Orders and Scrap Sales also derive `companyId` from the selected quarantine entry on the frontend; the company selector was removed from both forms.

### Controller Binding Fix

All quarantine controller action signatures now use `QuarantineEntry $quarantineEntry` to match the route placeholder `{quarantineEntry}`. This fixes blank details/update screens and workflow actions operating on an empty model instance.

### Paginated List Contract

- `QuarantineController@index`, `RepairOrderController@index`, `ScrapSaleController@index`, and `ScrapBuyerController@index` now return the standard paginated `{ data, meta }` envelope instead of the earlier `{ items, meta }` variant.
- This matches the live frontend service contract used by `QuarantineService`, `RepairOrderService`, and `ScrapSaleService`, while the frontend transition layer still tolerates legacy `items` payloads when older endpoints have not yet been normalized.

### Draft Edit Support

- `RepairOrderController` / `RepairOrderService` now support `PUT /repair-orders/{repairOrder}/items/{item}` so draft repair orders can persist line-item edits from the update page.
- `ScrapSaleService@update()` now persists source quarantine changes, buyer changes, and manual buyer fields consistently during draft edits.
- Scrap-sale workflow routes now match the documented RBAC split: destroy uses `scrap_sale.approve`, confirm plus mark-delivered plus cancel use `scrap_sale.update`, and record-payment remains on `scrap_sale.approve`.

### Wastage Detail Relation Safety

- `WastageController@show()` now loads `referenceQuarantineEntry.items.product` only when the wastage `referenceType` is `App\\Models\\QuarantineEntry`.
- `Wastage::referenceQuarantineEntry()` is now a plain `belongsTo()` on `referenceId`; the `referenceType` discriminator belongs to the parent `wastages` row, not the `quarantine_entries` table.
- This fixes live wastage detail requests for non-quarantine sources such as `production`, which previously failed with `column "referenceType" does not exist`.

### Quarantine-sourced wastage stock pool (July 2026)

- `WastageService` previously validated and deducted against unfiltered sector stock (`getAvailableQty` on the first company/sector/product row), which failed QRN-linked drafts after quarantine submit had moved qty into `stockPool=quarantine`.
- Fix: when `referenceType === QuarantineEntry`, `resolveStock` / `addItem` / `updateItem` / `deductStock` target `stockPool=quarantine` (prefer matching `batchNo`). Manual wastage still uses `stockPool=available`.
- Error copy for the QRN path: *"Wastage quantity cannot exceed available quarantine stock."*

### Scrap Sale Flow Alignment

- `ScrapSaleController@confirm()` now matches the `ScrapSaleService::confirm()` signature.
- `ScrapSaleService@recordPayment()` once again enforces the intended `confirmed` / `delivered` status guard before applying receipts.
- `ScrapSaleService@recordPayment()` now blocks overpayments, resolves a receiving account from active bank ledgers, and posts the receipt through the repo's canonical `Transaction` flow (`ScrapSalePayment` voucher type) instead of attempting to insert non-existent `journal_entries` columns.
- When the accounting master data is ambiguous, the payment request can now supply `bankId` and `revenueLedgerId`; if there is only one eligible target, the backend still auto-resolves it.
- Scrap-sale revenue descriptions now resolve buyer names safely from either the registered buyer relation or manual buyer fields.

### Stock Ledger Hardening

- Quarantine submit now records stock-ledger rows with `referenceNo = entryNo` and `transactionType = adjustment_out`.
- Quarantine return-to-stock now records `referenceNo = entryNo` and `transactionType = adjustment_in`.

### Accounting Integration Constraint

- This repository's operational accounting flow still posts through `Transaction`-based services and payment-receipt tables, not through ad hoc `journal_entries` columns such as `entryDate`, `referenceType`, or `debitAmount`.
- Any future scrap-sale payment accounting change must derive valid debit and credit ledgers before posting; adding non-existent `journal_entries` columns is not a valid extension path.
- Repair return-to-stock now records `referenceNo = repairNo` and `transactionType = return_in`, and preserves the created stock row so the ledger `stockId` is populated.
- `StockLedger::record()` now fails fast if a required ledger field is missing, backfills `referenceNo` and `createdBy` from the source document when possible, and calculates missing `totalCost` / `balanceValue` for direct service callers.

### ScrapSale Schema Update

**Migration**: `2026_04_01_100003_update_scrap_sales_buyer_fields.php`

| Change | Description |
|--------|-------------|
| `buyerId` | Made nullable (scrap sales can be drafted without a buyer) |
| `buyerName` | Added — nullable string for manual buyer entry |
| `buyerContact` | Added — nullable string for manual buyer contact |
| `description` | Added — nullable text for sale description |

**ScrapSaleService fix**: `$data['buyerId']` changed to `$data['scrapBuyerId'] ?? $data['buyerId'] ?? null` to match the controller's validated field name.

### Wastage & Disposal Route Security

**Critical gap fixed**: All wastage and disposal routes were missing `permission:` middleware, allowing any authenticated user to bypass RBAC. Fixed in `routes/api.php`:

| Module | Routes Protected | Permission Pattern |
|--------|-----------------|-------------------|
| Wastage | 16 routes | `wastage.{read\|create\|update\|approve\|print}` |
| Disposal | 16 routes | `disposal.{read\|create\|update\|approve\|print}` |

Mapping follows the quarantine pattern: CRUD uses `read`/`create`/`update`, item operations use `update`, workflow actions (`submit`, `cancel`) use `update`, `approve` uses `approve`, `print` uses `print`.

---

## Stock return destination (June 2026)

Quarantine return-to-stock, repair return-to-stock, and warranty-claim hold release now accept a shared payload:

```json
{
  "returnDestination": "source_sector",
  "mainSectorId": null,
  "items": [{ "id": 1, "returnQty": 2, "returnDestination": "main_inventory", "mainSectorId": 5 }]
}
```

- `returnDestination`: `source_sector` (quarantine / repair source sector, or warranty hold source sector) or `main_inventory` (approved `Sector.isMainInventory` for the company).
- When multiple main inventory sectors exist, `mainSectorId` is required for `main_inventory`.
- Cross-sector returns deduct the source pool row, post `transfer_out` at the source sector, and `return_in` at the destination sector.

**New service:** `StockReturnDestinationService` — resolves destination sector and performs cross-sector pool release.

**Audit tables:** `quarantine_return_items`, `repair_return_items`, `warranty_claim_return_items`.

**Meta endpoint:** `GET /api/v2/stock-return-destinations/meta?companyId=&sourceSectorId=` (permission: `stock.read`).

**Warranty claim release:** `returnDestination` / `mainSectorId` accepted on `complete`, `reject`, and `cancel` when claim stock items exist.

**Tests:** `tests/Feature/QuarantineRepairStockLedgerReferenceTest.php` covers source-sector regression, main-inventory cross-sector ledger rows, warranty release, and multi-main validation.

---

## Entity quarantine custody-stock hardening

Entity-source quarantine (vehicle, employee, department, project, flock, sector) now validates that the linked custody stock row is active before a draft can be saved:

- `QuarantineController` validates `items.*.stockId` with `Rule::exists(Stock::class, 'id')`, so soft-deleted `Stock` rows are rejected.
- `QuarantineService::findOpenEntityCustody()` only considers `StockCustodyAssignment` rows whose `Stock` row is still active (`whereHas('stock')`).
- `QuarantineService::resolveEntityCustodyStock()` distinguishes between a missing stock and a soft-deleted stock, returning an actionable "re-record entity stock" message for the latter.
- `CustodyService::assign()` now fails with a clear message if the requested source `Stock` row is missing or soft-deleted.
- `QuarantineEntityController::custody()`, `openCustody()`, and `TransportVehicleEnsureService::openCustodyAssignments()` all filter out assignments whose stock row is no longer active.
- `QuarantineEntityController::recordStock()` refuses to return an assignment unless the linked `Stock` row loads successfully.
- New Artisan command `scm:repair-orphaned-custody-stock` detects custody assignments with a missing or soft-deleted stock row and, with `--apply`, re-creates or restores the matching `used` / `available` stock.

This fixes the "No matching stock row found for the selected custody assignment" error that could occur when a `Stock` row had been soft-deleted after the custody assignment was created.

## Source display-name resolution (September 2026)

`quarantine_entries.sourceReference` stores whatever the creating client sent — for `stock_good`/`stock_used` rows that is a bare product id or a `stock:{id}` token, and for `vehicle` rows it was often the generated `TRANSPORT-{id}` fallback instead of the number plate. The API now resolves a human-readable `sourceDisplayName` on `GET /api/v2/quarantine` (index), `GET /api/v2/quarantine/{id}`, and `GET /api/v2/quarantine/{id}/print` via `App\Services\QuarantineSourceDisplayResolver`:

- `sourceType = App\Models\Product` → `{productName} · {productId sku}`.
- `sourceType = App\Models\Stock` → the linked product's `{productName} · {productId sku}`.
- `sourceType = App\Models\Vehicle` → the real plate: the row's own `vehicleNo`/`registrationNo`, then a sibling `vehicles` row sharing `externalTransportId`, then the live transport active list (cached ~10 min, negative-cached on failure). `{id} — {plate}` label artifacts are stripped to the plate.
- `Sector`/`Department`/`Employee`/`Project` → the model name, only when the stored reference is empty or opaque (`123`, `stock:123`, `TRANSPORT-123`); readable references are kept.
- Document-type sources (`GoodsReceiveNote`, `ProductionOutput`, `CycleCountPlan`, `QcInspection`) and untyped entries keep `sourceReference`.

Lookups are batch-grouped per `sourceType` — no N+1. Frontend renders `sourceDisplayName` with `sourceReference` as fallback on the index grid, details page, and print outputs. Coverage: `tests/Unit/QuarantineSourceDisplayNameTest.php`.

---

## Vehicle custody dual-key reads + re-settlement guard (October 2026)

Vehicle custody is written under two holder conventions: material issues key `stock_custody_assignments.custodyHolderId` by `material_issues.vehicleId` (the external transport-API id, `sourceDocumentType = App\Models\MaterialIssue`), while the quarantine record-stock modal and the vehicle-stock assign page write the local `vehicles.id`. Existing rows are intentionally not rewritten; all vehicle-custody readers now match both identities.

- `TransportVehicleEnsureService::custodyHolderIds($anyVehicleId, $companyId)` resolves the full holder-id set — the given id read as a local `vehicles.id` expands to include its `externalTransportId`, and the id read as an `externalTransportId` expands to include each local `vehicles.id` in the company. `openCustodyAssignments()` uses the resolved set.
- The same dual-match is applied to `QuarantineEntityController::custody()`/`ensure()`, `QuarantineService::findOpenEntityCustody()` (covers item updates and submit-time custody resolution), `CustodyService::recordUnrecordedEntityStock()`, `StockController` `vehicleId` recipient filter, `MaterialReturnService`/`MaterialReturnController` vehicle-holder filters, `StockCustodyController` `holderId` filter, and `InventoryStockDashboardReportService` vehicle stock reporting (the vehicles join is loose-matched on both id spaces).
- `GET /api/v2/quarantine-entities/custody` additionally returns `hasPriorCustody` (any non-deleted assignment for the holder+product, ignoring status/balance/sector), plus `openCustodySectorIds`/`openCustodySectorNames` listing other sectors where open custody for the product is parked, so the UI can explain wrong-sector custody instead of offering settlement.
- `CustodyService::recordUnrecordedEntityStock()` now 422s (`productId` error) when any prior custody exists for the company + custodyType + holder + product, so an opening balance can never be recorded twice — including after the original custody was fully returned or emptied.
- Note: where a local `vehicles.id` numerically collides with another vehicle's `externalTransportId` inside the same company, a custody row is unresolvable from the id alone; dual-match intentionally over-includes rather than dropping history.
- Coverage: `tests/Unit/VehicleCustodyHolderKeyingTest.php` (dual-id resolution, transport-keyed open custody visible via local id, returned custody excluded, settled-custody re-record rejected).
