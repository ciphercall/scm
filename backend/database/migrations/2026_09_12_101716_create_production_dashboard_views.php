<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;


return new class extends Migration
{
    /**
     * List of views created by this migration, in creation order.
     * down() drops them in reverse order.
     */
    private array $views = [
        'view_scm_work_order_summary',
        'view_scm_work_order_item_summary',
        'view_scm_production_output_summary',
        'view_scm_work_order_stock_summary',
        'view_scm_work_order_stock_movement_summary',
        'view_scm_bom_summary',
        'view_scm_bom_item_summary',
        'view_scm_bom_version_summary',
    ];

    public function up(): void
    {
        // ------------------------------------------------------------
        // 1) view_scm_work_order_summary
        //    Work Order header snapshot (Work Order module)
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_work_order_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_work_order_summary AS
            SELECT
                w.id,
                w."workOrderNo",
                w."companyId",
                w."sectorId",
                COALESCE(sec.name, ('Sector ' || w."sectorId"::text)) AS "sectorName",
                w."destinationSectorId",
                COALESCE(dsec.name, ('Sector ' || w."destinationSectorId"::text)) AS "destinationSectorName",
                w."bomId",
                b."bomNo",
                w."productId",
                COALESCE(p."productName", p."productId", ('Product ' || w."productId"::text)) AS "productName",
                w."plannedQty",
                w."completedQty",
                w."rejectedQty",
                w."scrapQty",
                w."reworkedQty",
                w.uom,
                w."plannedStartDate",
                w."plannedEndDate",
                w."actualStartDate",
                w."actualEndDate",
                w."startedAt",
                w."completedAt",
                w.priority,
                w."productionType",
                w."referenceType",
                w."referenceId",
                w."estimatedMaterialCost",
                w."actualMaterialCost",
                w."estimatedLaborCost",
                w."actualLaborCost",
                w."estimatedOverheadCost",
                w."actualOverheadCost",
                w."totalEstimatedCost",
                w."totalActualCost",
                (w."totalActualCost" - w."totalEstimatedCost") AS "costVariance",
                w.status,
                w."assignedTo",
                w."supervisorId",
                w."approvedBy",
                w."approvedAt",
                w."releasedBy",
                w."releasedAt",
                w."createdBy",
                w."submittedBy",
                w."updatedBy",
                w.remarks,
                w.created_at,
                w.updated_at
            FROM work_orders w
            LEFT JOIN products p ON p.id = w."productId"
            LEFT JOIN sectors sec ON sec.id = w."sectorId"
            LEFT JOIN sectors dsec ON dsec.id = w."destinationSectorId"
            LEFT JOIN boms b ON b.id = w."bomId"
            WHERE w.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 2) view_scm_work_order_item_summary
        //    Work Order Items module: material requirement/consumption
        //    line items with header info
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_work_order_item_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_work_order_item_summary AS
            SELECT
                wi.id AS "itemId",
                w.id AS "workOrderId",
                w."workOrderNo",
                w."plannedStartDate" AS "reportDate",
                w."companyId",
                wi."sectorId",
                COALESCE(sec.name, ('Sector ' || wi."sectorId"::text)) AS "sectorName",
                wi."destinationSectorId",
                wi."bomItemId",
                wi."productId",
                COALESCE(p."productName", p."productId", ('Product ' || wi."productId"::text)) AS "productName",
                wi."requiredQty",
                wi."allocatedQty",
                wi."issuedQty",
                wi."consumedQty",
                wi."returnedQty",
                wi."scrapQty",
                wi."baseQuantity",
                wi."conversionFactor",
                wi."unitCost",
                wi."totalCost",
                wi."isExtraItem",
                wi."extraItemReason",
                wi.status AS "lineStatus",
                w.status AS "workOrderStatus",
                w."productId" AS "finishedProductId",
                w.created_at,
                w.updated_at AS "workOrderUpdatedAt",
                wi.created_at AS "itemCreatedAt",
                wi.updated_at AS "itemUpdatedAt"
            FROM work_order_items wi
            JOIN work_orders w ON w.id = wi."workOrderId"
            LEFT JOIN products p ON p.id = wi."productId"
            LEFT JOIN sectors sec ON sec.id = wi."sectorId"
            WHERE w.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 3) view_scm_production_output_summary
        //    Production Output module: line-level output with QC info
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_production_output_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_production_output_summary AS
            SELECT
                o.id,
                o."outputNo",
                o."workOrderId",
                w."workOrderNo",
                o."companyId",
                o."sectorId",
                COALESCE(sec.name, ('Sector ' || o."sectorId"::text)) AS "sectorName",
                o."destinationSectorId",
                o."productId",
                COALESCE(p."productName", p."productId", ('Product ' || o."productId"::text)) AS "productName",
                o."outputDate" AS "reportDate",
                o."outputTime",
                o.quantity,
                o."goodQty",
                o."rejectQty",
                o."reworkQty",
                o."baseGoodQty",
                o."baseTotalQty",
                o.uom,
                o."uomId",
                o."conversionFactor",
                o."batchNo",
                o."lotNo",
                o."manufactureDate",
                o."expiryDate",
                o."unitCost",
                o."totalCost",
                o."requiresQc",
                o."qcStatus",
                o."qcInspectionId",
                o."isLabourBill",
                o."labourId",
                o."labourCost",
                o.status AS "outputStatus",
                w.status AS "workOrderStatus",
                o."producedBy",
                o."verifiedBy",
                o."verifiedAt",
                o."approvedBy",
                o."createdBy",
                o."submittedBy",
                o."updatedBy",
                o.remarks,
                o.created_at,
                o.updated_at
            FROM production_outputs o
            LEFT JOIN work_orders w ON w.id = o."workOrderId"
            LEFT JOIN products p ON p.id = o."productId"
            LEFT JOIN sectors sec ON sec.id = o."sectorId"
            WHERE o.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 4) view_scm_work_order_stock_summary
        //    Work Order Stock module: material staged/consumed per WO
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_work_order_stock_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_work_order_stock_summary AS
            SELECT
                ws.id,
                ws."workOrderId",
                w."workOrderNo",
                ws."companyId",
                ws."sectorId",
                COALESCE(sec.name, ('Sector ' || ws."sectorId"::text)) AS "sectorName",
                ws."productId",
                COALESCE(p."productName", p."productId", ('Product ' || ws."productId"::text)) AS "productName",
                ws.quantity,
                ws."issuedToProductionQty",
                ws."consumedQty",
                ws."returnedQty",
                (ws.quantity - ws."issuedToProductionQty") AS "remainingToIssueQty",
                (ws."issuedToProductionQty" - ws."consumedQty" - ws."returnedQty") AS "onFloorQty",
                w.status AS "workOrderStatus",
                ws.created_at,
                ws.updated_at
            FROM work_order_stocks ws
            JOIN work_orders w ON w.id = ws."workOrderId"
            LEFT JOIN products p ON p.id = ws."productId"
            LEFT JOIN sectors sec ON sec.id = ws."sectorId"
            WHERE w.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 5) view_scm_work_order_stock_movement_summary
        //    Every in/out movement against a work order's staged stock
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_work_order_stock_movement_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_work_order_stock_movement_summary AS
            SELECT
                m.id,
                m."workOrderStockId",
                m."workOrderId",
                w."workOrderNo",
                m."productId",
                COALESCE(p."productName", p."productId", ('Product ' || m."productId"::text)) AS "productName",
                m.qty,
                m.direction,
                m.reason,
                m."stockLedgerId",
                m."productRequestId",
                m."productionOutputId",
                m."sourceMovementId",
                m."unitCost",
                m."remainingQty",
                w."sectorId",
                COALESCE(sec.name, ('Sector ' || w."sectorId"::text)) AS "sectorName",
                w.status AS "workOrderStatus",
                m."createdBy",
                m.created_at,
                m.updated_at
            FROM work_order_stock_movements m
            JOIN work_orders w ON w.id = m."workOrderId"
            LEFT JOIN products p ON p.id = m."productId"
            LEFT JOIN sectors sec ON sec.id = w."sectorId"
            WHERE w.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 6) view_scm_bom_summary
        //    BOM header with item/cost rollups (BOM module)
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_bom_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_bom_summary AS
            SELECT
                b.id,
                b."bomNo",
                b.name,
                b."companyId",
                b."productId",
                COALESCE(p."productName", p."productId", ('Product ' || b."productId"::text)) AS "productName",
                b."outputQty",
                b."outputUom",
                b.version,
                b."isCurrentVersion",
                b."effectiveFrom",
                b."effectiveTo",
                b."bomType",
                b."bomCategory",
                b."bomAdvisor",
                b."standardHours",
                b."overheadRate",
                b."materialCost",
                b."laborCost",
                b."overheadCost",
                b."totalCost",
                b."expectedYield",
                b."scrapRate",
                b.status,
                COUNT(bi.id) AS "itemCount",
                COALESCE(SUM(bi."totalCost"), 0) AS "itemsTotalCost",
                b."approvedBy",
                b."approvedAt",
                b."createdBy",
                b."submittedBy",
                b."updatedBy",
                b.remarks,
                b.created_at,
                b.updated_at
            FROM boms b
            LEFT JOIN products p ON p.id = b."productId"
            LEFT JOIN bom_items bi ON bi."bomId" = b.id
            WHERE b.deleted_at IS NULL
            GROUP BY b.id, p."productName", p."productId"
        SQL);

        // ------------------------------------------------------------
        // 7) view_scm_bom_item_summary
        //    BOM composition / "where-used" detail
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_bom_item_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_bom_item_summary AS
            SELECT
                bi.id,
                bi."bomId",
                b."bomNo",
                b."productId" AS "finishedProductId",
                COALESCE(fp."productName", fp."productId", ('Product ' || b."productId"::text)) AS "finishedProductName",
                bi."productId" AS "componentProductId",
                COALESCE(cp."productName", cp."productId", ('Product ' || bi."productId"::text)) AS "componentProductName",
                bi.quantity,
                bi.uom,
                bi."unitCost",
                bi."totalCost",
                bi."scrapPercent",
                bi."quantityWithScrap",
                bi."isOptional",
                bi."isPhantom",
                bi."phantomBomId",
                bi.sequence,
                bi."operationStep",
                bi."hasSubstitute",
                bi."substituteProductId",
                COALESCE(sp."productName", sp."productId") AS "substituteProductName",
                b."companyId",
                b."isCurrentVersion",
                b.status AS "bomStatus",
                bi.remarks,
                bi.created_at,
                bi.updated_at
            FROM bom_items bi
            JOIN boms b ON b.id = bi."bomId"
            LEFT JOIN products fp ON fp.id = b."productId"
            LEFT JOIN products cp ON cp.id = bi."productId"
            LEFT JOIN products sp ON sp.id = bi."substituteProductId"
            WHERE b.deleted_at IS NULL
        SQL);

        // ------------------------------------------------------------
        // 8) view_scm_bom_version_summary
        //    BOM revision history (BOM Versions module)
        // ------------------------------------------------------------
        DB::statement('DROP VIEW IF EXISTS view_scm_bom_version_summary');
        DB::statement(<<<SQL
            CREATE VIEW view_scm_bom_version_summary AS
            SELECT
                bv.id,
                bv."bomId",
                b."bomNo",
                b."productId",
                COALESCE(p."productName", p."productId", ('Product ' || b."productId"::text)) AS "productName",
                bv.version,
                b."isCurrentVersion",
                bv."effectiveFrom",
                bv."effectiveTo",
                bv."changeReason",
                bv."changeDescription",
                bv.snapshot,
                bv."createdBy",
                bv.created_at,
                bv.updated_at
            FROM bom_versions bv
            JOIN boms b ON b.id = bv."bomId"
            LEFT JOIN products p ON p.id = b."productId"
        SQL);
    }

    public function down(): void
    {
        foreach (array_reverse($this->views) as $view) {
            DB::statement("DROP VIEW IF EXISTS {$view}");
        }
    }
};
