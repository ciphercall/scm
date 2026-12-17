# SCM — Supply Chain Management

A procurement-to-payment supply-chain platform: product and vendor masters,
purchase requisitions → quotations → purchase orders, goods receipt (GRN), QC
and putaway, stock/transfer/issue/return, wastage & disposal, warranty and
quarantine/repair flows, production (BOM, work orders, output), cycle counts and
reconciliation, payments and ledgers, plus reporting/print surfaces.

* **Backend** — Laravel 12 on PHP 8.3, PostgreSQL, JWT auth, modular service
  layer (`backend/`).
* **Frontend** — React 18 + Vite SPA with a PDF/print layer
  (`@react-pdf/renderer`, `react-to-print`) (`frontend/`).
* **Deploy** — Docker images + a fleet-ready compose stack (`deploy/`).

```
scm/
├── backend/    Laravel 12 API (routes/api.php, app/Services, database/migrations)
├── frontend/   React + Vite SPA (src/pages, src/services, src/components/printing)
├── deploy/     Dockerfile, compose stack, nginx gateway, entrypoint, env template
├── .gitignore
└── .dockerignore
```

## Quick start (local)

**Backend**

```sh
cd backend
composer install
cp .env.example .env
php artisan key:generate
# set DB_* to a PostgreSQL database, then
php artisan migrate --force
php artisan db:seed --force          # roles/RBAC, workflow, masters, demo users
php artisan serve                    # http://127.0.0.1:8000
```

The seeded super-admin is `admin@demo.local`; override the password for any
shared environment.

**Frontend**

```sh
cd frontend
npm ci
npm run dev                          # http://127.0.0.1:5173 (proxies /api to :8003)
```

`VITE_API_BASE_URL` selects the API origin. Left empty in a production build,
the SPA calls its own origin (`/api/v2/...`), which is how the shipped image
runs: nginx serves the bundle and forwards `/api` to php-fpm.

## Deploy

`deploy/` holds the fleet deployment layer — see
[`deploy/README.md`](deploy/README.md) for the stack diagram, service/resource
caps, the environment contract and lifecycle. Short version:

```sh
cd deploy
docker compose -f docker-compose.yml -f docker-compose.fleet.yml \
  --env-file .env -p scm up -d
curl -s http://127.0.0.1:8109/api/health      # {"ok":true}
```

| Surface | URL |
|---|---|
| Published port | `127.0.0.1:8109` (`WEB_PORT`) |
| Health probe | `/api/health` → `200 {"ok":true}` |
| Built-in probe | `/health` (nginx static) |
| Database | shared PostgreSQL, database/role `scm` |

## Configuration

All configuration is environment driven (`backend/config/*`); `backend/.env.example`
documents the local keys and `deploy/.env.example` the production/fleet keys.

Integration surfaces are optional and default to the platform's generic hosts:

| Key | Purpose |
|---|---|
| `HRM_API_BASE_URL` / `HRM_BASE_URL` | employee + sector master sync |
| `TRANSPORT_API_BASE_URL` | vehicle/driver lookups |
| `SALES_API_BASE_URL` | vendor payable ledger and invoice posting |
| `SALES_SYNC_ENABLED` | set `false` to disable outbound sales writes |
| `CORS_ALLOWED_ORIGINS` | extra browser origins (the SPA is same-origin) |
| `TRUSTED_PROXIES` | proxy IPs to trust (`*` behind the fleet gatekeeper) |

## Data migration / one-off scripts

`backend/scripts/` contains historical, product-agnostic data tools (legacy
catalogue imports, taxonomies, stock verifications). They are operator scripts,
not part of the runtime; each file documents its own CLI usage.
`backend/docs/` describes the batch-by-batch implementation history and the
per-module data-import procedures.

## Testing

```sh
cd backend  && php artisan test
cd frontend && npm run build        # must exit 0
cd frontend && node tests/unit/errorEnvelope.test.mjs
```

The Playwright smoke suites under `frontend/tests/smoke/` expect a running API
and a seeded database; their default login is `admin@demo.local` and can be
overridden per suite with the `BATCH*_EMAIL` / `BATCH*_PASSWORD` variables.

## Licence

ISC (frontend) / MIT (backend) as declared in the respective package manifests.
