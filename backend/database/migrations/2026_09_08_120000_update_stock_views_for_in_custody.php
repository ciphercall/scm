<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Make the sector stock summary view pool-aware: quantities in the
 * 'in_custody' pool are no longer part of totalAvailable and are exposed
 * separately as "inCustodyQty".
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

        // Phase C may have materialized this view — preserve the same kind so
        // REFRESH MATERIALIZED VIEW keeps working on those environments.
        // NOTE: DROP ... IF EXISTS still raises 42809 when the object exists
        // with the wrong kind, so detect relkind first.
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
            // Indexes required for REFRESH MATERIALIZED VIEW CONCURRENTLY.
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS view_scm_stock_sector_summary_unique_idx ON view_scm_stock_sector_summary ("companyId", "productId", "sectorId")');
            DB::statement('CREATE INDEX IF NOT EXISTS view_scm_stock_sector_summary_company_idx ON view_scm_stock_sector_summary ("companyId")');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql' || Schema::hasColumn('stocks', 'uom')) {
            return;
        }

        $kind = DB::table('pg_class')
            ->join('pg_namespace', 'pg_class.relnamespace', '=', 'pg_namespace.oid')
            ->where('pg_class.relname', 'view_scm_stock_sector_summary')
            ->where('pg_namespace.nspname', 'public')
            ->value('pg_class.relkind');

        if ($kind === 'm') {
            DB::statement('DROP MATERIALIZED VIEW view_scm_stock_sector_summary');
        } elseif ($kind === 'v') {
            DB::statement('DROP VIEW view_scm_stock_sector_summary');
        }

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
    }
};
