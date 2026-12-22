# syntax=docker/dockerfile:1
# =============================================================================
#  SCM / Supply Chain — production images (Laravel 12 API + Vite/React SPA)
#
#  Build context is the REPOSITORY ROOT (scm/), not this directory:
#      docker build -f deploy/Dockerfile --target app -t scm/app:latest .
#      docker build -f deploy/Dockerfile --target web -t scm/web:latest .
#  (docker compose does this for you — see deploy/docker-compose.yml)
#
#  Stages
#    assets  node:22        -> npm ci + vite build (frontend/dist), no dev server
#    vendor  php:8.3-cli    -> composer install --no-dev --optimize-autoloader
#    app     php:8.3-fpm    -> runtime image for api + queue + scheduler
#    web     nginx:alpine   -> SPA at / plus the /api gateway to api:9000
#
#  Known limitation (pre-existing): server-side PDF rendering uses
#  spatie/browsershot, which needs Node + Chromium in the image. The image does
#  not ship Chromium, so Browsershot-backed PDF endpoints fail at runtime; the
#  browser-side print/PDF views (@react-pdf, react-to-print) are unaffected.
# =============================================================================

ARG PHP_VERSION=8.3
ARG NODE_IMAGE=node:22-alpine
ARG NGINX_IMAGE=nginx:1.27-alpine

# -----------------------------------------------------------------------------
# 1. Front-end (Vite SPA -> frontend/dist)
# -----------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS assets

WORKDIR /app

# playwright is a devDependency (tests/smoke) and Chromium (~300 MB) is never
# used by the Vite build — skip its download so builds stay fast and offline.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    PUPPETEER_SKIP_DOWNLOAD=true \
    npm_config_audit=false \
    npm_config_fund=false

# package-lock.json is in sync with package.json, so `npm ci` is safe.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./

# Same-origin API: with an empty base URL the SPA calls /api/* on its own host
# and nginx forwards that to php-fpm (frontend/src/services/ServiceBase.js
# resolveApiBaseUrl() returns "" in a production build).
ARG VITE_API_BASE_URL=
ARG VITE_PCNS_ENABLED=true
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_PCNS_ENABLED=${VITE_PCNS_ENABLED} \
    NODE_OPTIONS=--max-old-space-size=4096

RUN npm run build \
    && test -f dist/index.html

# -----------------------------------------------------------------------------
# 2. PHP dependencies (no dev packages, optimised autoloader)
# -----------------------------------------------------------------------------
FROM php:${PHP_VERSION}-cli-bookworm AS vendor

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# composer.lock needs these to install (gd/intl/zip/pgsql are runtime deps of
# the app as well). mbstring/curl/openssl/xml are compiled into the base image.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        git unzip libzip-dev libicu-dev libpq-dev \
        libpng-dev libjpeg62-turbo-dev libfreetype6-dev libwebp-dev; \
    docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp; \
    docker-php-ext-install -j"$(nproc)" gd zip intl pdo_pgsql pgsql bcmath; \
    apt-get clean; \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/composer.json backend/composer.lock ./
RUN composer install \
        --no-dev \
        --no-scripts \
        --no-interaction \
        --no-progress \
        --prefer-dist \
        --optimize-autoloader \
        --ignore-platform-req=php

# Full backend source (respects the repository .dockerignore).
COPY backend/ ./

# Re-dump the autoloader against the real sources so the PSR-4 classmap covers
# app/ and database/ (composer's optimized map is built from what is on disk).
RUN composer dump-autoload --no-dev --optimize --no-scripts \
    && rm -rf bootstrap/cache/*.php

# -----------------------------------------------------------------------------
# 3. Runtime: PHP-FPM application image (api / queue / scheduler)
# -----------------------------------------------------------------------------
FROM php:${PHP_VERSION}-fpm-bookworm AS app

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="scm/app" \
      org.opencontainers.image.description="SCM / Supply Chain (Laravel 12 API)" \
      org.opencontainers.image.revision="${GIT_SHA}"

# Runtime PHP extensions:
#   pdo_pgsql/pgsql  shared fleet-postgres
#   gd               product/company image uploads (intervention/image)
#   zip              spreadsheet import/export
#   intl             locale/number formatting
#   bcmath           framework + inventory math helpers
#   opcache          production opcode cache
#   pcntl/posix      queue worker signals + --timeout handling
#   exif             uploaded photo orientation
# procps provides pgrep for the queue/scheduler healthchecks.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        libzip-dev libicu-dev libpq-dev \
        libpng-dev libjpeg62-turbo-dev libfreetype6-dev libwebp-dev \
        procps; \
    docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp; \
    docker-php-ext-install -j"$(nproc)" \
        pdo_pgsql pgsql gd zip intl bcmath opcache pcntl posix exif; \
    apt-get clean; \
    rm -rf /var/lib/apt/lists/*

COPY deploy/php.ini /usr/local/etc/php/conf.d/99-scm.ini
COPY deploy/php-fpm.conf /usr/local/etc/php-fpm.d/zz-scm.conf

WORKDIR /var/www/html

# --chown avoids a second ~500 MB layer that a recursive chown would create.
COPY --from=vendor --chown=www-data:www-data /app /var/www/html

# Laravel needs these at runtime. public/images and public/uploads are shared
# volumes (uploads must survive container recreation); pre-creating the known
# folders here gives the freshly created volumes the right owner (www-data)
# and the layout the upload controllers expect.
RUN set -eux; \
    mkdir -p \
        bootstrap/cache \
        storage/app/private \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        public/images/profile \
        public/images/user \
        public/images/company \
        public/images/employee \
        public/images/product \
        public/images/product_request_items \
        public/images/signature \
        public/images/adjustment \
        public/images/qc_inspections \
        public/uploads/qc_inspections/documents \
        public/uploads/credit_notes/attachments \
        public/uploads/debit_notes/attachments \
        public/uploads/credit-notes \
        public/uploads/debit-notes; \
    chown -R www-data:www-data bootstrap storage public/images public/uploads; \
    printf '%s\n' "${GIT_SHA}" > .scm-image-sha; \
    chown www-data:www-data .scm-image-sha

COPY deploy/docker-entrypoint.sh /usr/local/bin/scm-entrypoint.sh
RUN set -eux; \
    sed -i 's/\r$//' /usr/local/bin/scm-entrypoint.sh; \
    chmod 0755 /usr/local/bin/scm-entrypoint.sh

ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr

# Unprivileged runtime. php-fpm can bind :9000 without root and the fpm master
# logs a harmless "user directive is ignored" notice.
USER www-data

EXPOSE 9000

ENTRYPOINT ["/usr/local/bin/scm-entrypoint.sh"]
CMD ["php-fpm", "-F"]

# -----------------------------------------------------------------------------
# 4. Runtime: nginx edge (SPA + /api gateway + uploads)
# -----------------------------------------------------------------------------
FROM ${NGINX_IMAGE} AS web

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="scm/web" \
      org.opencontainers.image.description="nginx edge for the SCM / Supply Chain demo" \
      org.opencontainers.image.revision="${GIT_SHA}"

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf

# Built SPA. Images/uploads are NOT baked in: they come from the shared volumes
# mounted at /var/www/html/public/{images,uploads} (see compose).
COPY --from=assets /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
