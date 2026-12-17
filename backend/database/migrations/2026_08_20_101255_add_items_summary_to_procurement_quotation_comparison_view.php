<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;


return new class extends Migration
{
    public function up(): void
    {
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
                vq."deleted_at",
                (
                    SELECT STRING_AGG(
                        p."productName" || ' — '
                            || TRIM(TO_CHAR(vqi."quantity", 'FM999999990.####'))
                            || COALESCE(' ' || u."name", ''),
                        E'\\n'
                        ORDER BY vqi."id"
                    )
                    FROM vendor_quotation_items vqi
                    LEFT JOIN products_view p ON p."id" = vqi."productId"
                    LEFT JOIN units u ON u."id" = vqi."uomId"
                    WHERE vqi."quotationId" = vq."id"
                )                       AS "itemsSummary"
            FROM vendor_quotations vq
            LEFT JOIN rfqs r ON r."id" = vq."rfqId"
            LEFT JOIN purchase_requisitions pr ON pr."id" = COALESCE(vq."prId", r."prId")
            LEFT JOIN vendors v ON v."id" = vq."vendorId"
            LEFT JOIN quotation_comparisons qc
                ON qc."rfqId" = vq."rfqId" AND qc."recommendedQuotationId" = vq."id"
            WHERE vq."deleted_at" IS NULL
        SQL);
    }

    public function down(): void
    {
        // Revert to the pre-itemsSummary version of the view.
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
    }
};