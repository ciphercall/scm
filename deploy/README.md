# SCM / Supply Chain — fleet deploy layer

Docker images and a docker-compose stack for the SCM monorepo
(`backend/` = Laravel 12 API, `frontend/` = React + Vite SPA), written for the
on-demand fleet gatekeeper: one loopback-bound stack per product, no database
container, secrets injected at provision time.

```
deploy/
├── docker-compose.yml        base stack (api, queue, scheduler, web)
├── docker-compose.fleet.yml  fleet override (image pins, labels, caps, logs)
├── .env.example              fleet env TEMPLATE (rendered to .env by the fleet)
├── Dockerfile                multi-stage: assets -> vendor -> app -> web
├── nginx.conf                SPA + /api gateway + /images + /uploads + /health
├── docker-entrypoint.sh      APP_KEY/JWT_SECRET guard, DB wait, caches, migrate
├── php.ini                   production PHP settings
├── php-fpm.conf              php-fpm pool (6 children, unprivileged)
└── README.md                 this file
```

## Stack

```
                    127.0.0.1:${WEB_PORT:-8109}
                              │
                            web  (nginx:1.27-alpine)
                     ┌────────┴─────────────────────────┐
                SPA (frontend/dist)            /api → fastcgi
                     │                                │
          /images, /uploads                 api (php:8.3-fpm, :9000)  ← scm/app
          (shared volumes)                        ├── queue     (php artisan queue:work database)
                                                  └── scheduler (php artisan schedule:work)
                                                          │
                                            fleet-postgres (shared, `fleet-net`)
```

* **No database, pgadmin or updater container.** The fleet owns the database:
  `database.mode=shared`, engine `postgres`, database/role `scm`, and injects
  `DB_CONNECTION/DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD`.
* **`scheduler` runs by default.** The previous production bundle gated it
  behind `profiles: [scheduler]`, which silently disabled the hourly
  `app:escalate-overdue-approvals` schedule.
* **Volumes survive `compose down`** because they carry explicit names:
  `scm-public-images`, `scm-public-uploads`, `scm-storage`.

| Service | Image | Command | Caps (fleet override) |
|---|---|---|---|
| `api` | `scm/app:${FLEET_IMAGE_TAG}` | `php-fpm -F` | 1024m / 1.0 cpu / 256 pids |
| `queue` | `scm/app:${FLEET_IMAGE_TAG}` | `php artisan queue:work database --sleep=3 --tries=1 --timeout=900` | 384m / 0.5 cpu / 256 pids |
| `scheduler` | `scm/app:${FLEET_IMAGE_TAG}` | `php artisan schedule:work` | 256m / 0.25 cpu / 128 pids |
| `web` | `scm/web:${FLEET_IMAGE_TAG}` | `nginx -g 'daemon off;'` | 256m / 0.5 cpu / 128 pids |

All services join the external network `fleet-net` and cap their json-file logs
at 10 MB × 3 files.

## Ports and health

| Surface | URL |
|---|---|
| Published port (loopback only) | `http://127.0.0.1:8109` (`WEB_PORT`) |
| Fleet/registry health | `http://127.0.0.1:8109/api/health` → `200 {"ok":true}` (Laravel `routes/api.php`, unauthenticated) |
| Container health (nginx) | `http://127.0.0.1:8109/health` → `200 ok` |
| Laravel built-in | `/up` (framework health endpoint) |
| Public hostname | `https://scm.ciphercall.dev` (registry) |

`/api/health` intentionally touches no database or cache, so it answers while
the stack is still warming.

## URL conventions (unchanged from the original gateway)

* `/` → SPA with history fallback (`try_files $uri $uri/ /index.html`).
* `/api`, `/api/*` → php-fpm **with the `/api` prefix preserved**
  (`REQUEST_URI` is forwarded verbatim; Laravel mounts `routes/api.php` under
  `/api`, so `/api/v2/...` and `/api/health` resolve directly).
* `/images/*`, `/uploads/*` → shared volumes, served as static files.
* `/health` → static 200 (probes); `/assets/*`, `/sw.js`, `/manifest.webmanifest`
  get the right cache headers.

The SPA is built with an **empty `VITE_API_BASE_URL`**, so
`frontend/src/services/ServiceBase.js` resolves the API base to `""` in a
production build and every request is same-origin (`/api/v2/...`). No CORS is
needed for the SPA itself; `CORS_ALLOWED_ORIGINS` only matters for other
browser origins.

## Environment

The fleet renders `deploy/.env` from `deploy/.env.example`
(`on-demand-gatekeeper/src/fleet/secrets.js::renderEnv`):

* `APP_KEY` — generated, written as `base64:<32 bytes>`; the entrypoint also
  accepts a raw 32-char/64-hex value and derives a stable `base64:` key.
* `JWT_SECRET` — generated, plain; required by
  `php-open-source-saver/jwt-auth`.
* `DB_*` — the shared fleet database.
* Everything else is copied verbatim from the template.

| Group | Keys |
|---|---|
| App | `APP_NAME` (`"Supply Chain"`), `APP_ENV`, `APP_DEBUG`, `APP_URL`, `FRONTEND_URL`, `APP_KEY`, `JWT_SECRET` |
| Logging | `LOG_CHANNEL=stderr`, `LOG_LEVEL`, `LOG_DEPRECATIONS_CHANNEL` |
| Database | `DB_CONNECTION=pgsql`, `DB_HOST`, `DB_PORT`, `DB_DATABASE=scm`, `DB_USERNAME=scm`, `DB_PASSWORD` |
| Sessions / cache / queue | `SESSION_DRIVER=file`, `SESSION_LIFETIME`, `SESSION_SECURE_COOKIE`, `CACHE_DRIVER=file`, `QUEUE_CONNECTION=database`, `FILESYSTEM_DISK=local` |
| Proxy / CORS | `TRUSTED_PROXIES=*`, `CORS_ALLOWED_ORIGINS`, `CORS_ALLOWED_ORIGIN_PATTERNS` |
| Demo safety | `MAIL_MAILER=log`, `HRM_*`, `TRANSPORT_*`, `SALES_SYNC_ENABLED=false`, `SALES_*` |
| Fleet glue | `RUN_MIGRATIONS=false`, `WEB_PORT=8109`, `FLEET_IMAGE_TAG`, `GIT_SHA` |

**Why file cache/sessions:** this schema has no `sessions` or `cache` table
(the migrations only create `jobs`, `job_batches` and `failed_jobs`), so
`CACHE_DRIVER`/`SESSION_DRIVER` stay on `file` (state lives on the shared
`scm-storage` volume) — exactly like the original deployment. `QUEUE_CONNECTION`
is `database`.

## Lifecycle (owned by the fleet, not the image)

1. `git fetch` / `reset --hard` the repo.
2. Render `deploy/.env`; create the `scm` role/database on `fleet-postgres`.
3. Build `scm/app:<sha>` and `scm/web:<sha>` (`GIT_SHA` build arg).
4. `docker compose -f docker-compose.yml -f docker-compose.fleet.yml
   --env-file .env -p scm up -d --force-recreate`.
5. `php artisan migrate --force`, then `php artisan db:seed --force`
   (`seedMode: if-empty`). The registered seeders cover RBAC/roles, workflow,
   warehouse/UOM/tax masters and the demo users (`admin@demo.local`).
6. Poll `http://127.0.0.1:8109/api/health`.

The image entrypoint never migrates unless `RUN_MIGRATIONS=true`. Migrations are
idempotent (`php artisan migrate --force`), so a re-run on wake is safe.

## Manual use

```sh
cd deploy
cp .env.example .env
# fill APP_KEY (32 bytes / base64:), JWT_SECRET and DB_PASSWORD
docker compose -f docker-compose.yml --env-file .env up -d --build
curl -s http://127.0.0.1:8109/api/health          # {"ok":true}
docker compose -f docker-compose.yml --env-file .env logs -f api
```

Images can also be built directly from the repository root:

```sh
docker build -f deploy/Dockerfile --target app -t scm/app:latest .
docker build -f deploy/Dockerfile --target web -t scm/web:latest .
```

## Known limitations (pre-existing)

* **Server-side PDF via Browsershot needs Chromium.** `spatie/browsershot`
  (and the `spatie/laravel-pdf` wrapper) shell out to Node + headless Chromium,
  which are not in the image. Those PDF routes fail at runtime; the client-side
  print/PDF views (`@react-pdf/renderer`, `react-to-print`) work normally.
* **Outbound integrations are disabled on the demo.** `SALES_SYNC_ENABLED=false`
  and `HRM_SECTOR_SYNC_ENABLED=false`; the cross-project URLs point at the
  generic `*.ciphercall.dev` hosts and are only used when re-enabled.
* **`storage/` is a shared volume**, so `php artisan config:cache` output stays
  per-container (it is regenerated on every start, which is what the fleet
  wants because the env changes per deployment).
* The queue connection hard-codes `retry_after = 90` (`config/queue.php`) while
  the worker runs with `--timeout=900`. With a single worker this is harmless,
  but a job that runs longer than 90s would be re-delivered if a second worker
  were added. Left unchanged (business configuration).

## PCNS notifications (fleet)

This app runs against its own isolated PCNS hub, fleet entry `pcns-scm` (`https://pcns-scm.ciphercall.dev`, upstream 8117/8118-style port range 8115-8118). The app's fleet entry sets `PCNS_ENABLED=true`, `PCNS_SANDBOX=false`, `PCNS_APP_CODE=scm_demo`, `PCNS_URL`, `PCNS_KEY_ID`, `PCNS_REVERB_URL`, `PCNS_REVERB_KEY`, `PCNS_FRONTEND_ORIGIN` and shares `PCNS_SECRET` with the hub entry via the gatekeeper `env.secretRefs` mechanism (`/opt/fleet/secrets/pcns_scm_secret`).

- `VITE_PCNS_ENABLED` is a build-time flag (defaults to `true` in `deploy/Dockerfile` and the web build args) so the SPA uses the live inbox; set `false` to keep the demo inbox.
- After the first deploy/warm, run the one-off bootstrap inside the api container: `php artisan pcns:bootstrap` (syncs routes/event-types + user/company catalog). Add `--demo` on the demo to enable demo rules and seed a sample notification.
- The scheduler container runs `pcns:dispatch`, `pcns:reminders`, `pcns:scan` and `pcns:sync-catalog`.
- Hub contract and operations: https://github.com/ciphercall/pcns (`docs/INTEGRATION_GUIDE.md`, `docs/OPERATIONS.md`). Project runbook lives in the office repo's `docs/PCNS_*.md`.