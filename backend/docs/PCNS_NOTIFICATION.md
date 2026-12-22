# PCNS Notifications (SCM backend)

Every project instance runs its own isolated PCNS Hub (`pcns` repository, see
`docs/INTEGRATION_GUIDE.md` there). This application is registered on that hub
under its own **app code**, and every `event_key` / `route_key` exchanged with
the hub is prefixed with it:

| Instance | `PCNS_APP_CODE` | Example event key |
|---|---|---|
| office SCM (this repo) | `scm` | `scm.purchase_order.approved` |
| generalized `scm/backend` | `scm_demo` | `scm_demo.purchase_order.approved` |

Permissions never carry the app prefix — they live in the local RBAC tables.

## Backend files

| File | Purpose |
|---|---|
| `config/pcns.php` | `enabled`, `sandbox`, `app` (`PCNS_APP_CODE`, default `scm`), `url`, `key`, `secret`, `reverb_url`, `reverb_key`, `origin`, `allow_http` |
| `app/Pcns/Client.php` | HMAC-signed hub calls, short-lived user tokens (`inbox`/`socket`), inbox/socket proxy, schema + catalog sync |
| `app/Pcns/Events.php` | Event catalog (9 events), record loaders, route registry, placeholders, condition fields, reminder candidates, expiry detector, default rules |
| `app/Pcns/Access.php` | Active-user/permission checks, company scope (`user_data_access` + `user_manages_sectors` + `users.defaultCompanyId`), record `canView`, recipient resolution, catalog sync data |
| `app/Pcns/Outbox.php` | Transactional outbox (`emit`), template rendering, leased dispatch with retry/quarantine/pause, `enabled()` pre-flight |
| `app/Pcns/Controller.php` | `/api/v2/pcns/*`: context, socket-token, socket-authorize, inbox proxy (list/unread/read/read-all/resolve), rules CRUD + preview |
| `routes/pcns.php` | Required from `routes/api.php` inside the `v2` + `jwt.verify` group → `/api/v2/pcns/*` |
| `routes/pcns-console.php` | `pcns:dispatch`, `pcns:reminders`, `pcns:scan`, `pcns:sync-registry`, `pcns:sync-catalog`, `pcns:bootstrap`, `pcns:demo-seed` |
| `database/migrations/2026_12_21_120000_create_pcns_tables.php` | `pcns_*` tables (Postgres `jsonb`), permission catalogue, default rules |
| `tests/Feature/PcnsTest.php` | Rollback/dedupe/reminders, rules/permissions/version, retry byte-signature, inbox identity proxy, registry/catalog sync, expiry detector, sandbox/disabled |

## Environment

```dotenv
PCNS_ENABLED=false            # true to emit/dispatch and proxy the inbox live
PCNS_SANDBOX=true             # true writes outbox rows as status=sandbox, never calls the hub
PCNS_APP_CODE=scm             # scm_demo in the generalized copy
PCNS_URL=http://127.0.0.1:8011
PCNS_KEY_ID=<uuid>            # from pcns:provision-app on the hub
PCNS_SECRET=<64 hex>
PCNS_FRONTEND_ORIGIN=https://font-end-peoples-supply-chain.vercel.app   # deep-link origin
PCNS_REVERB_URL=              # browser-facing ws://127.0.0.1:8091 or wss://pcns-<slug>.ciphercall.dev
PCNS_REVERB_KEY=              # hub REVERB_APP_KEY (public)
PCNS_ALLOW_HTTP=false         # true only for private/internal http URLs
```

`origin` falls back to the first `CORS_ALLOWED_ORIGINS` entry, then `FRONTEND_URL`
when `PCNS_FRONTEND_ORIGIN` is empty. Frontend build flag: `VITE_PCNS_ENABLED=true`
(false renders the static demo inbox and makes no inbox API calls).

## Event catalog

Every event key is `{app}.` + the suffix below. `{app}` is `config('pcns.app')`
so the same code works for `scm` and `scm_demo`.

| Event | Hook / detector | Deep link (`url_pattern`) | Permission (`<module>.<action>.notify`) | Priority |
|---|---|---|---|---|
| `{app}.purchase_requisition.submitted` | `PurchaseRequisitionService::submit()` | `/purchase-requisition-details/{id}` | `purchase_requisition.submitted.notify` | high |
| `{app}.purchase_order.approved` | `PurchaseOrderService::approve()` | `/purchase-order-details/{id}` | `purchase_order.approved.notify` | normal |
| `{app}.supplier_invoice.approved` | `SupplierInvoiceService::approve()` | `/supplier-invoice-details/{id}` | `supplier_invoice.approved.notify` | normal |
| `{app}.supplier_invoice.ledger_sync_failed` | `SupplierInvoiceController::approve()` / bulk approve — the Sales-ledger posting failure (`approveWithSalesLedger` → `ValidationException` on `sales_ledger`) | `/supplier-invoice-details/{id}` | `supplier_invoice.ledger_sync_failed.notify` | critical |
| `{app}.inventory.low_stock` | `StockAlertService::generateLowStockAlerts()` (also called by `generateAlerts()`, daily `GenerateStockAlertsJob`) | `/product-details/{id}` | `inventory.low_stock.notify` | high |
| `{app}.stock_transfer.received` | `StockTransferService::receive()` | `/stock-transfer-details/{id}` | `stock_transfer.received.notify` | normal |
| `{app}.quarantine.decision_pending` | `QuarantineService::startReview()` (entry → `under_review`; also reached via `submitAndStartReview()`) | `/quarantine-details/{id}` | `quarantine.decision_pending.notify` | high |
| `{app}.repair_order.completed` | `RepairOrderService::complete()` | `/repair-order-details/{id}` | `repair_order.completed.notify` | normal |
| `{app}.inventory.expiry_approaching` | `pcns:scan` detector over `stocks` (`expiryDate` within 30 days, `availableQty > 0`, `stockPool = available`) | `/product-details/{id}` | `inventory.expiry_approaching.notify` | high |

Route registry (7 routes): `{app}.purchase_requisition.view`,
`{app}.purchase_order.view`, `{app}.supplier_invoice.view`,
`{app}.stock_transfer.view`, `{app}.quarantine.view`, `{app}.repair_order.view`,
`{app}.product.view`.

### Implementation notes / substitutions

- **`inventory.low_stock` and `inventory.expiry_approaching` deep-link to the
  product page.** Stock alerts have no detail route in `FontEnd_PeoplesSupplyChain/src/App.jsx`
  (`stock-alerts` is list-only) and stock batches have no per-batch page, so both
  events carry the **product** record (`record_type: product`, `{id}` = product id)
  and open `/product-details/{id}`. Placeholders: `{id}`, `{product_no}`, `{product_name}`.
  The product's `crBy` column is a legacy free-text name, not a user id, so the
  `requester` recipient kind is not offered for these two events
  (`recipient_kinds: role, user, approver`).
- **`supplier_invoice.ledger_sync_failed`** is emitted from the controller after
  the approval transaction unwound (the Sales posting failure rolls the approval
  back, so emitting inside would be rolled back too). Dedupe window is per day:
  the same invoice re-notifies at most once per day.
- **`quarantine.decision_pending`** fires when the review starts, because that is
  the state in which item disposition decisions are pending. Reminders re-emit
  while the entry stays `under_review`.
- **`inventory.low_stock`** is generated at the point the alerts are produced
  (`generateLowStockAlerts`), deduped per product per day.
- **`inventory.expiry_approaching`** is a `pcns:scan` detector: no expiry data
  exists outside `stocks.expiryDate` (30-day window, deduped per stock batch per
  expiry date). It needs no other table.

## Transaction boundaries

`Outbox::emit()` throws `LogicException('PCNS requires the business transaction')`
when no DB transaction is open, and every hook already runs inside a transaction:

| Hook | Transaction |
|---|---|
| `PurchaseRequisitionService::submit()` | wraps status update + approval steps + emit |
| `PurchaseOrderService::approve()` | wraps approval + emit |
| `SupplierInvoiceService::approve()` | wraps approval + emit (rolls back with a failed ledger sync) |
| `SupplierInvoiceController` ledger failures | own short transaction after the rollback |
| `StockAlertService::generateLowStockAlerts()` | one transaction per emitted product |
| `StockTransferService::receive()` | existing `DB::transaction` |
| `QuarantineService::startReview()` | existing `DB::transaction` |
| `RepairOrderService::complete()` | existing `DB::transaction` |
| `Events::scan()` (expiry) | one transaction per emitted stock batch |

Every hook is guarded by `Outbox::enabled($eventKey)` (integration on + at least
one enabled rule for that key), so disabled features cost one indexed `exists`
query and nothing else.

## Permissions

The migration idempotently inserts `notification.manage` plus one
`<module>.<action>.notify` permission per event into `permissions`, **without
granting any role**. Assign them in *Roles & Permissions* (`/api/v2/get_permissions`
feeds the role UI, which groups by the first dot segment, so the new keys show up
automatically).

Access rules (`App\Pcns\Access`):

- active user = `status = 1`, `isBanned != '1'`, `deleted_at IS NULL`;
- super admin (`isSuperAdmin = '1'`) bypasses every permission check;
- admin (`isAdmin = '1'`) bypasses every permission **except `notification.manage`**;
- permissions resolve through `user_has_roles` → `role_has_permissions` → `permissions.name`;
- companies = `user_data_access` (`accessType = company`, `canView`) ∪ companies of
  the sectors the user manages (`user_manages_sectors` → `sectors.companyId`) ∪
  `users.defaultCompanyId`; super admins see every company;
- `canView(route)` = one of the notify permissions of the events that deep-link to
  that route **and** the record's company is in the user's company list (records
  without a company are super-admin only). Grant the notify permission to every
  role/user that should receive that notification.

## Rules and inbox

- Rules are managed at `/notifications/rules` (UI) or `/api/v2/pcns/rules` (API) by
  users with `notification.manage` (super admins can also edit critical/global rules).
- Rule fields: event, company/sector scope, priority, enabled, cooldown,
  reminder/escalate minutes, condition fields (`min_amount` for procurement and
  invoice events), recipients (`role`, `user`, `requester`, `approver`), bilingual
  `bn`/`en` title/body with allowlisted placeholders (`{id}`, `{record_no}`,
  `{product_no}`, `{product_name}`, `{from_sector}`, `{to_sector}`).
- Default rules are seeded for all 9 events, **all disabled**, with `bn` + `en`
  templates and approver/requester recipients.
- Inbox proxy: `/api/v2/pcns/inbox`, `/inbox/unread-count`, `/inbox/{id}/read`,
  `/inbox/read-all`, `/inbox/resolve`, `/context`, `/socket-token`, `/socket-authorize`.
- Outbox statuses: `sandbox`, `pending`, `leased`, `sent`, `quarantined`. Dispatch
  pauses on 401/403 (`pcns:dispatch --resume` clears the pause).
- Scheduler (`app/Console/Kernel.php`, mirrored in `routes/console.php`):
  `pcns:dispatch` every 5 s, `pcns:reminders` every minute, `pcns:scan` hourly,
  `pcns:sync-catalog` hourly. All existing scheduled jobs are untouched.

## Local run + verification

1. Start the isolated SCM hub (`pcns` repo) with `PCNS_APP_CODE=scm` and a matching
   `PCNS_KEY_ID` / `PCNS_SECRET`.
2. In SCM `.env`: `PCNS_ENABLED=true`, `PCNS_SANDBOX=false`, `PCNS_URL=http://127.0.0.1:8011`,
   the same key/secret, `PCNS_REVERB_URL=ws://127.0.0.1:8091`, `PCNS_REVERB_KEY=<hub REVERB_APP_KEY>`.
3. `php artisan migrate`, `php artisan pcns:bootstrap` (registry + users/companies),
   `php artisan pcns:demo-seed` (optional sample notification from an existing record),
   `php artisan schedule:work`.
4. Frontend: `VITE_PCNS_ENABLED=true`; verify bell count, inbox, deep-link resolve,
   rule editor and live refresh.
5. Tests: `./vendor/bin/phpunit --filter PcnsTest` (in-memory SQLite, hub HTTP faked).
   `tests/Feature/PcnsTest.php` runs only the migrations it needs; it does not touch
   the Postgres testing database configured in `phpunit.xml`.

Verification checklist mirrors the hub contract: rollback leaves no outbox row,
duplicate emits dedupe, reminders re-emit only while the record is actionable,
`pcns:dispatch` retries byte-identical payloads with the same `event_id` (signed
`timestamp.body`), sandbox/disabled never send HTTP, the inbox proxy mints a token
for the authenticated identity only, and registry/catalog sync post the app-prefixed
keys.
