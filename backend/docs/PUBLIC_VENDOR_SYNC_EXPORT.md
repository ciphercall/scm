# Public vendor sync export (`GET /api/v2/public/vendors`)

SCM is the **vendor master**. This endpoint is the read-only vendor feed that
downstream projects (the sales / SCM Accounts app and the HRM app) use to keep
their own vendor mirrors in sync. It is intentionally small, unauthenticated,
CORS-open and additive: new fields may be appended to the payload, existing
fields and the response envelope stay as they are.

## Endpoint

| Item | Value |
|---|---|
| Path | `GET /api/v2/public/vendors` |
| Auth | none — no JWT token and no RBAC permission |
| CORS | `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Accept, X-Requested-With` |
| `OPTIONS` | supported — returns `204 No Content` with the CORS headers above |
| Route | `routes/api.php` → public `v2` group (`Route::match(['GET', 'OPTIONS'], '/public/vendors', ...)`) |

Only vendors with `vendors.status = 'active'` are ever returned. Rows are
ordered by `vendor_code` (ascending).

## Query parameters

All parameters are optional.

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `limit` | integer | `1000` | Clamped to `1..5000`; a value outside the range (or a non-numeric value) is coerced to the nearest bound |
| `company_id` | integer | — | Restricts the response to one company (`vendors.company_id`) |
| `updated_since` | ISO 8601 string | — | Incremental filter: only vendors whose `updated_at >= updated_since`. Compared as given, so pass back a timestamp exactly as the endpoint returned it (see [Incremental sync](#incremental-sync)) |

There is no page/per-page offset parameter on this endpoint; `limit` is the only
row cap.

## Response envelope

```json
{
  "message": "Success!",
  "data": [ /* vendors */ ]
}
```

- `message` — always the literal string `Success!` on `200 OK`.
- `data` — an array (not a paginated envelope): no `meta`, no `links`, no
  totals. An empty match set returns `"data": []` with the same `200 OK`
  status, so an empty array is a valid answer, not an error.

## Fields

Every row in `data` has exactly the fields below, in this order.

| Field | JSON type | Column type | Nullable | Notes |
|---|---|---|---|---|
| `id` | number (integer) | `bigint` unsigned | no | SCM vendor id — the canonical key consumers must store |
| `company_id` | number (integer) | `bigint` unsigned | no | Owning SCM company |
| `vendor_code` | string | `varchar(30)` | no | Unique per company, not globally; stable display code |
| `legal_name` | string | `text` | no | Registered / legal name |
| `display_name` | string | `text` | no | Name used across the UI |
| `phone` | string | `text` | yes | Free-form text, not normalized |
| `email` | string | `text` | yes | Free-form text, not normalized / validated on read |
| `vendor_category` | string | `varchar(20)` | yes | e.g. `local`, `fixed`, `international`, `contracts` |
| `vendor_type` | string | `varchar(20)` | no | `supplier` (default), `service`, `contractor` |
| `status` | string | `varchar(20)` | no | Always `active` on this endpoint (the query filters on it) |
| `created_at` | string (ISO 8601) \| null | `timestamp` | yes | Row creation time, app timezone `Asia/Dhaka` (e.g. `2026-11-04T10:22:31.000000+06:00`) |
| `updated_at` | string (ISO 8601) \| null | `timestamp` | yes | Last write time, app timezone `Asia/Dhaka`; use it as the incremental cursor |

Fields outside this list (compliance ids, credit limit, `opening_balance`,
`sales_ledger_id`, soft-delete timestamps, audit user ids, …) are **not**
exported here. They stay available on the protected `/api/v2/vendors/*`
endpoints.

## Incremental sync

`updated_since` is a plain lower bound on `vendors.updated_at`, so a consumer
can pull only what changed:

```bash
curl -s "https://<scm-host>/api/v2/public/vendors?limit=5000&updated_since=2026-11-01T00:00:00%2B06:00"
```

Guidelines:

- Pass the highest `updated_at` from the previous successful pass **verbatim**
  (including its offset), or an ISO 8601 timestamp you convert yourself; the
  value is compared as supplied, not re-interpreted.
- Overlap by a few minutes (`updated_since` = last cursor − 5 min) if you cannot
  accept a boundary miss; consumers upsert by `id`, so re-received rows are
  harmless.
- `updated_since` is a *filter*, not a pagination cursor. Because ordering is by
  `vendor_code`, a delta pass that hits `limit` may be truncated — if the
  response length equals `limit`, either repeat with a larger `limit` or fall
  back to a full pass before applying any deletion logic.
- The two timestamp keys are additive: consumers that ignore them per contract
  (e.g. the sales project) keep working unchanged.

## Consumers

### (a) Sales project — `ScmVendorLookupService`

The sales / SCM Accounts app consumes this endpoint through its
`ScmVendorLookupService` to resolve SCM vendors read-only. That contract is
**unchanged**: the fields it reads today (`id`, `company_id`, `vendor_code`,
`legal_name`, `display_name`, `phone`, `email`, `vendor_category`,
`vendor_type`, `status`) are untouched in name, type and order, and the
`{message, data}` envelope is identical. `created_at` / `updated_at` and the
`updated_since` parameter are purely additive — this document is the record of
that guarantee. The reverse direction (SCM pushing a vendor payable ledger to
sales) is described in
[INTEGRATION_SALES_VENDOR_LEDGER.md](INTEGRATION_SALES_VENDOR_LEDGER.md).

### (b) HRM project — `hrm:sync-vendors`

The HRM app runs `php artisan hrm:sync-vendors` (scheduled daily, also
runnable manually) which:

1. fetches this endpoint (full pass, or `updated_since` = last successful
   cursor for the incremental pass),
2. `upsert`s each row into its `sms_vendors` mirror keyed by the SCM `id`,
3. stores the pass result (row count, cursor timestamp) so the next run can be
   incremental and so pruning is only attempted after a complete successful
   pass.

`sms_vendors` columns mirror the exported fields; `id` is the SCM vendor id, not
an HRM-generated key. HRM never writes back to SCM.

## Ownership rules

- **SCM owns the vendor master.** Vendors are created, edited and deactivated
  only in SCM. Consumers hold read-only mirrors and must never originate a
  vendor edit that is expected to appear in SCM through this endpoint.
- **Consumers keep a read-only mirror.** Upserts are keyed by `id`; local edits
  in a mirror are overwritten on the next successful sync.
- **Absence means "not active on this run", not "deleted".** The endpoint
  returns only `status = 'active'` vendors, so an `inactive`, `suspended`,
  `blacklisted` or soft-deleted SCM vendor simply disappears from the feed.
- **Prune only after a complete successful pass.** Delete (or deactivate) mirror
  rows that were absent from the response only when the whole pass succeeded
  (HTTP 200, `message === "Success!"`, and the response was not truncated by
  `limit`). A timeout, a 5xx, a partial/interrupted run or a `limit`-capped
  delta pass must never trigger pruning — otherwise a transient failure looks
  like mass deletion.
- **Prefer deactivating over hard-deleting** mirror rows so historic HRM/sales
  records that reference a vendor keep resolving.

## Examples

Request:

```bash
curl -s -i "https://<scm-host>/api/v2/public/vendors?limit=2&company_id=3" \
  -H "Accept: application/json"
```

Response (`200 OK`, CORS headers omitted for brevity):

```json
{
  "message": "Success!",
  "data": [
    {
      "id": 248,
      "company_id": 3,
      "vendor_code": "VN-26090025",
      "legal_name": "Bismillah Enterprise",
      "display_name": "Bismillah Enterprise- ASH",
      "phone": "+8801711000000",
      "email": "accounts@bismillah.example",
      "vendor_category": "local",
      "vendor_type": "supplier",
      "status": "active",
      "created_at": "2026-09-07T11:04:12.000000+06:00",
      "updated_at": "2026-11-04T10:22:31.000000+06:00"
    },
    {
      "id": 251,
      "company_id": 3,
      "vendor_code": "VN-26090028",
      "legal_name": "Rahman Traders",
      "display_name": "Rahman Traders",
      "phone": null,
      "email": null,
      "vendor_category": null,
      "vendor_type": "service",
      "status": "active",
      "created_at": "2026-09-11T09:30:00.000000+06:00",
      "updated_at": "2026-09-11T09:30:00.000000+06:00"
    }
  ]
}
```

Preflight:

```bash
curl -s -i -X OPTIONS "https://<scm-host>/api/v2/public/vendors"
# HTTP/1.1 204 No Content
# Access-Control-Allow-Origin: *
# Access-Control-Allow-Methods: GET, OPTIONS
# Access-Control-Allow-Headers: Content-Type, Accept, X-Requested-With
```

## Implementation

`app/Http/Controllers/Api/PublicVendorController::index` — a single
`Vendor::query()` with `where('status', 'active')`, an explicit `select` of the
exported columns, the `company_id` / `updated_since` filters, `orderBy('vendor_code')`
and `limit($limit)`.
