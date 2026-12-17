<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * - audit_po_purchase_view: adds companyName and concernPerson (purchase_orders."poConcernPerson")
 * - audit_po_price_history_view: recreated so it carries the new columns
 * - audit_po_stage_view: audit_po_summary_view + "poStage" (where the PO is right now)
 */
return new class extends Migration
{
    public function up(): void
    {
        // Company name: use the first matching column of the companies table, if the table exists.
        $companyName = 'NULL::text';
        if (Schema::hasTable('companies')) {
            foreach (['name', 'companyName', 'company_name', 'title'] as $c) {
                if (Schema::hasColumn('companies', $c)) {
                    $companyName = 'c."' . $c . '"::text';
                    break;
                }
            }
        }
        $companyJoin = Schema::hasTable('companies')
            ? 'LEFT JOIN public.companies c ON c.id = po."companyId"'
            : '';
        if (!$companyJoin) {
            $companyName = 'NULL::text';
        }

        DB::statement('DROP VIEW IF EXISTS public.audit_po_price_history_view');

        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW public.audit_po_purchase_view AS
            SELECT
                poi.id AS "poItemId",
                po.id AS "poId",
                po."poNo",
                po."poDate",
                po.status AS "poStatus",
                po."purchaseType",
                po."companyId",
                po."sectorId",
                s.name AS "sectorName",
                po."vendorId",
                COALESCE(v.display_name, v.legal_name, v.vendor_code) AS "vendorName",
                poi."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                poi."uomId",
                poi.quantity AS "qty",
                poi."unitPrice",
                poi."totalAmount" AS "amount",
                COALESCE(poi."receivedQty", 0) AS "receivedQty",
                COALESCE(poi."rejectedQty", 0) AS "rejectedQty",
                {$companyName} AS "companyName",
                COALESCE(NULLIF(TRIM(po."poConcernPerson"::text), ''), 'Not assigned') AS "concernPerson"
            FROM public.purchase_order_items poi
            JOIN public.purchase_orders po ON po.id = poi."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.sectors s ON s.id = po."sectorId"
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.products_view p ON p.id = poi."productId"
            {$companyJoin}
            WHERE COALESCE(po.status, '') NOT IN ('draft', 'cancelled', 'rejected')
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_price_history_view AS
            SELECT
                b.*,
                LAG(b."unitPrice")  OVER w AS "prevUnitPrice",
                LAG(b."vendorName") OVER w AS "prevVendorName",
                LAG(b."poDate")     OVER w AS "prevPoDate",
                b."unitPrice" - LAG(b."unitPrice") OVER w AS "priceChange",
                ROUND(
                    (b."unitPrice" - LAG(b."unitPrice") OVER w)
                    / NULLIF(LAG(b."unitPrice") OVER w, 0) * 100, 2
                ) AS "priceChangePct"
            FROM public.audit_po_purchase_view b
            WINDOW w AS (PARTITION BY b."productId" ORDER BY b."poDate", b."poItemId")
        SQL);

        // Current position of a PO = the first step that is not finished yet.
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_stage_view AS
            SELECT
                s.*,
                CASE
                    WHEN COALESCE(s."poStatus", '') = 'cancelled' THEN 'Cancelled'
                    WHEN COALESCE(s."poStatus", '') = 'rejected'  THEN 'Rejected'
                    WHEN COALESCE(s."poStatus", '') = 'draft'     THEN 'Draft'
                    WHEN COALESCE(s."poStatus", '') = 'pending'   THEN 'PO approval'
                    WHEN COALESCE(s."receivedQty", 0) <= 0        THEN 'GRN / receiving'
                    WHEN COALESCE(s."qcPendingQty", 0) > 0
                         OR (COALESCE(s."requiresQc", false) AND COALESCE(s."qcCount", 0) = 0) THEN 'QC'
                    WHEN COALESCE(s."pendingDeliveryQty", 0) > 0  THEN 'GRN / receiving'
                    WHEN COALESCE(s."invoicedPercentage", 0) >= 100 THEN 'All done'
                    WHEN COALESCE(s."invoicedPercentage", 0) > 0    THEN 'Supplier invoice'
                    ELSE 'In stock'
                END AS "poStage"
            FROM public.audit_po_summary_view s
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.audit_po_stage_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_po_price_history_view');
        // audit_po_purchase_view keeps the extra columns; rolling back the first migration drops it.
    }
};
