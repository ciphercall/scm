<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_custody_stock_summary');

        DB::statement(<<<SQL
            CREATE VIEW view_scm_custody_stock_summary AS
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
            WHERE c.deleted_at IS NULL
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_custody_stock_summary');

        DB::statement(<<<SQL
            CREATE VIEW view_scm_custody_stock_summary AS
            SELECT
                c.id,
                c."companyId",
                c."custodyType",
                c."custodyHolderId",
                COALESCE(u.name, v."vehicleNo", ('Holder ' || c."custodyHolderId"::text)) AS "custodyHolderName",
                v."vehicleNo",
                v."vehicleType",
                v."driverName" AS "vehicleDriverName",
                c."productId",
                COALESCE(p."productName", p."productId", ('Product ' || c."productId"::text)) AS "productName",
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
            LEFT JOIN products p ON p.id = c."productId"
            LEFT JOIN sectors sec ON sec.id = c."sectorId"
            LEFT JOIN users u ON u.id = c."custodyHolderId" AND c."custodyType" = 'user'
            LEFT JOIN vehicles v ON v.id = c."custodyHolderId" AND c."custodyType" = 'vehicle'
            WHERE c.deleted_at IS NULL
        SQL);
    }
};
