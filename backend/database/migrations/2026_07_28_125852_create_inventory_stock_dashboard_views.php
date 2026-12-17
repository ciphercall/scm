<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * View definitions used by InventoryStockDashboardReportService.
 *
 * IMPORTANT: This migration must run AFTER all base tables it references
 * already exist: stocks, stock_ledgers, stock_transfers, stock_transfer_items,
 * stock_receives, stock_receive_details, material_issues, material_issue_items,
 * material_returns, material_return_items, stock_reservations, stock_alerts,
 * stock_custody_assignments, products, sectors, units, users, vehicles.
 * Adjust the migration timestamp in the filename if needed so it sorts after
 * those table migrations.
 */
return new class extends Migration
{
    /**
     * List of views created by this migration, in creation order.
     * down() drops them in reverse order.
     */
    private array $views = [
        'view_scm_current_stock_summary',
        'view_scm_stock_ledger_summary',
        'view_scm_stock_receive_summary',
        'view_scm_stock_transfer_summary',
        'view_scm_material_issue_summary',
        'view_scm_material_return_summary',
        'view_scm_stock_reservation_summary',
        'view_scm_stock_alert_summary',
        'view_scm_custody_stock_summary',
    ];

    public function up(): void
    {
        // ------------------------------------------------------------
        // 1) view_scm_current_stock_summary
        //    Row-level current stock snapshot (Current Stock module)
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_current_stock_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_current_stock_summary AS
            SELECT
                s.id AS "stockId",
                s."companyId",
                s."productId",
                COALESCE(p."productName", p."productId", ('Product ' || s."productId"::text)) AS "productName",
                COALESCE(p."productId", ('SKU-' || s."productId"::text)) AS sku,
                s."sectorId",
                COALESCE(sec.name, ('Sector ' || s."sectorId"::text)) AS "sectorName",
                s.quantity,
                s."reservedQty",
                s."availableQty",
                s."inTransitQty",
                s."onOrderQty",
                s."batchNo",
                s."lotNo",
                s."serialNo",
                s."manufactureDate",
                s."expiryDate",
                s."unitCost",
                s."totalValue",
                s.status,
                s."stockCondition",
                s."stockPool",
                s."uomId",
                COALESCE(u.name, '') AS uom,
                s."lastMovementAt",
                s."lastMovementType",
                s.created_at,
                s.updated_at
            FROM stocks s
            LEFT JOIN products p ON p.id = s."productId"
            LEFT JOIN sectors sec ON sec.id = s."sectorId"
            LEFT JOIN units u ON u.id = s."uomId"
            WHERE s.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 2) view_scm_stock_ledger_summary
        //    Stock Ledger module: every in/out movement with names resolved
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_ledger_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_stock_ledger_summary AS
            SELECT
                l.id,
                l."referenceNo",
                l."transactionDate" AS "reportDate",
                l."productId",
                COALESCE(p."productName", p."productId", ('Product ' || l."productId"::text)) AS "productName",
                l."sectorId",
                COALESCE(sec.name, ('Sector ' || l."sectorId"::text)) AS "sectorName",
                l."companyId",
                l."stockId",
                l."transactionType",
                l."documentType",
                l."documentId",
                l."inQty",
                l."outQty",
                l."balanceQty",
                l."unitCost",
                l."totalCost",
                l."balanceValue",
                l."batchNo",
                l."lotNo",
                l."vendorId",
                l."customerId",
                l.remarks,
                l."createdBy",
                l.created_at
            FROM stock_ledgers l
            LEFT JOIN products p ON p.id = l."productId"
            LEFT JOIN sectors sec ON sec.id = l."sectorId"
        SQL);

        // ------------------------------------------------------------
        // 3) view_scm_stock_receive_summary
        //    Stock Received module: line-item level with header info
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_receive_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_stock_receive_summary AS
            SELECT
                d.id AS "receiveDetailId",
                r.id AS "receiveId",
                r."transferId",
                COALESCE(r."invoiceDate", r.created_at::date) AS "reportDate",
                r."invoiceNo",
                r."transferFrom",
                fromSec.name AS "transferFromName",
                r."receiveStore",
                toSec.name AS "receiveStoreName",
                d."productId",
                COALESCE(p."productName", p."productId", ('Product ' || d."productId"::text)) AS "productName",
                d."transferQty",
                d."deviationQty",
                d."receiveQty",
                d."batchNo",
                d."lotNo",
                d."expiredDate",
                d."unitCost",
                d."totalCost",
                d.status AS "lineStatus",
                r.status AS "receiveStatus",
                r."createdBy",
                r."approvedBy",
                r.created_at,
                r.updated_at
            FROM stock_receive_details d
            JOIN stock_receives r ON r.id = d."receiveId"
            LEFT JOIN products p ON p.id = d."productId"
            LEFT JOIN sectors fromSec ON fromSec.id = r."transferFrom"
            LEFT JOIN sectors toSec ON toSec.id = r."receiveStore"
            WHERE r.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 4) view_scm_stock_transfer_summary
        //    Stock Transfers module: line-item level with header info
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_transfer_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_stock_transfer_summary AS
            SELECT
                ti.id AS "transferItemId",
                t.id AS "transferId",
                t."transferNo",
                t."transferDate" AS "reportDate",
                t."companyId",
                t."fromSectorId",
                fromSec.name AS "fromSectorName",
                t."toSectorId",
                toSec.name AS "toSectorName",
                ti."productId",
                COALESCE(p."productName", p."productId", ('Product ' || ti."productId"::text)) AS "productName",
                ti."requestedQty",
                ti."dispatchedQty",
                ti."receivedQty",
                ti."varianceQty",
                ti."unitCost",
                ti."totalCost",
                ti."batchNo",
                ti."lotNo",
                ti."expiryDate",
                ti.status AS "lineStatus",
                t.status AS "transferStatus",
                t."transferType",
                t."transferReason",
                t."requestedBy",
                t."approvedBy",
                t."dispatchedBy",
                t."receivedBy",
                t."vehicleNo",
                t."driverName",
                t.created_at,
                t.updated_at
            FROM stock_transfer_items ti
            JOIN stock_transfers t ON t.id = ti."transferId"
            LEFT JOIN products p ON p.id = ti."productId"
            LEFT JOIN sectors fromSec ON fromSec.id = t."fromSectorId"
            LEFT JOIN sectors toSec ON toSec.id = t."toSectorId"
            WHERE t.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 5) view_scm_material_issue_summary
        //    Stock Issues module: line-item level with header info
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_material_issue_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_material_issue_summary AS
            SELECT
                ii.id AS "issueItemId",
                m.id AS "issueId",
                m."issueNo",
                m."issueDate" AS "reportDate",
                m."companyId",
                m."sectorId",
                sec.name AS "sectorName",
                m."departmentId",
                m."projectId",
                m."issueType",
                m.purpose,
                ii."productId",
                COALESCE(p."productName", p."productId", ('Product ' || ii."productId"::text)) AS "productName",
                ii."requestedQty",
                ii."approvedQty",
                ii."issuedQty",
                ii."returnedQty",
                ii."unitCost",
                ii."totalCost",
                ii."batchNo",
                ii."lotNo",
                ii.status AS "lineStatus",
                m.status AS "issueStatus",
                m."requestedBy",
                m."approvedBy",
                m."issuedBy",
                m."vehicleId",
                m."employeeId",
                m.created_at,
                m.updated_at
            FROM material_issue_items ii
            JOIN material_issues m ON m.id = ii."issueId"
            LEFT JOIN products p ON p.id = ii."productId"
            LEFT JOIN sectors sec ON sec.id = m."sectorId"
            WHERE m.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 6) view_scm_material_return_summary
        //    Stock Returns module: line-item level with header info
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_material_return_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_material_return_summary AS
            SELECT
                ri.id AS "returnItemId",
                m.id AS "returnId",
                m."returnNo",
                m."returnDate" AS "reportDate",
                m."companyId",
                m."sectorId",
                sec.name AS "sectorName",
                m."departmentId",
                m."projectId",
                m."returnType",
                m."returnReason",
                ri."productId",
                COALESCE(p."productName", p."productId", ('Product ' || ri."productId"::text)) AS "productName",
                ri."returnedQty",
                ri."acceptedQty",
                ri."rejectedQty",
                ri."unitCost",
                ri."totalCost",
                ri.condition,
                ri."batchNo",
                ri."lotNo",
                ri.status AS "lineStatus",
                m.status AS "returnStatus",
                m."returnedBy",
                m."inspectedBy",
                m."acceptedBy",
                m."vehicleId",
                m."employeeId",
                m.created_at,
                m.updated_at
            FROM material_return_items ri
            JOIN material_returns m ON m.id = ri."returnId"
            LEFT JOIN products p ON p.id = ri."productId"
            LEFT JOIN sectors sec ON sec.id = m."sectorId"
            WHERE m.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 7) view_scm_stock_reservation_summary
        //    Stock Reservations module
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_reservation_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_stock_reservation_summary AS
            SELECT
                r.id,
                r."stockId",
                r."productId",
                COALESCE(p."productName", p."productId", ('Product ' || r."productId"::text)) AS "productName",
                r."sectorId",
                COALESCE(sec.name, ('Sector ' || r."sectorId"::text)) AS "sectorName",
                r."documentType",
                r."documentId",
                r."documentNo",
                r."reservedQty",
                r."issuedQty",
                r."pendingQty",
                r.status,
                r."requiredDate",
                r."expiresAt",
                r.remarks,
                r."createdBy",
                r.created_at,
                r.updated_at
            FROM stock_reservations r
            LEFT JOIN products p ON p.id = r."productId"
            LEFT JOIN sectors sec ON sec.id = r."sectorId"
            WHERE r.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 8) view_scm_stock_alert_summary
        //    Stock Alerts module
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_stock_alert_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_stock_alert_summary AS
            SELECT
                a.id,
                a."companyId",
                a."productId",
                COALESCE(p."productName", p."productId", ('Product ' || a."productId"::text)) AS "productName",
                a."sectorId",
                COALESCE(sec.name, ('Sector ' || a."sectorId"::text)) AS "sectorName",
                a."alertType",
                a."currentQty",
                a."thresholdQty",
                a."reorderQty",
                a."expiryDate",
                a."daysToExpiry",
                a.message,
                a.severity,
                a.status,
                a."isSnoozed",
                a."snoozedUntil",
                a."snoozeReason",
                a."acknowledgedBy",
                a."acknowledgedAt",
                a."resolvedBy",
                a."resolvedAt",
                a."createdBy",
                a.created_at,
                a.updated_at
            FROM stock_alerts a
            LEFT JOIN products p ON p.id = a."productId"
            LEFT JOIN sectors sec ON sec.id = a."sectorId"
        SQL);

        // ------------------------------------------------------------
        // 9) view_scm_custody_stock_summary
        //    User Stock + Vehicle Stock modules (custodyType distinguishes)
        // ------------------------------------------------------------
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

    public function down(): void
    {
        foreach (array_reverse($this->views) as $view) {
            DB::statement("DROP VIEW IF EXISTS {$view}");
        }
    }
};
