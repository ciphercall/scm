<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Phase C performance migration: convert the two heaviest stock-dashboard
 * aggregate views from regular VIEWs into MATERIALIZED VIEWs and add the
 * unique indexes needed for `REFRESH MATERIALIZED VIEW CONCURRENTLY`.
 *
 * - view_scm_stock_sector_summary  -> per (companyId, productId, sectorId)
 * - view_scm_stock_pressure_points -> per (companyId)
 *
 * The SQL bodies are kept identical to migration 2026_04_07_140000 so consumer
 * code (StockDashboardController, ScmReportingWorkspaceService) continues to
 * select the same column set with no resource changes.
 *
 * `view_scm_expiring_stock` is intentionally left as a regular view because it
 * is queried with per-request `daysToExpiry` ranges; pressure_points's CTE
 * still references it, which is fine because the view is re-evaluated at
 * REFRESH time inside the MV definition.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Drop in dependency order: pressure_points depends on expiring_stock.
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_pressure_points');
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_sector_summary');

        DB::statement(<<<'SQL'
CREATE MATERIALIZED VIEW view_scm_stock_sector_summary AS
SELECT
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    SUM(s.quantity) AS "totalQty",
    SUM(s."reservedQty") AS "totalReserved",
    SUM(s."availableQty") AS "totalAvailable",
    SUM(s."inTransitQty") AS "totalInTransit",
    SUM(s."onOrderQty") AS "totalOnOrder",
    SUM(s."totalValue") AS "totalValue"
FROM stocks s
LEFT JOIN products p ON p.id = s."productId"
LEFT JOIN sectors sec ON sec.id = s."sectorId"
WHERE s.deleted_at IS NULL
GROUP BY
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text),
    COALESCE(p."productId", 'SKU-' || s."productId"::text),
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text)
WITH DATA
SQL);

        // Unique index required for REFRESH MATERIALIZED VIEW CONCURRENTLY.
        DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS view_scm_stock_sector_summary_unique_idx ON view_scm_stock_sector_summary ("companyId", "productId", "sectorId")');
        DB::statement('CREATE INDEX IF NOT EXISTS view_scm_stock_sector_summary_company_idx ON view_scm_stock_sector_summary ("companyId")');

        DB::statement(<<<'SQL'
CREATE MATERIALIZED VIEW view_scm_stock_pressure_points AS
WITH company_scope AS (
    SELECT DISTINCT s."companyId"
    FROM stocks s
    WHERE s.deleted_at IS NULL

    UNION

    SELECT DISTINCT sa."companyId"
    FROM stock_alerts sa
),
active_alerts AS (
    SELECT
        sa."companyId",
        sa."alertType",
        sa."productId",
        ROW_NUMBER() OVER (
            PARTITION BY sa."companyId", sa."alertType"
            ORDER BY sa.created_at DESC, sa.id DESC
        ) AS "alertRank"
    FROM stock_alerts sa
    WHERE sa.status = 'active'
        AND COALESCE(sa."isSnoozed", false) = false
),
alert_rollup AS (
    SELECT
        aa."companyId",
        COUNT(*) AS "activeAlertCount",
        COUNT(*) FILTER (WHERE aa."alertType" = 'low_stock') AS "lowStockCount",
        MAX(
            CASE
                WHEN aa."alertType" = 'low_stock' AND aa."alertRank" = 1
                THEN COALESCE(p."productName", p."productId", 'Product ' || aa."productId"::text)
            END
        ) AS "lowStockProductName"
    FROM active_alerts aa
    LEFT JOIN products p ON p.id = aa."productId"
    GROUP BY aa."companyId"
),
expiring_rollup AS (
    SELECT
        expiring."companyId",
        COUNT(*) AS "expiringCount",
        MAX(CASE WHEN expiring."expiryRank" = 1 THEN expiring."productName" END) AS "expiringProductName"
    FROM (
        SELECT
            ves."companyId",
            ves."productName",
            ROW_NUMBER() OVER (
                PARTITION BY ves."companyId"
                ORDER BY ves."daysToExpiry" ASC NULLS LAST, ves."stockId" ASC
            ) AS "expiryRank"
        FROM view_scm_expiring_stock ves
        WHERE ves."daysToExpiry" BETWEEN 0 AND 30
    ) expiring
    GROUP BY expiring."companyId"
),
active_reservations AS (
    SELECT
        stock."companyId",
        sr."documentNo",
        sr."reservedQty",
        COALESCE(sr."pendingQty", GREATEST(sr."reservedQty" - sr."issuedQty", 0)) AS "remainingQty",
        ROW_NUMBER() OVER (
            PARTITION BY stock."companyId"
            ORDER BY sr.created_at DESC, sr.id DESC
        ) AS "reservationRank"
    FROM stock_reservations sr
    INNER JOIN stocks stock ON stock.id = sr."stockId" AND stock.deleted_at IS NULL
    WHERE sr.deleted_at IS NULL
        AND sr.status IN ('active', 'partially_issued')
        AND (sr."expiresAt" IS NULL OR sr."expiresAt" >= NOW())
),
reservation_rollup AS (
    SELECT
        ar."companyId",
        COUNT(*) AS "activeReservationCount",
        COALESCE(SUM(ar."reservedQty"), 0) AS "reservedQty",
        COALESCE(SUM(ar."remainingQty"), 0) AS "remainingQty",
        MAX(CASE WHEN ar."reservationRank" = 1 THEN ar."documentNo" END) AS "reservationDocumentNo"
    FROM active_reservations ar
    GROUP BY ar."companyId"
)
SELECT
    scope."companyId",
    COALESCE(alert_rollup."activeAlertCount", 0) AS "activeAlertCount",
    COALESCE(alert_rollup."lowStockCount", 0) AS "lowStockCount",
    COALESCE(alert_rollup."lowStockProductName", '') AS "lowStockProductName",
    COALESCE(expiring_rollup."expiringCount", 0) AS "expiringCount",
    COALESCE(expiring_rollup."expiringProductName", '') AS "expiringProductName",
    COALESCE(reservation_rollup."activeReservationCount", 0) AS "activeReservationCount",
    COALESCE(reservation_rollup."reservedQty", 0) AS "reservedQty",
    COALESCE(reservation_rollup."remainingQty", 0) AS "remainingQty",
    COALESCE(reservation_rollup."reservationDocumentNo", '') AS "reservationDocumentNo"
FROM company_scope scope
LEFT JOIN alert_rollup ON alert_rollup."companyId" = scope."companyId"
LEFT JOIN expiring_rollup ON expiring_rollup."companyId" = scope."companyId"
LEFT JOIN reservation_rollup ON reservation_rollup."companyId" = scope."companyId"
WITH DATA
SQL);

        DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS view_scm_stock_pressure_points_unique_idx ON view_scm_stock_pressure_points ("companyId")');
    }

    public function down(): void
    {
        DB::statement('DROP MATERIALIZED VIEW IF EXISTS view_scm_stock_pressure_points');
        DB::statement('DROP MATERIALIZED VIEW IF EXISTS view_scm_stock_sector_summary');

        // Re-create as regular VIEWs to keep callers working after a rollback.
        DB::statement(<<<'SQL'
CREATE VIEW view_scm_stock_sector_summary AS
SELECT
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    SUM(s.quantity) AS "totalQty",
    SUM(s."reservedQty") AS "totalReserved",
    SUM(s."availableQty") AS "totalAvailable",
    SUM(s."inTransitQty") AS "totalInTransit",
    SUM(s."onOrderQty") AS "totalOnOrder",
    SUM(s."totalValue") AS "totalValue"
FROM stocks s
LEFT JOIN products p ON p.id = s."productId"
LEFT JOIN sectors sec ON sec.id = s."sectorId"
WHERE s.deleted_at IS NULL
GROUP BY
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text),
    COALESCE(p."productId", 'SKU-' || s."productId"::text),
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text)
SQL);

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_stock_pressure_points AS
WITH company_scope AS (
    SELECT DISTINCT s."companyId"
    FROM stocks s
    WHERE s.deleted_at IS NULL

    UNION

    SELECT DISTINCT sa."companyId"
    FROM stock_alerts sa
),
active_alerts AS (
    SELECT
        sa."companyId",
        sa."alertType",
        sa."productId",
        ROW_NUMBER() OVER (
            PARTITION BY sa."companyId", sa."alertType"
            ORDER BY sa.created_at DESC, sa.id DESC
        ) AS "alertRank"
    FROM stock_alerts sa
    WHERE sa.status = 'active'
        AND COALESCE(sa."isSnoozed", false) = false
),
alert_rollup AS (
    SELECT
        aa."companyId",
        COUNT(*) AS "activeAlertCount",
        COUNT(*) FILTER (WHERE aa."alertType" = 'low_stock') AS "lowStockCount",
        MAX(
            CASE
                WHEN aa."alertType" = 'low_stock' AND aa."alertRank" = 1
                THEN COALESCE(p."productName", p."productId", 'Product ' || aa."productId"::text)
            END
        ) AS "lowStockProductName"
    FROM active_alerts aa
    LEFT JOIN products p ON p.id = aa."productId"
    GROUP BY aa."companyId"
),
expiring_rollup AS (
    SELECT
        expiring."companyId",
        COUNT(*) AS "expiringCount",
        MAX(CASE WHEN expiring."expiryRank" = 1 THEN expiring."productName" END) AS "expiringProductName"
    FROM (
        SELECT
            ves."companyId",
            ves."productName",
            ROW_NUMBER() OVER (
                PARTITION BY ves."companyId"
                ORDER BY ves."daysToExpiry" ASC NULLS LAST, ves."stockId" ASC
            ) AS "expiryRank"
        FROM view_scm_expiring_stock ves
        WHERE ves."daysToExpiry" BETWEEN 0 AND 30
    ) expiring
    GROUP BY expiring."companyId"
),
active_reservations AS (
    SELECT
        stock."companyId",
        sr."documentNo",
        sr."reservedQty",
        COALESCE(sr."pendingQty", GREATEST(sr."reservedQty" - sr."issuedQty", 0)) AS "remainingQty",
        ROW_NUMBER() OVER (
            PARTITION BY stock."companyId"
            ORDER BY sr.created_at DESC, sr.id DESC
        ) AS "reservationRank"
    FROM stock_reservations sr
    INNER JOIN stocks stock ON stock.id = sr."stockId" AND stock.deleted_at IS NULL
    WHERE sr.deleted_at IS NULL
        AND sr.status IN ('active', 'partially_issued')
        AND (sr."expiresAt" IS NULL OR sr."expiresAt" >= NOW())
),
reservation_rollup AS (
    SELECT
        ar."companyId",
        COUNT(*) AS "activeReservationCount",
        COALESCE(SUM(ar."reservedQty"), 0) AS "reservedQty",
        COALESCE(SUM(ar."remainingQty"), 0) AS "remainingQty",
        MAX(CASE WHEN ar."reservationRank" = 1 THEN ar."documentNo" END) AS "reservationDocumentNo"
    FROM active_reservations ar
    GROUP BY ar."companyId"
)
SELECT
    scope."companyId",
    COALESCE(alert_rollup."activeAlertCount", 0) AS "activeAlertCount",
    COALESCE(alert_rollup."lowStockCount", 0) AS "lowStockCount",
    COALESCE(alert_rollup."lowStockProductName", '') AS "lowStockProductName",
    COALESCE(expiring_rollup."expiringCount", 0) AS "expiringCount",
    COALESCE(expiring_rollup."expiringProductName", '') AS "expiringProductName",
    COALESCE(reservation_rollup."activeReservationCount", 0) AS "activeReservationCount",
    COALESCE(reservation_rollup."reservedQty", 0) AS "reservedQty",
    COALESCE(reservation_rollup."remainingQty", 0) AS "remainingQty",
    COALESCE(reservation_rollup."reservationDocumentNo", '') AS "reservationDocumentNo"
FROM company_scope scope
LEFT JOIN alert_rollup ON alert_rollup."companyId" = scope."companyId"
LEFT JOIN expiring_rollup ON expiring_rollup."companyId" = scope."companyId"
LEFT JOIN reservation_rollup ON reservation_rollup."companyId" = scope."companyId"
SQL);
    }
};
