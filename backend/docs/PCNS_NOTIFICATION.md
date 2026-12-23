# PCNS Notifications (SCM backend)

PCNS runs **embedded inside the SCM Laravel backend** — there is no separate Hub service,
subdomain or database. Notifications are materialised directly into `pcns_notifications` (one
inbox row per resolved recipient) plus one `pcns_events` audit row per emitted rule match in the
SCM database, inside the emitting business transaction.

Every `event_key` / `route_key` carries the configured **app code** (`config('pcns.app')`,
`PCNS_APP_CODE`):

| Instance | `PCNS_APP_CODE` | Example event key |
|---|---|---|
| office SCM | `scm` | `scm.purchase_order.approved` |
| generalized `scm/backend` (this copy) | `scm_demo` | `scm_demo.purchase_order.approved` |

Permissions never carry the app prefix — they live in the local RBAC tables.

Realtime is **optional**. SCM is Laravel 12 with `laravel/reverb` already installed: when
`REVERB_APP_ID` / `REVERB_APP_KEY` / `REVERB_APP_SECRET` are configured, `context.socket` is
`true`, the browser connects to the same-origin Reverb endpoint (`/app/` proxied to the
project's own Reverb process) with a short-lived user token, and `Outbox::emit()` signals
`inbox.changed` on `private-user.{id}` after commit. When Reverb is not configured,
`context.socket=false`, `socket-token` returns `socket:false` with null `url`/`key`,
`socket-authorize` returns 403, and the frontend polls every 15 s foreground / 60 s hidden.

## Backend files

| File | Purpose |
|---|---|
| `config/pcns.php` | `enabled`, `sandbox`, `app` (`PCNS_APP_CODE`, default `scm`; `.env.example` uses `scm_demo`), `origin`, `reverb_url`, `reverb_internal_url` |
| `config/reverb.php` | Reverb server + app credentials (`REVERB_APP_ID/KEY/SECRET/HOST/PORT/SCHEME`, `REVERB_SERVER_*`) |
| `app/Pcns/Events.php` | Event catalog (9 events), record loaders, route registry (7 routes), placeholders, condition fields, reminder candidates, expiry detector, default rules |
| `app/Pcns/Access.php` | Active-user/permission checks, company scope (`user_data_access` + `user_manages_sectors` + `users.defaultCompanyId`), record `canView`, recipient resolution |
| `app/Pcns/Outbox.php` | Transactional `emit()` materialises `pcns_notifications` rows + one `pcns_events` row per rule match; `render()`; `enabled()` pre-flight; schedules Reverb `inbox.changed` after commit when realtime is enabled |
| `app/Pcns/Realtime.php` | Optional Reverb integration: user socket token mint/verify, channel authorization, HTTP `inbox.changed` signal to the local Reverb process |
| `app/Pcns/Controller.php` | `/api/v2/pcns/*`: context, socket-token, socket-authorize, inbox (list/unread/read/read-all/resolve) on local tables, rules CRUD + preview |
| `routes/pcns.php` | Required from `routes/api.php` inside the `v2` + `jwt.verify` group → `/api/v2/pcns/*` |
| `routes/pcns-console.php` | `pcns:reminders`, `pcns:scan`, `pcns:demo-seed` |
| `database/migrations/2026_12_21_120000_create_pcns_tables.php` | `pcns_rules*`, `pcns_dedupe`, legacy `pcns_outbox` (unused), permissions, default rules |
| `database/migrations/2026_12_28_000001_create_pcns_embedded_tables.php` | `pcns_notifications` (inbox rows) + `pcns_events` (event audit) |
| `tests/Feature/PcnsTest.php` | Rollback/dedupe/reminders, rules/permissions, inbox filters/read state/cursor, isolation, resolve, context/socket flags, Reverb token/authorize, sandbox/disabled, demo seed |

## Environment

```dotenv
PCNS_ENABLED=false
PCNS_SANDBOX=true
PCNS_APP_CODE=scm_demo
PCNS_FRONTEND_ORIGIN=
PCNS_REVERB_URL=                        # optional browser override, e.g. ws://127.0.0.1:8080
PCNS_REVERB_INTERNAL_URL=http://127.0.0.1:8080
REVERB_APP_ID=
REVERB_APP_KEY=
REVERB_APP_SECRET=
REVERB_HOST=
REVERB_PORT=443
REVERB_SCHEME=https
REVERB_SERVER_HOST=0.0.0.0
REVERB_SERVER_PORT=8080
```

`origin` falls back to the first `CORS_ALLOWED_ORIGINS` entry, then `FRONTEND_URL` when
`PCNS_FRONTEND_ORIGIN` is empty. Realtime is enabled only when
`REVERB_APP_ID`/`REVERB_APP_KEY`/`REVERB_APP_SECRET` are all set. Frontend build flag:
`VITE_PCNS_ENABLED=true` (false renders the static demo inbox and makes no inbox API calls).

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
query and nothing else. Notifications materialise locally inside the same
transaction, so a rollback leaves no inbox or event row behind. Dedupe keys
(`pcns_dedupe`) are `{rule_id}:{record_id}:{window}` (`initial`, `dedupe_suffix`,
or `reminder:{n}`). Reminder cooldown and escalation behave as before; `pcns_events`
records the emitted `event_key` (the escalation target when escalated) and
`status = delivered`, or `status = sandbox` plus **no** `pcns_notifications` rows
when `pcns.sandbox` is on.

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
  `users.defaultCompanyId`; super admins see every company (plus the reserved
  `default` ref for company-less records);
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
- Embedded tables: `pcns_notifications` (`user_id`, `event_key`, `schema_version`,
  `record_type`, `record_id`, `company_ref`, `title`/`body` json `{bn,en}`, `priority`,
  `mandatory`, `read_at`, `actor_ref`, `created_at`/`updated_at`) and `pcns_events`
  (`event_key`, `schema_version`, `record_type`, `record_id`, `company_ref`,
  `actor_ref`, `recipient_count`, `status` = `delivered`|`sandbox`, `occurred_at`,
  `created_at`).
- Endpoints: `GET /api/v2/pcns/context`, `GET /api/v2/pcns/socket-token`,
  `POST /api/v2/pcns/socket-authorize`, `GET /api/v2/pcns/inbox`,
  `GET /api/v2/pcns/inbox/unread-count`, `PATCH /api/v2/pcns/inbox/{id}/read`,
  `POST /api/v2/pcns/inbox/read-all`, `GET /api/v2/pcns/inbox/resolve`,
  `GET /api/v2/pcns/rules`, `POST /api/v2/pcns/rules`,
  `PATCH /api/v2/pcns/rules/{id}`, `POST /api/v2/pcns/rules/{id}/preview`.
  Inbox queries are always scoped to the authenticated user (`user_id = auth id`)
  and their company refs; `user_id` is a prohibited query param.
- Scheduler (`app/Console/Kernel.php`, mirrored in `routes/console.php`):
  `pcns:reminders` every minute, `pcns:scan` hourly. No dispatch / registry /
  catalog sync commands remain; `pcns:demo-seed` is a local-only helper
  (blocked in production). All existing scheduled jobs are untouched.

## Local run + verification

1. In SCM `.env`: `PCNS_ENABLED=true`, `PCNS_SANDBOX=false`, `PCNS_APP_CODE=scm_demo`.
2. `php artisan migrate`, `php artisan pcns:demo-seed` (optional sample notification
   from an existing record), `php artisan schedule:work`.
3. Optional realtime (local dev): set `REVERB_APP_ID`, `REVERB_APP_KEY`,
   `REVERB_APP_SECRET` (and `REVERB_HOST`/`REVERB_PORT`/`REVERB_SCHEME` when the
   browser connects through a proxy), run `php artisan reverb:start` (listens on
   `REVERB_SERVER_HOST:REVERB_SERVER_PORT`, default `0.0.0.0:8080`), set
   `PCNS_REVERB_URL=ws://127.0.0.1:8080`, and expose `/app/` same-origin proxied to
   that Reverb process. Without Reverb the frontend polls every 15 s foreground /
   60 s hidden.
4. Frontend: `VITE_PCNS_ENABLED=true`; verify bell count, inbox, deep-link resolve,
   rule editor and live refresh (polling or Reverb).
5. Tests: `./vendor/bin/phpunit --filter PcnsTest` (in-memory SQLite, no HTTP).
   `tests/Feature/PcnsTest.php` runs only the migrations it needs; it does not touch
   the Postgres testing database configured in `phpunit.xml`.

Verification checklist: rollback leaves no `pcns_notifications` / `pcns_events` row,
duplicate emits dedupe on `pcns_dedupe`, reminders re-emit only while the record stays
actionable, sandbox writes `pcns_events` (`status=sandbox`) with no inbox row, disabled
emits nothing, the inbox is scoped to the authenticated user and their companies,
deep links are re-checked against `Access::canView`, and Reverb socket tokens are
verified per user (tampered or other-user tokens are rejected with 403).
