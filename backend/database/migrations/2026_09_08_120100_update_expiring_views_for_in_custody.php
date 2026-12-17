<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Expose "stockPool" on view_scm_expiring_stock and make the
 * view_scm_stock_pressure_points expiring rollup count only issuable
 * (available-pool) stock — in-custody, quarantine and other non-live
 * pools must not inflate the expiring-soon pressure count.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        if (Schema::hasColumn('stocks', 'uom')) {
            return;
        }

        // Phase C may have materialized pressure_points — preserve the same
        // kind so REFRESH MATERIALIZED VIEW keeps working there. NOTE:
        // DROP ... IF EXISTS still raises 42809 when the object exists with
        // the wrong kind, so detect relkind first.
        $pressureKind = DB::table('pg_class')
            ->join('pg_namespace', 'pg_class.relnamespace', '=', 'pg_namespace.oid')
            ->where('pg_class.relname', 'view_scm_stock_pressure_points')
            ->where('pg_namespace.nspname', 'public')
            ->value('pg_class.relkind');

        $pressureWasMatview = $pressureKind === 'm';

        if ($pressureWasMatview) {
            DB::statement('DROP MATERIALIZED VIEW view_scm_stock_pressure_points');
        } elseif ($pressureKind === 'v') {
            DB::statement('DROP VIEW view_scm_stock_pressure_points');
        }

        $expiringKind = DB::table('pg_class')
            ->join('pg_namespace', 'pg_class.relnamespace', '=', 'pg_namespace.oid')
            ->where('pg_class.relname', 'view_scm_expiring_stock')
            ->where('pg_namespace.nspname', 'public')
            ->value('pg_class.relkind');

        if ($expiringKind === 'm') {
            DB::statement('DROP MATERIALIZED VIEW view_scm_expiring_stock');
        } elseif ($expiringKind === 'v') {
            DB::statement('DROP VIEW view_scm_expiring_stock');
        }

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_expiring_stock AS
SELECT
    s.id AS "stockId",
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    s.quantity,
    s."reservedQty",
    s."availableQty",
    s."inTransitQty",
    s."onOrderQty",
    s."uomId",
    COALESCE(u.name, '') AS uom,
    s."batchNo",
    s."lotNo",
    s."serialNo",
    s."manufactureDate",
    s."expiryDate",
    (s."expiryDate" - CURRENT_DATE) AS "daysToExpiry",
    s."unitCost",
    s."totalValue",
    s."stockPool",
    s."stockCondition",
    s.status,
    s."lastMovementAt",
    s."lastMovementType",
    s.created_at,
    s.updated_at
FROM stocks s
LEFT JOIN products p ON p.id = s."productId"
LEFT JOIN sectors sec ON sec.id = s."sectorId"
LEFT JOIN units u ON u.id = s."uomId"
WHERE s.deleted_at IS NULL
    AND s."expiryDate" IS NOT NULL
SQL);

        $pressureCreate = $pressureWasMatview ? 'CREATE MATERIALIZED VIEW' : 'CREATE VIEW';

        DB::statement($pressureCreate . <<<'SQL'
 view_scm_stock_pressure_points AS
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
            AND ves."stockPool" = 'available'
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

        if ($pressureWasMatview) {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS view_scm_stock_pressure_points_unique_idx ON view_scm_stock_pressure_points ("companyId")');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql' || Schema::hasColumn('stocks', 'uom')) {
            return;
        }

        foreach (['view_scm_stock_pressure_points', 'view_scm_expiring_stock'] as $viewName) {
            $kind = DB::table('pg_class')
                ->join('pg_namespace', 'pg_class.relnamespace', '=', 'pg_namespace.oid')
                ->where('pg_class.relname', $viewName)
                ->where('pg_namespace.nspname', 'public')
                ->value('pg_class.relkind');

            if ($kind === 'm') {
                DB::statement("DROP MATERIALIZED VIEW {$viewName}");
            } elseif ($kind === 'v') {
                DB::statement("DROP VIEW {$viewName}");
            }
        }

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_expiring_stock AS
SELECT
    s.id AS "stockId",
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    s.quantity,
    s."reservedQty",
    s."availableQty",
    s."inTransitQty",
    s."onOrderQty",
    s."uomId",
    COALESCE(u.name, '') AS uom,
    s."batchNo",
    s."lotNo",
    s."serialNo",
    s."manufactureDate",
    s."expiryDate",
    (s."expiryDate" - CURRENT_DATE) AS "daysToExpiry",
    s."unitCost",
    s."totalValue",
    s.status,
    s."lastMovementAt",
    s."lastMovementType",
    s.created_at,
    s.updated_at
FROM stocks s
LEFT JOIN products p ON p.id = s."productId"
LEFT JOIN sectors sec ON sec.id = s."sectorId"
LEFT JOIN units u ON u.id = s."uomId"
WHERE s.deleted_at IS NULL
    AND s."expiryDate" IS NOT NULL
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
