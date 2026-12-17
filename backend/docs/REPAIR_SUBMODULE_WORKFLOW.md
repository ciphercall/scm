# Repair Submodule — Workflow & Financial (Accounting) Connection

**Scope**: Repair order tracking for quarantined stock — internal and external repairs, return to inventory, and how the repair financial data is meant to reach SCM Accounts (the sales project, `sales-backend` / `sales-client`) through the `sales-to-scm` API bridge.

**Code anchors**: `app/Services/RepairOrderService.php`, `app/Http/Controllers/Api/RepairOrderController.php`, `app/Models/RepairOrder.php`, `app/Models/RepairOrderItem.php`, `app/Models/RepairReturnItem.php`, `app/Services/QuarantineService.php`, `app/Services/StockPoolService.php`, `app/Services/StockReturnDestinationService.php`, routes in `routes/api.php` (`/api/v2/repair-orders/*`).

**Diagram**: [docs/diagrams/repair_order_workflow.png](diagrams/repair_order_workflow.png) — source `.mmd` beside it and in the `mermaid_diagrams/repair_order_workflow/` workspace project.

![Repair order workflow](diagrams/repair_order_workflow.png)

---

## 1. Where repair sits in the bigger pipeline

Repair is one of four outcomes of **quarantine triage**:

```
damaged / suspect stock
  → QuarantineEntry (draft → pending_review → under_review → decided → closed)
    → per quarantine item, decision ∈ { repair | scrap | wastage | return_to_stock }
      ├─ repair          → RepairOrder (this document)
      ├─ scrap           → ScrapSale → confirm → deliver → record payment (posts local Transaction)
      ├─ wastage         → Wastage → Disposal pipeline
      └─ return_to_stock → direct restore quarantine → available
```

- A `QuarantineEntry` is created from many sources (`receiving`, `production`, `stock_good`, entity-custody sources `sector|department|employee|vehicle|project|flock`, `stock_check`, `qc_failed`, `customer_return`, `other`). See `QuarantineController` source rules and `docs/BACKEND_BATCH_23_QUARANTINE_REPAIR_SCRAP.md`.
- On quarantine **submit**, each item's stock moves `available → quarantine` pool (same sector) via `StockPoolService::transferPool`, writing `stock_ledgers` rows `quarantine_out` / `quarantine_in` with `referenceNo = entryNo`. Entity-custody sources first close custody, then move to `quarantine`.
- Triage uses `decide-item` / `decide-split`; a partial `decisionQty` splits the line so the remainder can get a different decision.
- The frontend additionally enforces a **source-record selection** — repair order forms must pick a quarantine entry that already has repair-decided items.

## 2. Data model

### `repair_orders` (migration `2026_04_01_100001_create_repair_order_tables.php`)

| Column | Notes |
|---|---|
| `repairNo` | `RPR-{yy}{mm}{####}` — advisory-locked sequence in `RepairOrder::generateRepairNo()` |
| `companyId` | FK `companies` — derived from the quarantine entry on the FE |
| `quarantineEntryId` | nullable FK `quarantine_entries` — the feed-in link |
| `repairDate` | date |
| `repairType` | `internal` \| `external` |
| `repairVendorId` | nullable FK `vendors` — **required when `repairType = external`** (`ensureExternalVendorPresent`) |
| `totalItems`, `totalQty` | aggregates maintained by `calculateTotals()` |
| `estimatedCost`, `actualCost` | sums of item `estimatedRepairCost` / `actualRepairCost` |
| `estimatedDays`, `expectedCompletionDate`, `actualCompletionDate` | scheduling |
| `status` | `draft → pending_approval → approved → in_repair → completed → returned_to_stock` \| `failed` \| `cancelled` |
| `returnSectorId` | FK `sectors` — resolved at return time (source sector or main inventory) |
| `approvedBy`/`approvedAt`, `completedBy`/`completedAt`, `createdBy` | attribution |
| `attachments` (json), `remarks` | attachments column exists but is unused by the service |

### `repair_order_items`

| Column | Notes |
|---|---|
| `repairOrderId` | cascade delete |
| `quarantineItemId` | nullable — links back to the triaged quarantine line |
| `productId`, `quantity`, `uomId`, `conversionFactor`, `baseQuantity` | `uomId` resolved by `UomResolverService`; `baseQuantity = quantity × conversionFactor` |
| `unitCost` | carried from `quarantine_items.unitCost` (inventory carrying cost of the item) |
| `estimatedRepairCost`, `actualRepairCost` | **the financial fields** — see §5 |
| `batchNo`, `serialNo` | traceability |
| `repairOutcome` | `pending` → `repaired` \| `partially_repaired` \| `unrepairable` (set by `markRepaired`) |
| `repairedQty`, `failedQty`, `repairNotes` | recorded on `complete` |

### `repair_return_items` (migration `2026_06_13_100000_create_stock_return_audit_tables.php`)

Audit trail written by `returnToStock()`: `repairOrderId`, `repairOrderItemId`, `returnQty`, `baseReturnQty`, `returnSectorId`, `returnDestination` (`source_sector` \| `main_inventory`), `stockCondition`, `returnedBy`, `returnedAt`, `remarks`.

## 3. Status machine & API map

All routes are under `/api/v2` with `repair_order.*` permission middleware and sector-scope assertions (`assertRepairOrderSectorAccess` — the order must touch a managed sector via `returnSectorId` or the linked quarantine origin/quarantine sector).

| Step | Endpoint | Permission | Effect |
|---|---|---|---|
| List / Show | `GET /repair-orders`, `GET /repair-orders/{id}` | `repair_order.read` | filtered index (status, companyId, repairType, vendorId, sectorId, date range, product hierarchy, search) |
| Create | `POST /repair-orders` | `repair_order.create` | `RepairOrderService::create` — draft + items |
| Create from quarantine | `POST /repair-orders/from-quarantine/{quarantine}` | `repair_order.create` | `createFromQuarantine` — pulls `decision = repair` items, `quantity = decisionQty` |
| Update / Delete | `PUT` / `DELETE /repair-orders/{id}` | `repair_order.update` / `repair_order.approve` | draft only |
| Item add/update/remove | `POST\|PUT\|DELETE /repair-orders/{id}/items[/{item}]` | `repair_order.update` | draft only; recalcs totals |
| Submit | `POST /{id}/submit` | `repair_order.update` | `draft → pending_approval` |
| Approve | `POST /{id}/approve` | `repair_order.approve` | → `approved`, stamps `approvedBy`/`approvedAt` |
| Start repair | `POST /{id}/start-repair` | `repair_order.update` | → `in_repair`, **moves stock** `quarantine → in_repair` |
| Complete | `POST /{id}/complete` | `repair_order.update` | records per-item outcomes + `actualRepairCost` → `completed` |
| Return to stock | `POST /{id}/return-to-stock` | `repair_order.approve` | → `returned_to_stock`, **moves stock** `in_repair → available` |
| Return history | `GET /{id}/return-history` | `repair_order.read` | `repair_return_items` rows |
| Cancel | `POST /{id}/cancel` | `repair_order.approve` | → `cancelled` (blocked once `returned_to_stock`) |
| Print | `GET /{id}/print` | `repair_order.print` | payload for the FE print views |

### Step detail

- **`startRepair()`** (`RepairOrderService` ~lines 279–319): resolves the source sector (`quarantineEntry.sectorId ?? returnSectorId`), finds the `stockPool = quarantine` row per item, and calls `StockPoolService::transferPool(..., POOL_IN_REPAIR)` → `stock_ledgers` `transfer_out` / `transfer_in`, `referenceNo = repairNo`.
- **`complete()`** (~lines 324–395): requires an `itemOutcomes` entry for **every** item; validates `repairedQty + failedQty == quantity` (±0.0001) and non-negative costs; `RepairOrderItem::markRepaired` sets `repairOutcome`; `calculateTotals()` refreshes `estimatedCost`/`actualCost`; status → `completed`. **No stock movement.**
- **`returnToStock()`** (~lines 526–667): only `repairedQty` returns. Converts to base units (`returnQty × conversionFactor`, `unitCost ÷ conversionFactor`), resolves destination via `StockReturnDestinationService` (`source_sector` default, or `main_inventory` with optional `mainSectorId`), then:
  - `in_repair` row found → `releaseFromPoolToAvailable` (same sector: `transfer_out`/`transfer_in`; cross-sector: `transfer_out` at source + `return_in` at destination).
  - no `in_repair` row → `StockPoolService::addToAvailablePool` + explicit `return_in` ledger row.
  - writes a `repair_return_items` audit row per line; status → `returned_to_stock`.
- **`cancel()`**: blocked for `returned_to_stock` / `cancelled`. Note it does **not** move `in_repair` stock back — cancelling an `in_repair`/`completed` order leaves the pool row parked (same gap as `failedQty`).

## 4. Stock pool & ledger effects

| Business step | Pool from → to | `stock_ledgers.transactionType` | Reference |
|---|---|---|---|
| Quarantine submit | `available → quarantine` | `quarantine_out` / `quarantine_in` | `entryNo` |
| Repair order create | — (metadata only) | — | — |
| `startRepair` | `quarantine → in_repair` | `transfer_out` / `transfer_in` | `repairNo` |
| `complete` | — (records outcomes only) | — | — |
| `returnToStock` same sector | `in_repair → available` | `transfer_out` / `transfer_in` | `repairNo` |
| `returnToStock` cross-sector | `in_repair → available` | `transfer_out` + `return_in` | `repairNo` |
| `failedQty` / unrepairable | stays in `in_repair` | — | — |
| `cancel` after `startRepair` | stays in `in_repair` | — | — |

Stock condition on return is always `good` (two-condition model: `used` only ever lives in `in_custody`).

## 5. Financial parts — today vs. the intended accounting connection

### 5.1 What exists today

| Field | Level | Purpose |
|---|---|---|
| `estimatedRepairCost` | item | expected repair spend (editable while draft) → rolls to `repair_orders.estimatedCost` |
| `actualRepairCost` | item | real cost recorded on `complete` → rolls to `repair_orders.actualCost` |
| `unitCost` | item | inventory carrying cost of the item (from quarantine line) — used for the returned stock's value |
| `repairType` + `repairVendorId` | order | `external` requires a `vendors` record — the payable party |

**Nothing is posted to accounting today.** `RepairOrderService` writes no `transactions` rows and calls no sales endpoint. For contrast, `ScrapSaleService::recordPayment` posts a local `ScrapSalePayment` voucher (`transactions` + `account_ledger_name.current_balance` in the SCM DB), and `SupplierInvoiceService::postToAccounting` only flips `isPosted` flags — so repair is not alone in lacking a real posting, but it is the next candidate for the API bridge.

### 5.2 The SCM → sales bridge that already exists

- `app/Services/Integration/SalesVendorLedgerClient.php` posts to `{SALES_API_BASE_URL}` (default `https://sales.ciphercall.dev`; env `SALES_SYNC_ENABLED`, `SALES_API_TIMEOUT`; `config/services.php` `services.sales`).
- `VendorController::store`/`update` → `SalesVendorLedgerSyncService` → `POST /api/sales-to-scm/vendor-ledger[/vendorId]` (best-effort, never blocks the vendor save; `vendors.sales_ledger_id` / `sales_synced_at` track the link; backfill via `scm:sync-vendors-to-sales` + deploy migration). See `docs/INTEGRATION_SALES_VENDOR_LEDGER.md`.
- On the sales side, `SalesToScmController` creates an `account_ledger_name` row per vendor — `partyType='V'`, `partyId = vendors.id`, `classId=2 / groupId=5 / subGroupId=1` (Liabilities → Current Liabilities → Account Payable), `nature='Credit'`.

### 5.3 Sales endpoints available for repair (`sales-backend` `routes/api.php`, all public/no-auth today)

| Endpoint | Controller action | Creates on sales side |
|---|---|---|
| `POST /api/sales-to-scm/vendor-ledger` | `SalesToScmController@store` | vendor payable `account_ledger_name` |
| `POST /api/sales-to-scm/vendor-ledger/{vendorId}` | `update` | updates the same ledger |
| `POST /api/sales-to-scm/purchase-accounts` | `postPurchaseAccounts` | **balanced journal**: `ledgerEntries[]` debit/credit `Transaction` rows + auto-credit of the vendor payable ledger for `vendorAmount`; updates `current_balance` |
| `POST /api/sales-to-scm/payment-invoice` | `setPaymentInvoice` | `InvoiceWisePaymentReceive` row |
| `POST /api/sales-to-scm/labour-detail` | `addLabourDetail` | `LabourDetail` row |

### 5.4 Proposed repair → accounting postings

**Prerequisite (already live)**: every `repairVendorId` used on an external order must have a synced sales payable ledger (`vendor-ledger` endpoint).

1. **External repair cost accrual — on `complete()`** (or a dedicated "post to accounts" action), for `repairType = external` and `actualCost > 0`:
   ```
   POST {SALES_API_BASE_URL}/api/sales-to-scm/purchase-accounts
   {
     "purchaseId":    <repair_orders.id>,
     "vendorId":      <repairVendorId>,            // resolves sales ledger via partyId+partyType 'V'
     "vendorAmount":  <repair_orders.actualCost>,  // auto-credited to vendor payable
     "voucherNo":     <repairNo>,                  // idempotency key
     "voucherType":   "RepairCost",
     "voucherDate":   <actualCompletionDate>,
     "invoiceNo":     <vendor bill no.>, "invoiceDate": <...>,
     "note":          "External repair RPR-… (QRN-…)",
     "ledgerEntries": [
       { "ledgerId": <repair-expense or repair-WIP ledgerId on sales>, "debit": <actualCost> }
     ]
   }
   ```
   → `Dr Repair Expense (or Repair WIP / Inventory)` / `Cr Vendor Payable`. The debit `ledgerId` must be a sales-side `account_ledger_name.id` — SCM needs either a config mapping (per company) or a sales-side lookup endpoint.
   - If policy is to **capitalize** the repair into the item's value, debit a repair-WIP/inventory ledger instead of expense, and optionally add `actualCost` to the returned stock's `unitCost` on `returnToStock` (not implemented today — returns reuse the quarantine `unitCost`).

2. **Vendor payment settlement** — when the workshop bill is paid: `POST /api/sales-to-scm/payment-invoice` (creates `InvoiceWisePaymentReceive`) or a dedicated payable-settlement endpoint that posts `Dr Vendor Payable / Cr Bank`. `payment-invoice` is receive-side oriented, so a payable-payment endpoint may need to be added on the sales side.

3. **Internal repairs** — no vendor, no payable. Options: post `Dr Repair Expense / Cr Internal cost center` only if accounts wants the expense visible; otherwise keep cost internal to SCM. Note: the sales app currently has **no** generic journal-voucher endpoint that isn't vendor-centric — an internal-only posting would need a new sales endpoint (or reuse `purchase-accounts` with a `vendorAmount = 0` variant, which the endpoint does not currently allow: `vendorAmount` is `gt:0`).

4. **Unrepairable / failed quantity** — when a proper downstream path exists (see §6), a `Dr Loss on write-off / Cr Repair WIP or Inventory` posting belongs at that step, not in the repair order itself.

### 5.5 Blockers to resolve before wiring this

- **`company_id` mismatch**: `postPurchaseAccounts` hardcodes `companyId = 3` and looks up the vendor ledger with `company_id = 3`, but the vendor-ledger sync creates ledgers with `company_id = NULL` (SCM never sends `companyId`). Fix by sending `companyId` on ledger create (mapping SCM `companies` → sales `companies`) or relaxing the lookup.
- **No auth** on `sales-to-scm/*` routes — they sit outside `jwt.verify`. Any new posting endpoint should get a shared-secret middleware or network restriction.
- **Idempotency**: post with `voucherNo = repairNo` and have sales reject duplicates, so retries/double-clicks can not double-post.
- **Sales-side debit ledger**: the repair expense / repair-WIP ledger must exist in sales `account_ledger_name` (posting allowed, correct `classId`); decide the mapping table.

## 6. Known gaps & issues

1. **`failedQty` is stranded**: after `complete`, unrepairable quantity stays in the `in_repair` pool — no service routes it to scrap sale, wastage, or a new quarantine entry. `RepairOrder::markFailed()` and the `failed` status exist but are never called.
2. **Cancel leaves stock parked**: cancelling an `in_repair` or `completed` order does not return `in_repair` stock to `quarantine`/`available`.
3. **`createFromQuarantine` bug**: `baseQuantity` is computed with an undefined `$qty` variable (~line 111 of `RepairOrderService`), so it evaluates to `0` for quarantine-created items.
4. **Repair cost not capitalized**: returned stock keeps the original `unitCost`; `actualRepairCost` is never added to inventory value.
5. **`attachments` column** exists on `repair_orders` but is unused.
6. Cross-cutting (§5.5): `company_id` mismatch on `purchase-accounts`, unauthenticated sales bridge, no idempotency guard.

## 7. Frontend map (`frontend`)

| UI | File | Notes |
|---|---|---|
| Menu | `src/constant/data.js` | "Losses & Recovery → Repair Orders", `repairOrder.read` |
| Index | `src/pages/repair-order/RepairOrderIndex.jsx` | server-paged, filters (status, lane, vendor, sector, date, hierarchy, search) |
| Create/Edit | `src/pages/repair-order/RepairOrderForm.jsx` | requires a quarantine source with `repairItems`; sets `repairType`, `repairVendorId` (required if external), `estimatedRepairCost`, return destination |
| Details & actions | `src/pages/repair-order/RepairOrderDetails.jsx` | status-driven buttons: Submit / Approve / Start Repair / Mark Complete (per-item outcome modal: `repairedQty`, `failedQty`, `actualRepairCost`, notes) / Return to Stock / Cancel / Print |
| Prints | `RepairOrderPrint.jsx`, `RepairOrderSinglePrint.jsx`, `RepairOrderPrintCols.jsx` | |
| Service | `src/services/RepairOrderService.js` | wraps every `/api/v2/repair-orders*` call |
| Triage trigger | `src/pages/quarantine/QuarantineDetails.jsx` | "Send to Repair" decision + "Create Repair Order" action on decided entries |

No UI element pushes repair data to accounting — any sales posting must be triggered server-side (or via a new explicit action).
