#!/bin/sh
# =============================================================================
#  SCM / Supply Chain — application image entrypoint
#
#  Shared by every service that runs the `scm/app` image:
#    api       php-fpm -F                     -> wait for DB, prepare, serve
#    queue     php artisan queue:work ...     -> wait for DB + jobs table, work
#    scheduler php artisan schedule:work      -> wait for DB, run the schedule
#
#  It only runs migrations when RUN_MIGRATIONS=true; in the fleet the
#  provisioner owns `php artisan migrate --force` / `db:seed --force` and the
#  template ships RUN_MIGRATIONS=false.
# =============================================================================
set -eu

log() { printf 'scm-entrypoint: %s\n' "$*" >&2; }

# -----------------------------------------------------------------------------
#  APP_KEY
#
#  Laravel needs exactly 32 bytes (or "base64:" + 32 bytes). The fleet
#  provisioner generates secrets as 32 random bytes hex-encoded (64 chars),
#  which Laravel rejects with "Unsupported cipher or incorrect key length".
#  Derive a stable, valid key from whatever was injected; the value is
#  deterministic so sessions/cookies stay valid across container recreations.
# -----------------------------------------------------------------------------
normalize_app_key() {
  php -r '
$key = getenv("APP_KEY");
if ($key === false || $key === "") {
    fwrite(STDERR, "APP_KEY is empty\n");
    exit(1);
}
if (strncmp($key, "base64:", 7) === 0) {
    $raw = base64_decode(substr($key, 7), true);
    if ($raw !== false && strlen($raw) === 32) {
        echo $key;
        exit(0);
    }
} elseif (strlen($key) === 32) {
    echo $key;
    exit(0);
}
echo "base64:" . base64_encode(hash("sha256", $key, true));
'
}

if [ -z "${APP_KEY:-}" ]; then
  log "APP_KEY is required (deploy/.env or the fleet-injected value)"
  exit 1
fi

if ! normalized_key="$(normalize_app_key)"; then
  log "APP_KEY could not be normalised - refusing to start"
  exit 1
fi
if [ "$normalized_key" != "$APP_KEY" ]; then
  log "APP_KEY is not a valid Laravel key; derived a stable base64 key from the injected value"
fi
APP_KEY="$normalized_key"
export APP_KEY

# -----------------------------------------------------------------------------
#  JWT_SECRET — php-open-source-saver/jwt-auth signs every API token with it.
#  A missing/empty value makes every login fail with a 500, so refuse early.
# -----------------------------------------------------------------------------
if [ -z "${JWT_SECRET:-}" ]; then
  log "JWT_SECRET is required (deploy/.env or the fleet-injected value)"
  exit 1
fi

# -----------------------------------------------------------------------------
#  Database probes (plain PDO, no framework bootstrap needed)
# -----------------------------------------------------------------------------
db_ready() {
  php -r '
$driver = getenv("DB_CONNECTION") ?: "pgsql";
$host   = getenv("DB_HOST") ?: "fleet-postgres";
$port   = getenv("DB_PORT") ?: ($driver === "pgsql" ? "5432" : "3306");
$name   = getenv("DB_DATABASE") ?: "";
$dsn    = ($driver === "pgsql" ? "pgsql:" : "mysql:") . "host={$host};port={$port};dbname={$name}";
try {
    new PDO($dsn, (string) getenv("DB_USERNAME"), (string) getenv("DB_PASSWORD"), [PDO::ATTR_TIMEOUT => 3]);
    exit(0);
} catch (Throwable $e) {
    exit(1);
}
' 2>/dev/null
}

table_ready() {
  SCM_WAIT_TABLE="$1" php -r '
$table  = getenv("SCM_WAIT_TABLE") ?: "jobs";
$host   = getenv("DB_HOST") ?: "fleet-postgres";
$port   = getenv("DB_PORT") ?: "5432";
$name   = getenv("DB_DATABASE") ?: "";
$dsn    = "pgsql:host={$host};port={$port};dbname={$name}";
try {
    $pdo = new PDO($dsn, (string) getenv("DB_USERNAME"), (string) getenv("DB_PASSWORD"), [PDO::ATTR_TIMEOUT => 3]);
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ?");
    $stmt->execute([$table]);
    exit(((int) $stmt->fetchColumn()) > 0 ? 0 : 1);
} catch (Throwable $e) {
    exit(1);
}
' 2>/dev/null
}

table_ready_jobs() {
  table_ready jobs
}

# wait_for <probe> <max-attempts> <label>
wait_for() {
  fn="$1"
  attempts="$2"
  label="$3"
  n=0
  while [ "$n" -lt "$attempts" ]; do
    if "$fn"; then
      if [ "$n" -gt 0 ]; then
        log "$label is ready (after $((n * 2))s)"
      fi
      return 0
    fi
    n=$((n + 1))
    if [ "$n" -eq 1 ] || [ $((n % 10)) -eq 0 ]; then
      log "waiting for $label (${n}/${attempts})"
    fi
    sleep 2
  done
  return 1
}

# -----------------------------------------------------------------------------
#  Laravel housekeeping
# -----------------------------------------------------------------------------
prepare_application() {
  # bootstrap/cache/*.php is not baked into the image (the build context
  # excludes bootstrap/cache); regenerate the package manifest so the first
  # request is not slower.
  php artisan package:discover --no-interaction >/dev/null 2>&1 \
    || log "package:discover failed - continuing"

  # public/storage -> storage/app/public (idempotent, best effort).
  php artisan storage:link --no-interaction >/dev/null 2>&1 || true

  # Config / view cache. `route:cache` is attempted but not fatal: routes/web.php
  # (and the /api/health probe) use Closures, which Laravel cannot serialise.
  php artisan config:cache --no-interaction >/dev/null 2>&1 \
    || log "config:cache failed - continuing with per-request config"
  php artisan view:cache --no-interaction >/dev/null 2>&1 \
    || log "view:cache failed - continuing with runtime view compilation"
  if ! php artisan route:cache --no-interaction >/dev/null 2>&1; then
    log "route:cache skipped (closure routes) - routes resolve at runtime"
    rm -f bootstrap/cache/routes-v7.php >/dev/null 2>&1 || true
  fi
}

# -----------------------------------------------------------------------------
#  Role dispatch
# -----------------------------------------------------------------------------
case "${1:-}" in
  php-fpm*)
    role="fpm"
    ;;
  php)
    role="cli"
    ;;
  *)
    role="exec"
    ;;
esac

db_ok=1
if [ "$role" != "exec" ]; then
  if ! wait_for db_ready 60 "database ${DB_HOST:-fleet-postgres}:${DB_PORT:-5432}/${DB_DATABASE:-?}"; then
    # Do not crash: keep the container up so /api/health, logs and the fleet UI
    # stay observable. Login/migrations will fail until the DB is reachable.
    log "database is not reachable yet - starting anyway"
    db_ok=0
  fi
fi

if [ "$db_ok" = "1" ] && [ "$role" = "cli" ] && [ "${2:-}" = "artisan" ] && [ "${3:-}" = "queue:work" ]; then
  # The fleet runs migrations after `up`, so the jobs table may not exist yet.
  # Wait for it instead of crash-looping the worker.
  if ! wait_for table_ready_jobs 150 "the queue table (jobs)"; then
    log "the jobs table is still missing - the worker will retry on restart"
  fi
fi

if [ "$role" = "fpm" ]; then
  prepare_application

  if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
    log "RUN_MIGRATIONS=true - running php artisan migrate --force"
    if ! php artisan migrate --force --no-interaction; then
      log "migrations failed - continuing (fleet owns the migration log)"
    fi
  fi
fi

if [ "$role" = "cli" ]; then
  php artisan package:discover --no-interaction >/dev/null 2>&1 || true
fi

if [ "$role" != "exec" ] && [ -n "${SCM_PRINT_RUNTIME:-}" ]; then
  log "APP_ENV=${APP_ENV:-} APP_DEBUG=${APP_DEBUG:-} DB_HOST=${DB_HOST:-} image=$(cat .scm-image-sha 2>/dev/null || echo unknown)"
fi

exec "$@"
