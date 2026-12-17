<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_by_pool');

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_stock_by_pool AS
SELECT
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(s."batchNo", '') AS "batchNo",
    COALESCE(s."lotNo", '') AS "lotNo",
    s."stockCondition",
    s."stockPool",
    SUM(s.quantity) AS "totalQty",
    SUM(s."reservedQty") AS "totalReserved",
    SUM(s."availableQty") AS "totalAvailable",
    SUM(s."totalValue") AS "totalValue",
    SUM(COALESCE(s."bookValue", s."totalValue")) AS "totalBookValue"
FROM stocks s
WHERE s.deleted_at IS NULL
GROUP BY
    s."companyId",
    s."productId",
    s."sectorId",
    COALESCE(s."batchNo", ''),
    COALESCE(s."lotNo", ''),
    s."stockCondition",
    s."stockPool"
SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_by_pool');
    }
};
