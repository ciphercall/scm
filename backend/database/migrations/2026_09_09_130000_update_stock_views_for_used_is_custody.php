<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Align the reporting views with the two-condition model
 * (`used` = custodied, `good` = not custodied):
 *
 * - view_scm_stock_sector_summary gains "goodQty" (good + available pool
 *   issuable quantity) and "usedQty" (all `used` condition quantity, which is
 *   by definition the custodied quantity).
 * - view_scm_custody_stock_summary resolves a holder name for
 *   custodyType='sector' rows (the sector itself is the holder).
 *
 * Preserves MATERIALIZED VIEW form when Phase C materialized them.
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

        $this->recreateSectorSummaryView();
        $this->recreateCustodySummaryView();
    }

    public function down(): void
    {
        // Views are supersets of the previous definitions — no destructive
        // down() is required; recreating the prior shape is intentionally
        // left to a fresh migration if ever needed.
    }

    private function recreateSectorSummaryView(): void
    {
        $kind = DB::table('pg_class')
            ->join('pg_namespace', 'pg_class.relnamespace', '=', 'pg_namespace.oid')
            ->where('pg_class.relname', 'view_scm_stock_sector_summary')
            ->where('pg_namespace.nspname', 'public')
            ->value('pg_class.relkind');

        $wasMatview = $kind === 'm';

        if ($wasMatview) {
            DB::statement('DROP MATERIALIZED VIEW view_scm_stock_sector_summary');
        } elseif ($kind === 'v') {
            DB::statement('DROP VIEW view_scm_stock_sector_summary');
        }

        $createKeyword = $wasMatview ? 'CREATE MATERIALIZED VIEW' : 'CREATE VIEW';

        DB::statement($createKeyword . <<<'SQL'
 view_scm_stock_sector_summary AS
SELECT
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(p."productName", p."productId", 'Product ' || s."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || s."productId"::text) AS sku,
    COALESCE(sec.name, 'Sector ' || s."sectorId"::text) AS "sectorName",
    SUM(s.quantity) AS "totalQty",
    SUM(s."reservedQty") AS "totalReserved",
    SUM(CASE WHEN s."stockPool" = 'available' THEN s."availableQty" ELSE 0 END) AS "totalAvailable",
    SUM(CASE WHEN s."stockCondition" = 'good' AND s."stockPool" = 'available' THEN s."availableQty" ELSE 0 END) AS "goodQty",
    SUM(CASE WHEN s."stockCondition" = 'used' THEN s.quantity ELSE 0 END) AS "usedQty",
    SUM(CASE WHEN s."stockPool" = 'in_custody' THEN s.quantity ELSE 0 END) AS "inCustodyQty",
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

        if ($wasMatview) {
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS view_scm_stock_sector_summary_unique_idx ON view_scm_stock_sector_summary ("companyId", "productId", "sectorId")');
            DB::statement('CREATE INDEX IF NOT EXISTS view_scm_stock_sector_summary_company_idx ON view_scm_stock_sector_summary ("companyId")');
        }
    }

    private function recreateCustodySummaryView(): void
    {
        if (!Schema::hasTable('stock_custody_assignments')) {
            return;
        }

        $kind = DB::table('pg_class')
            ->join('pg_namespace', 'pg_class.relnamespace', '=', 'pg_namespace.oid')
            ->where('pg_class.relname', 'view_scm_custody_stock_summary')
            ->where('pg_namespace.nspname', 'public')
            ->value('pg_class.relkind');

        $wasMatview = $kind === 'm';

        if ($wasMatview) {
            DB::statement('DROP MATERIALIZED VIEW view_scm_custody_stock_summary');
        } elseif ($kind === 'v') {
            DB::statement('DROP VIEW IF EXISTS view_scm_custody_stock_summary');
        } else {
            DB::statement('DROP VIEW IF EXISTS view_scm_custody_stock_summary');
        }

        $createKeyword = $wasMatview ? 'CREATE MATERIALIZED VIEW' : 'CREATE VIEW';

        DB::statement($createKeyword . <<<'SQL'
 view_scm_custody_stock_summary AS
SELECT
    c.id,
    c."companyId",
    c."custodyType",
    c."custodyHolderId",
    COALESCE(
        u.name,
        v."vehicleNo",
        TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')),
        d.name,
        p."projectName",
        f."flockName",
        sh.name,
        ('Holder ' || c."custodyHolderId"::text)
    ) AS "custodyHolderName",
    v."vehicleNo",
    v."vehicleType",
    v."driverName" AS "vehicleDriverName",
    c."productId",
    COALESCE(p2."productName", p2."productId", ('Product ' || c."productId"::text)) AS "productName",
    c."sectorId",
    COALESCE(sec.name, ('Sector ' || c."sectorId"::text)) AS "sectorName",
    c."stockId",
    c."batchNo",
    c."lotNo",
    c."serialNo",
    c."assignedQty",
    c."returnedQty",
    (c."assignedQty" - c."returnedQty") AS "outstandingQty",
    c."unitCost",
    COALESCE(c."bookValue", c."unitCost" * c."assignedQty") AS "totalValue",
    c."stockCondition",
    c.status,
    c."assignedAt",
    c."expectedReturnAt",
    c."returnedAt",
    c."sourceDocumentType",
    c."sourceDocumentId",
    c."assignedBy",
    c.remarks,
    c.created_at,
    c.updated_at
FROM stock_custody_assignments c
LEFT JOIN products p2 ON p2.id = c."productId"
LEFT JOIN sectors sec ON sec.id = c."sectorId"
LEFT JOIN users u ON u.id = c."custodyHolderId" AND c."custodyType" = 'user'
LEFT JOIN vehicles v ON v.id = c."custodyHolderId" AND c."custodyType" = 'vehicle'
LEFT JOIN employees e ON e.id = c."custodyHolderId" AND c."custodyType" = 'employee'
LEFT JOIN departments d ON d.id = c."custodyHolderId" AND c."custodyType" = 'department'
LEFT JOIN projects p ON p.id = c."custodyHolderId" AND c."custodyType" = 'project'
LEFT JOIN flock_info f ON f.id = c."custodyHolderId" AND c."custodyType" = 'flock'
LEFT JOIN sectors sh ON sh.id = c."custodyHolderId" AND c."custodyType" = 'sector'
WHERE c.deleted_at IS NULL
SQL);
    }
};
