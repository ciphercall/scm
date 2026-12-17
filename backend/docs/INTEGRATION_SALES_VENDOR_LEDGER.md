# Integration — Sales (SCM Accounts) vendor payable ledger

When a vendor is created or updated in SCM, the backend pushes a **vendor
payable ledger** to the SCM Accounts (sales) application so accounts can see
a payable head for every SCM vendor. The sync is **best-effort**: the SCM
vendor save is never rolled back by a sales-side failure.

## Sales endpoints (public — no auth)

Base URL: `https://sales.ciphercall.dev` (configurable).

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/sales-to-scm/vendor-ledger` | POST | Create vendor payable ledger |
| `/api/sales-to-scm/vendor-ledger/{vendorId}` | POST | Update ledger (looks up `account_ledger_name` by `partyId={vendorId}` + `partyType='V'`) |

`{vendorId}` in the URL is the **SCM numeric vendor id** (`partyId` on the
sales side), not the vendor code — `vendorCode` is stored as the unique
`code` on the ledger.

## Payload

Create:

```json
{
  "vendorId": 248,
  "vendorCode": "VN-26090025",
  "vendorName": "Bismillah Enterprise- ASH(VN-26090025)",
  "openingBalance": 25000.00
}
```

Update: same body without `vendorId` (it is the URL parameter).

| Field | Source |
|---|---|
| `vendorId` | `vendors.id` |
| `vendorCode` | `vendors.vendor_code` |
| `vendorName` | `vendors.display_name` (fallback `legal_name`) + `(` + `vendor_code` + `)` — ledger names land as `Name(CODE)` in the sales grid |
| `openingBalance` | `vendors.opening_balance` (new column, default 0) — signed: negative values are accepted on both sides |

**No `companyId` is sent** — vendors are not tied to any sales company, so
`account_ledger_name.company_id` stays `NULL` and the Company column in the
sales `acc-ledger-names` grid renders empty. Both sales endpoints treat
`companyId` as optional.

## Behavior

- **Create** — `VendorController::store` calls
  `SalesVendorLedgerSyncService::syncOnCreate()` after the DB transaction
  commits. On success the returned ledger `id` is stored on the vendor as
  `sales_ledger_id` and `sales_synced_at` is stamped.
- **Update** — `VendorController::update` calls `syncOnUpdate()`. A `404`
  from the update endpoint (ledger missing — vendor predates the
  integration or an earlier sync failed) automatically falls back to
  create, so edits self-heal.
- **Failure** — the sync result is returned in the vendor API response as a
  top-level `sales_sync` block `{ok, skipped, message, ledger_id}`. Failures
  are logged (`Log::warning`) and the frontend shows a warning toast;
  the vendor save always succeeds.
- **Skip** — `vendor-info`, `statusUpdate`, risk-level and delete paths do
  not call the sales API (no delete endpoint exists).
- **Opening balance is set-once** — `VendorService::updateVendor` silently
  keeps the stored `opening_balance` once it is non-zero; it is only
  editable while the stored value is `0` (any positive or negative value
  is then accepted). The frontend renders the input read-only on vendors
  with a non-zero balance. The sales endpoints accept negative
  `openingBalance` and apply the new-minus-old difference to
  `current_balance`, so the ledger converges to the SCM value on every
  update.
- **VendorModal / quick-create** paths sync automatically because they share
  the same controller.

## Configuration

**All env vars are optional** — every key falls back to the production
default baked into `config/services.php` and `SalesVendorLedgerClient`, so
the server deployment works with **no .env or compose change at all** (the
`.env` file is not synced by the GitHub updater). The failsafe also covers a
stale `bootstrap/cache/config.php` that predates the `services.sales`
section: a missing/empty `base_url` still resolves to the production URL.

| Env var | Default | Notes |
|---|---|---|
| `SALES_SYNC_ENABLED` | `true` | The only real off-switch — set `false` to disable the sync |
| `SALES_API_BASE_URL` | `https://sales.ciphercall.dev` | Empty/missing falls back to the default |
| `SALES_API_TIMEOUT` | `20` | HTTP timeout in seconds |

Defined in `config/services.php` (`services.sales.*`). Optionally passed
into the Docker containers via `scm-deploy/docker-compose.yml` and
`scm_deployment/docker/docker-compose*.yml` when overriding.

## Schema

Migration `2026_09_07_000000_add_sales_ledger_columns_to_vendors_table.php`:

- `vendors.opening_balance` `decimal(15,2)` default `0`
- `vendors.sales_ledger_id` `bigint` nullable, indexed — sales `account_ledger_name.id`
- `vendors.sales_synced_at` `timestamp` nullable

`VendorResource` exposes `opening_balance` / `openingBalance`,
`sales_ledger_id`, and `sales_synced_at`.

## Backfill existing vendors

```powershell
# dry-run — prints the payload per vendor without calling the API
php artisan scm:sync-vendors-to-sales --dry-run

# sync all vendors
php artisan scm:sync-vendors-to-sales

# single vendor / company filter
php artisan scm:sync-vendors-to-sales --vendor=248
php artisan scm:sync-vendors-to-sales --company=3
```

UDW dev container:

```powershell
powershell -ExecutionPolicy Bypass -File ".\Universal Docker World\udw.ps1" -Action exec -PhpVersion 8.3 -Project backend php artisan scm:sync-vendors-to-sales --dry-run
```

The backfill goes through `syncOnUpdate` (update → create fallback), so it
works whether or not a sales ledger already exists for the vendor.

## Automatic backfill on the server

Migration `2026_09_07_010000_dispatch_vendor_sales_ledger_backfill` fans the
backfill out onto the `database` queue: one `SyncVendorToSalesLedgerJob` per
vendor, delayed 5 minutes so jobs stay invisible until the updater has run
`queue:restart` and the queue container is running the new code (the deploy
runs `migrate` before the restart, and a stale worker would fail on the new
job class). The deployment updater runs `php artisan migrate --force` on
every new `main` SHA, so pushing to `main` is all that is needed — no
`.env` change and no scheduler (the scheduler container is profile-gated and
is not part of the server stack; the `queue` container runs
`queue:work database` around the clock).

Because nobody can run `queue:retry` on the server, each job **self-heals**:
on a failed (non-skipped) sync it re-dispatches itself with a 10-minute
delay, up to 5 attempts. A follow-up migration
`2026_09_07_020000_resync_unsynced_vendor_sales_ledgers` sweeps any vendor
still missing `sales_synced_at` — it dispatches nothing when all vendors are
already synced, so every vendor converges automatically. Skipped entirely
when `SALES_SYNC_ENABLED=false`.

## Key files

- `app/Services/Integration/SalesVendorLedgerClient.php` — HTTP client
  (never throws; returns `{ok, status, message, data, not_found, skipped}`)
- `app/Services/SalesVendorLedgerSyncService.php` — payload building,
  bookkeeping, update→create fallback
- `app/Http/Controllers/Api/VendorController.php` — `store` / `update` hook
- `app/Console/Commands/SyncVendorsToSalesLedger.php` — manual backfill
- `app/Jobs/SyncVendorToSalesLedgerJob.php` — queued per-vendor sync
- `database/migrations/2026_09_07_010000_dispatch_vendor_sales_ledger_backfill.php`
  — dispatches the backfill automatically during `migrate` on the server
- Sales side: `sales-backend`
  `app/Http/Controllers/Api/SCM/SalesToScmController.php` — its `store` /
  `update` `openingBalance` rules are `nullable|numeric` (no `min:0`) so
  negative opening balances sync end-to-end.

## Reverse direction — vendored export for consumers

This document covers SCM → sales pushes. The opposite direction — consumers
reading the SCM vendor master — is `GET /api/v2/public/vendors`, the public
CORS-open export the sales project reads through `ScmVendorLookupService` and
the HRM project through `hrm:sync-vendors`. That contract (fields, `limit` /
`company_id` / `updated_since` parameters, ownership and pruning rules) is
documented in [PUBLIC_VENDOR_SYNC_EXPORT.md](PUBLIC_VENDOR_SYNC_EXPORT.md).
The export is additive: `created_at` / `updated_at` and `updated_since` were
added without changing any field the sales lookup already reads.
