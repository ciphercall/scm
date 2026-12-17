<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;


return new class extends Migration
{
    public function up(): void
    {
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW qc_receipt_accuracy_view AS
            SELECT
                gi."id",
                grn."grnNo"                               AS "receiptId",
                grn."id"                                  AS "grnId",
                grn."companyId",
                grn."sectorId",
                grn."vendorId",
                po."poNo"                                 AS "poRef",
                po."id"                                   AS "poId",
                gi."productId",
                gi."orderedQty"                           AS "challanQty",
                gi."receivedQty",
                (gi."receivedQty" - gi."orderedQty")      AS "discrepancyQty",
                ROUND(
                    ((gi."receivedQty" - gi."orderedQty") * COALESCE(gi."unitPrice", 0))::numeric
                , 2)                                      AS "varianceValue",
                CASE
                    WHEN gi."receivedQty" = gi."orderedQty" THEN 'Matched'
                    WHEN gi."receivedQty" < gi."orderedQty" THEN 'Shortage'
                    ELSE 'Overage'
                END                                       AS "status",
                gi."status"                               AS "lineStatus",
                grn."grnDate",
                grn."created_at",
                grn."deleted_at",
                COALESCE(p."productName", '—')             AS "productName"
            FROM grn_items gi
            INNER JOIN goods_receive_notes grn ON grn."id" = gi."grnId"
            LEFT JOIN purchase_orders po ON po."id" = grn."poId"
            LEFT JOIN products p ON p."id" = gi."productId"
            WHERE grn."deleted_at" IS NULL
        SQL);
    }

    public function down(): void
    {
        // Revert to the pre-productName version of the view.
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW qc_receipt_accuracy_view AS
            SELECT
                gi."id",
                grn."grnNo"                               AS "receiptId",
                grn."id"                                  AS "grnId",
                grn."companyId",
                grn."sectorId",
                grn."vendorId",
                po."poNo"                                 AS "poRef",
                po."id"                                   AS "poId",
                gi."productId",
                gi."orderedQty"                           AS "challanQty",
                gi."receivedQty",
                (gi."receivedQty" - gi."orderedQty")      AS "discrepancyQty",
                ROUND(
                    ((gi."receivedQty" - gi."orderedQty") * COALESCE(gi."unitPrice", 0))::numeric
                , 2)                                      AS "varianceValue",
                CASE
                    WHEN gi."receivedQty" = gi."orderedQty" THEN 'Matched'
                    WHEN gi."receivedQty" < gi."orderedQty" THEN 'Shortage'
                    ELSE 'Overage'
                END                                       AS "status",
                gi."status"                               AS "lineStatus",
                grn."grnDate",
                grn."created_at",
                grn."deleted_at"
            FROM grn_items gi
            INNER JOIN goods_receive_notes grn ON grn."id" = gi."grnId"
            LEFT JOIN purchase_orders po ON po."id" = grn."poId"
            WHERE grn."deleted_at" IS NULL
        SQL);
    }
};