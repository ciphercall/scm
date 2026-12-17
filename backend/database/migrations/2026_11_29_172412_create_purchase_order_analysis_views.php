<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Purchase analysis views (product / vendor / sector / company wise, price comparison, history).
 *
 * audit_po_purchase_view is deliberately light (no stage joins): one row per PO item of a
 * "real" purchase, i.e. not draft / cancelled / rejected. The service groups it AFTER the
 * date / sector / vendor filters, so every number respects the filters on screen.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement(<<<'SQL'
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
                COALESCE(poi."rejectedQty", 0) AS "rejectedQty"
            FROM public.purchase_order_items poi
            JOIN public.purchase_orders po ON po.id = poi."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.sectors s ON s.id = po."sectorId"
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.products_view p ON p.id = poi."productId"
            WHERE COALESCE(po.status, '') NOT IN ('draft', 'cancelled', 'rejected')
        SQL);

        // Per product, chronological: previous price / vendor and the change.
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
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.audit_po_price_history_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_po_purchase_view');
    }
};
