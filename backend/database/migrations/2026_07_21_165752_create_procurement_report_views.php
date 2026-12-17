<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Assumptions about tables NOT shown in the supplied schema dump
 * (please confirm / adjust column names before running):
 *
 *   companies    (id, name, ...)
 *   departments  (id, name, ...)
 *   users        (id, name, ...)
 *
 * `vendors` is CONFIRMED (see 2026_02_19_122011_create_vendors_table.php):
 * snake_case columns — id, company_id, vendor_code, legal_name, display_name.
 * Vendor name below uses COALESCE(display_name, legal_name, vendor_code).
 */
return new class extends Migration
{
    public function up(): void
    {
        // ---------------------------------------------------------------
        // 1) PR -> PO Cycle & Progress
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW procurement_pr_po_cycle_view AS
            SELECT
                pr."id"              AS "prId",
                pr."prNo",
                po."id"               AS "poId",
                po."poNo",
                pr."companyId",
                pr."sectorId",
                pr."departmentId",
                d."name"              AS "departmentName",
                pr."submittedBy"      AS "requesterId",
                u."name"              AS "requesterName",
                pr."prDate"           AS "requisitionDate",
                COALESCE(po."grandTotal", pr."grandTotal") AS "poAmount",
                pr."status"           AS "prStatus",
                po."status"           AS "poStatus",
                CASE
                    WHEN po."id" IS NULL THEN 'PR Pending'
                    WHEN po."status" = 'closed' THEN 'Completed'
                    WHEN po."status" = 'cancelled' THEN 'Cancelled'
                    WHEN po."status" IS NOT NULL THEN 'PO ' || INITCAP(po."status")
                    ELSE INITCAP(pr."status")
                END AS "status",
                pr."created_at",
                pr."deleted_at"
            FROM purchase_requisitions pr
            LEFT JOIN purchase_orders po
                ON po."prId" = pr."id" AND po."deleted_at" IS NULL
            LEFT JOIN departments d ON d."id" = pr."departmentId"
            LEFT JOIN users u ON u."id" = pr."submittedBy"
            WHERE pr."deleted_at" IS NULL
        SQL);

        // ---------------------------------------------------------------
        // 2) Quotation Comparison
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW procurement_quotation_comparison_view AS
            SELECT
                vq."id"               AS "quotationId",
                vq."quotationNo",
                vq."rfqId",
                COALESCE(vq."prId", r."prId") AS "prId",
                pr."prNo",
                vq."vendorId",
                COALESCE(v."display_name", v."legal_name", v."vendor_code")
                                        AS "vendorName",
                (
                    SELECT COUNT(*) FROM vendor_quotation_items vqi
                    WHERE vqi."quotationId" = vq."id"
                )                       AS "totalItems",
                vq."grandTotal"         AS "quotedValue",
                CASE
                    WHEN qc."id" IS NOT NULL AND qc."recommendedQuotationId" = vq."id" THEN 'Recommended'
                    ELSE INITCAP(vq."status")
                END                     AS "evaluationStatus",
                vq."companyId",
                vq."sectorId",
                vq."created_at",
                vq."deleted_at"
            FROM vendor_quotations vq
            LEFT JOIN rfqs r ON r."id" = vq."rfqId"
            LEFT JOIN purchase_requisitions pr ON pr."id" = COALESCE(vq."prId", r."prId")
            LEFT JOIN vendors v ON v."id" = vq."vendorId"
            LEFT JOIN quotation_comparisons qc
                ON qc."rfqId" = vq."rfqId" AND qc."recommendedQuotationId" = vq."id"
            WHERE vq."deleted_at" IS NULL
        SQL);

        // ---------------------------------------------------------------
        // 3) Outstanding & Overdue PO
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW procurement_outstanding_po_view AS
            SELECT
                po."id"               AS "poId",
                po."poNo",
                po."vendorId",
                COALESCE(v."display_name", v."legal_name", v."vendor_code")
                                        AS "vendorName",
                po."companyId",
                po."sectorId",
                po."poDate"            AS "orderDate",
                po."expectedDeliveryDate" AS "deliveryDueDate",
                po."grandTotal"        AS "orderedValue",
                po."status",
                po."receivedPercentage",
                (CURRENT_DATE - po."expectedDeliveryDate"::date) AS "overdueDays",
                po."created_at",
                po."deleted_at"
            FROM purchase_orders po
            LEFT JOIN vendors v ON v."id" = po."vendorId"
            WHERE po."deleted_at" IS NULL
              AND po."status" NOT IN ('closed', 'cancelled', 'draft')
              AND po."receivedPercentage" < 100
        SQL);

        // ---------------------------------------------------------------
        // 4) PR Aging
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW procurement_pr_aging_view AS
            SELECT
                pr."id"               AS "prId",
                pr."prNo",
                pr."companyId",
                pr."sectorId",
                pr."departmentId",
                d."name"              AS "departmentName",
                pr."created_at"       AS "createdAt",
                (CURRENT_DATE - pr."created_at"::date) AS "pendingDays",
                pr."status",
                (
                    SELECT u2."name"
                    FROM pr_approvals pa
                    LEFT JOIN users u2 ON u2."id" = pa."assignedToUserId"
                    WHERE pa."prId" = pr."id" AND pa."status" = 'pending'
                    ORDER BY pa."stepOrder" ASC
                    LIMIT 1
                )                     AS "currentHandler",
                CASE
                    WHEN (CURRENT_DATE - pr."created_at"::date) <= 2 THEN '0-2 Days'
                    WHEN (CURRENT_DATE - pr."created_at"::date) <= 7 THEN '3-7 Days'
                    WHEN (CURRENT_DATE - pr."created_at"::date) <= 15 THEN '8-15 Days'
                    ELSE '15+ Days'
                END                   AS "ageBucket",
                pr."deleted_at"
            FROM purchase_requisitions pr
            LEFT JOIN departments d ON d."id" = pr."departmentId"
            WHERE pr."deleted_at" IS NULL
              AND pr."status" NOT IN ('fully_ordered', 'closed', 'rejected', 'cancelled')
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS procurement_pr_po_cycle_view');
        DB::statement('DROP VIEW IF EXISTS procurement_quotation_comparison_view');
        DB::statement('DROP VIEW IF EXISTS procurement_outstanding_po_view');
        DB::statement('DROP VIEW IF EXISTS procurement_pr_aging_view');
    }
};