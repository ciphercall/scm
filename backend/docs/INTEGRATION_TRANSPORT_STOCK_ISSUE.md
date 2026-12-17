# Integration — Transport stock issue + sector stock APIs

Public HTTP endpoints for the **Transport Management** system (or any external consumer) to:

1. Read a sector's stock for a product (default: **Diesel**) — resolved by the synced **`sectorCode`** when supplied, otherwise by **names** (local sector ids differ across systems).
2. Create a **Vehicle-Wise stock issue** from the Diesel Store with minimal input — the issue is created, approved, issued and completed in one call, so stock moves into the vehicle's custody immediately.

Both endpoints are intentionally **unauthenticated** (no JWT), same as `GET /api/v2/integration/transport/catalog`. Restrict exposure at the network edge (tunnel / reverse-proxy allowlist) if the SCM API is internet-facing — the POST endpoint moves real stock.

| Layer | Location |
|-------|----------|
| Routes | `routes/integration.php` (loaded inside the public `v2` group in `routes/api.php`) |
| Controller | `app/Http/Controllers/Api/Integration/TransportStockController.php` |
| Service | `app/Services/Integration/VehicleStockIssueService.php` |
| Request | `app/Http/Requests/Integration/StoreVehicleStockIssueRequest.php` |

## Base URL

| Environment | Base URL |
|-------------|----------|
| Production | `https://<scm-api-host>` (e.g. `https://scm.ciphercall.dev`) |
| Local staging | `http://127.0.0.1:8090` |

All paths below are relative to `{BASE_URL}/api/v2`.

---

## 1) GET `transport/sector-stock`

Returns a sector's stock for a product, matched by `sectorCode` or name.

### Query parameters

| Param | Required | Default | Description |
|-------|----------|---------|-------------|
| `sector` | **yes*** | — | Sector name (or numeric SCM sector id). Matching is case/space/punctuation-insensitive against `sectors.name` (also tries `salesPointName`) — e.g. `Diesel Store`, `diesel-store` and `DieselStore` all resolve to the same sector. A numeric value is treated as the SCM sector id. |
| `sectorCode` | **yes*** | — | Synced HRM/Transport **sector code** (`sectors.sectorCode`, unique). When supplied it is resolved first and takes precedence over `sector`; if the code is unknown it is logged and the endpoint falls back to `sector`. |
| `product` | no | `Diesel` | Product name, exact match (case-insensitive) against `products.productName`. |

\* At least one of `sector` / `sectorCode` is required.

### Example

```bash
curl "{BASE_URL}/api/v2/integration/transport/sector-stock?sector=Diesel%20Store"
# by synced sector code (no name needed):
curl "{BASE_URL}/api/v2/integration/transport/sector-stock?sectorCode=4701"
# override the product:
curl "{BASE_URL}/api/v2/integration/transport/sector-stock?sectorCode=4701&product=Diesel%20Fuel"
```

### Response `200`

```json
{
  "success": true,
  "meta": { "source": "scm", "version": 1, "generatedAt": "2026-09-13T18:37:14+06:00" },
  "data": {
    "sector":   { "id": 47, "sectorCode": 4701, "name": "Diesel Store", "storeType": "Sub Store" },
    "product":  { "id": 5808, "productName": "Diesel", "sku": "P265808", "matchedProductIds": [5808] },
    "unit":     { "id": 10, "name": "Liter" },
    "availableQty": 14246,
    "totalQty":     14246,
    "inCustodyQty": 0,
    "quarantineQty": 0
  }
}
```

| Field | Meaning |
|-------|---------|
| `availableQty` | **Issuable quantity** — `good` stock in the `available` pool, excluding quarantine. This is the number a new issue can draw from. |
| `totalQty` | All physical stock rows for the product in that sector. |
| `inCustodyQty` | Quantity already issued out / in entity custody (used stock). |
| `quarantineQty` | Quantity in the quarantine pool. |
| `sector.sectorCode` | Synced HRM/Transport sector code (`null` for sectors that have not been synced yet). Use it as the stable cross-system key — `sector.id` is the local SCM id. |

> Note: `sector.sectorCode` is an **additive** key (September 2026) — existing
> consumers can ignore it. Sector input is resolved by `sectorCode` first, then
> flexibly by name (see the `sector` param above).

### Errors

| Code | When |
|------|------|
| 422 | Neither `sector` nor `sectorCode` supplied — `{"success":false,"message":"The sector query parameter is required.","errors":{"sector":[...]}}` |
| 422 | `sectorCode` is not numeric — `{"success":false,"message":"The sectorCode query parameter must be an integer.","errors":{"sectorCode":[...]}}` |
| 404 | Sector or product name not found — `{"message":"Sector 'X' was not found."}` |

---

## 2) POST `transport/vehicle-stock-issue`

Creates a fully-issued **Vehicle Wise** stock issue of the fixed product (Diesel) from the fixed issuing sector (Diesel Store). Equivalent to a user filling the "Create Stock Issue" form and running it through submit → approve → issue → complete — in a single call.

`Content-Type: application/json`

### Request body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `vehicleName` | string | **yes** | Vehicle name/number plate as shown in the transport system. Matched (punctuation-insensitive) against the transport active list — `DM DA 12 6405` ≡ `DM-DA-12-6405`. A **numeric** value is treated as the transport vehicle id directly. |
| `quantity` | number | **yes** | Litres to issue (`> 0`). Split across stock batches oldest-first (auto-FIFO). Fails with 422 if it exceeds available stock. |
| `driverName` | string | no | Driver name as shown in the transport system ("Abdul Baten" or "Abdul Baten (emp-1011)" — the parenthetical code is ignored). A **numeric** value is treated as the transport `employeeId`. Stored on the issue as `driverId`. |
| `mechanicName` | string | no | Same matching as `driverName`. Stored as `mechanicId`. |
| `odometer` | integer | no | Stored verbatim on the issue (`oddoMeter`). |
| `issueDate` | string | no | `Y-m-d`, `d/m/Y`, `d-m-Y`, `Y/m/d`, `d.m.Y`, or ISO 8601. Defaults to **today**. |
| `remarks` | string | no | Stored verbatim on the issue. |
| `externalReference` | string | no | **Your unique id for this issue** (max 150 chars). Re-posting the same value returns `409` with the existing issue instead of double-issuing — safe for retries. |
| `sector` | string\|number\|object | no | **Issuing sector override.** Name (matched case/space/punctuation-insensitively, like the GET endpoint), numeric SCM sector id, or an object carrying `name`/`sectorName`/`id`/`sectorId`/`sectorCode`. When omitted the configured default (`SCM_INTEGRATION_DIESEL_SECTOR`, "Diesel Store") is used. Unknown sector → `404`. |
| `sectorName` | string | no | Alias for `sector` (name form). |
| `sectorId` | number | no | Alias for `sector` (SCM id form). |
| `sectorCode` | integer | no | **Authoritative issuing-sector identifier** — the synced HRM/Transport sector code (`sectors.sectorCode`). Resolved first and wins over `sector`/`sectorName`/`sectorId`; it can also be nested in the `sector` object. If the code is unknown it is logged as a warning and resolution falls back to the name/id chain (so older callers keep working); a request that resolves nothing still returns `404`. |
| `product` | string\|number\|object | no | **Product override.** SCM product name, numeric SCM product id, or an object carrying `name`/`productName`/`id`/`productId`. When omitted (or unresolvable, e.g. an external label like "Diesel Fuel") the configured default (`SCM_INTEGRATION_DIESEL_PRODUCT`, "Diesel") is used. |
| `productName` | string | no | Alias for `product` (name form). |
| `productId` | number | no | Alias for `product` (id form). |

### Fixed values applied by the endpoint

These mirror the issue form and are always set server-side:

| Issue field | Fixed value |
|-------------|-------------|
| Source issuing sector (`sectorId`) | Config default `Diesel Store` (`SCM_INTEGRATION_DIESEL_SECTOR`), overridable via request `sectorCode` (authoritative) / `sector` / `sectorName` / `sectorId` |
| Stock condition | Good only (`stockCondition = 'good'`) |
| Issue type (`issueType`) | `vehicle` (Vehicle Wise) |
| Target (`issueTypeId` / `vehicleId`) | Resolved transport vehicle id |
| Product / issue line | Config default `Diesel` (`SCM_INTEGRATION_DIESEL_PRODUCT`), matched by `productName`, overridable via request `product`/`productName`/`productId` |
| Unit (`uomId`) | Auto-selected — product base unit (Liter) |
| Problem type / requestIds / quarantineEntryIds | `null` |
| `requestedBy` / `createdBy` / `approvedBy` / `issuedBy` | Integration user (`SCM_INTEGRATION_USER_ID`, default superadmin) |
| Final `status` | `completed` |

### Example

```bash
curl -X POST "{BASE_URL}/api/v2/integration/transport/vehicle-stock-issue" \
  -H "Content-Type: application/json" \
  -d '{
    "vehicleName": "DM DA 12 6405",
    "driverName": "Abdul Baten",
    "mechanicName": "Abdul Mannan",
    "odometer": 81549,
    "issueDate": "13/09/2026",
    "remarks": "Fuel refill",
    "quantity": 50,
    "sectorCode": 4701,
    "externalReference": "fuel-log-12345"
  }'
```

### Response `201`

```json
{
  "success": true,
  "meta": { "source": "scm", "version": 1, "generatedAt": "2026-09-13T18:37:33+06:00" },
  "data": {
    "id": 424,
    "issueNo": "MI-260900206",
    "status": "completed",
    "issueDate": "2026-09-13",
    "issueType": "vehicle",
    "externalReference": "fuel-log-12345",
    "sector": { "id": 47, "sectorCode": 4701, "name": "Diesel Store" },
    "vehicle":  { "transportId": 38, "vehicleNo": "DM-DA-12-6405", "numberPlate": "DM-DA-12-6405", "localVehicleId": 57 },
    "driver":   { "employeeId": 1011, "name": "Abdul Baten (emp-1011)" },
    "mechanic": { "employeeId": 110,  "name": "Abdul Mannan (emp-209)" },
    "odometer": 81549,
    "remarks": "Fuel refill",
    "items": [
      {
        "id": 1248, "productId": 5808, "productName": "Diesel", "sku": "P265808",
        "stockId": 101580, "batchNo": null, "lotNo": null,
        "requestedQty": 50, "approvedQty": 50, "issuedQty": 50,
        "uomId": 10, "unit": "Liter", "unitCost": 115, "totalCost": 5750,
        "stockCondition": "good"
      }
    ],
    "totals": { "items": 1, "requestedQty": 50, "issuedQty": 50, "totalValue": 5750 }
  }
}
```

> Note: `items` can contain **more than one line** when the quantity is split across batches (auto-FIFO). `totals.issuedQty` is the authoritative issued amount.

### Errors

| Code | When |
|------|------|
| 404 | Fixed sector/product not configured in SCM |
| 409 | `externalReference` already used — body contains the existing issue (`issue.id`, `issueNo`, `status`) |
| 422 | Validation (`vehicleName`/`quantity` missing or bad), `issueDate` unparseable, vehicle/driver/mechanic name not found in the transport lists, or quantity exceeds available stock — `errors` object names the failing field |
| 422 (`transport` key) | Transport API unreachable or returned an error |

Duplicate response shape:

```json
{
  "success": false,
  "message": "An issue with externalReference 'fuel-log-12345' already exists.",
  "issue": { "id": 424, "issueNo": "MI-260900206", "status": "completed", "issueDate": "2026-09-13" }
}
```

---

## Name matching rules

- **Sector** — resolution order: explicit `sectorCode` (top-level, or inside the `sector` object) → `sector`/`sectorName`/`sectorId` name/id → configured default (`SCM_INTEGRATION_DIESEL_SECTOR`). The code is the synced HRM/Transport `sectors.sectorCode`; it is matched exactly and is the stable cross-system key. An unknown/non-numeric code logs a warning and falls through to the name/id chain instead of failing, so pre-`sectorCode` callers are unaffected. In the name/id field a **numeric** value still means the local SCM sector id (the code has its own field), then the input is compared against `sectors.name`/`sectors.salesPointName` with everything except A–Z/0–9 dropped and lowercased. Soft-deleted sectors never resolve.
- **Vehicle** — transport `get-vehicle-active-list` is queried live; the posted name is compared against each row's `tVehicleNo` **and** `numberPlate` after stripping everything except A–Z/0–9 and uppercasing. So `DM DA 12 6405`, `DM-DA-12-6405`, `dm da 12 6405` all match. Numeric input = transport `id`.
- **Driver / Mechanic** — transport `get-driver-list` is queried live; the posted name is compared against `employeeName` after lowercasing and dropping any `(...)` suffix. Numeric input = `employeeId`.
- The matched transport vehicle is also upserted into SCM's local `vehicles` table (`externalTransportId` key) so custody/reporting stays consistent.
- **Custody lands in the issuing sector (September 2026):** the destination `used + in_custody` stock row and its `issue_used_in` ledger row are placed in the issuing sector — the Diesel Store for diesel issues. `material_issues.vehicleId` is the external transport id and is never resolved against local `vehicles.id` (the previous `Vehicle::whereKey(vehicleId)` lookup parked custody in whatever unrelated local vehicle row happened to collide on the PK, which is what flipped some diesel issues to "Transport (Farm)"). The custody assignment carries `custodyType=vehicle` + the transport id, regardless of sector placement.
- **Auto-repair on deploy:** migration `2026_09_28_120000_dispatch_vehicle_issue_custody_sector_repair` queues `RepairVehicleIssueCustodySectorJob` (5-minute delayed dispatch so the queue container runs the new code first) during the updater's `migrate --force`. It runs `php artisan scm:repair-vehicle-issue-custody-sector {--issue=} {--apply}` — dry-run by default — which re-homes the still-outstanding in-custody quantity into the issuing sector's stock row and re-points `stock_ledgers.sectorId`, `stock_custody_assignments`, and `material_issue_items.usedStockId`. Idempotent; already-correct rows are skipped.

## Typical flow for the external system

1. `GET sector-stock?sectorCode=4701` (or `?sector=Diesel Store`) → check `availableQty` covers the planned quantity.
2. `POST vehicle-stock-issue` with the minimal body (`sectorCode` recommended; it is echoed back in the response) → get back `issueNo` + `status: completed`.
3. On network timeout/retry, re-send the same `externalReference` — you'll get `409` + the original `issueNo` instead of a duplicate deduction.

## Ops notes

- New env keys (all optional, defaults work): `SCM_INTEGRATION_USER_ID`, `SCM_INTEGRATION_DIESEL_SECTOR`, `SCM_INTEGRATION_DIESEL_PRODUCT`.
- Migration `2026_09_13_120000_add_external_ref_to_material_issues_table` adds the unique `externalRef` column — run `php artisan migrate --force` on deploy.
- Transport API dependency: `TRANSPORT_API_BASE_URL` (default `https://transport.ciphercall.dev`). If it's down, POST fails fast with a `transport` error.
- Endpoint latency is dominated by the transport list calls (one vehicle-list call per POST, plus one driver-list call when driver/mechanic are supplied).
- **Vehicle master sync + company selection (November 2026):** `POST /api/v2/vehicles/sync-transport` mirrors the transport **active** list into the signed-in user's company. Optional body `{ "companyId": <id> }`; resolution order is explicit id → the user's saved default (`users.defaultCompanyId`) → the user's own `companyId` attribute where present → the single company shared by their managed sectors → the only company in the system. Non-super-admins cannot target a company they do not belong to. The picker is backed by `GET /api/v2/vehicles/sync-companies` (companies the user may choose) and `PUT /api/v2/vehicles/sync-company` (persist the choice), both gated by `permission_any:vehicle.create,vehicle.update`. Rows match on `(companyId, externalTransportId)`; `vehicleNo` falls back `tVehicleNo` → `numberPlate` → `TRANSPORT-{id}` and `registrationNo` falls back `numberPlate` → `tVehicleNo`. Unlinked manual vehicles are adopted by plate/vehicle number, a `(companyId, vehicleNo)` clash keeps the existing local number instead of aborting the run, and transport rows missing from the active list are marked `inactive` (never deleted; manual rows are untouched). An unreachable transport API or an empty/unusable list returns `200` with `data.skipped = true` and makes no changes. Response: `{ message, data: { created, updated, deactivated, total, companyId, skipped, message } }`. The SPA exposes **Profile → Vehicle Sync** below Employee Sync: it syncs immediately when a company is already known, otherwise opens a company picker and saves the choice. Post-login auto-sync has been removed; instead a silent backend scheduled task `scm:sync-employees-and-vehicles` runs employee + vehicle sync for all companies once every 48h (cron `0 0 */2 * *`), logging results only (no user-facing toast).
- **Vehicle name repair (September 2026):** `TransportVehicleEnsureService` no longer writes the generated `TRANSPORT-{id}` fallback over a real `vehicleNo`/`registrationNo`, and it consults the live active list when a provided payload matches the id but carries no vehicle number. `php artisan scm:repair-transport-vehicle-names {--dry-run} {--vehicle=} {--company=}` rewrites existing `TRANSPORT-x` / `{id} — {plate}` `vehicles` rows from the live list and refreshes `quarantine_entries.sourceReference` for repaired rows. On deploy, migration `2026_09_15_130000_dispatch_transport_vehicle_name_repair` queues `RepairTransportVehicleNamesJob` (5-minute delayed dispatch so the queue container is running the new code first), so the server repairs itself during the updater's `migrate --force` — the job re-dispatches itself with a delay if the transport API is unreachable.
