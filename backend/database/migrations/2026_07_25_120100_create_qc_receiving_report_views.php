<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * QC & Receiving report views — aliases match Frontend QCReportForm row keys.
 */
return new class extends Migration
{
    public function up(): void
    {
        // ---------------------------------------------------------------
        // 1) Quality Assurance (per inspection)
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW qc_quality_assurance_view AS
            SELECT
                qi."id",
                qi."inspectionNo"                         AS "inspectId",
                qi."companyId",
                qi."sectorId",
                qi."productId",
                p."productName",
                qi."sampleQty"                            AS "sampleSize",
                qi."passedQty",
                qi."failedQty",
                qi."inspectedBy"                          AS "inspectorId",
                COALESCE(u."name", '—')                   AS "inspector",
                UPPER(COALESCE(qi."result", qi."status")) AS "finalDecision",
                qi."result",
                qi."status"                               AS "inspectionStatus",
                qi."inspectedAt",
                qi."created_at",
                qi."deleted_at"
            FROM qc_inspections qi
            LEFT JOIN products p ON p."id" = qi."productId"
            LEFT JOIN users u ON u."id" = qi."inspectedBy"
            WHERE qi."deleted_at" IS NULL
        SQL);

        // ---------------------------------------------------------------
        // 2) QC Failure Analysis (failed items)
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW qc_failure_analysis_view AS
            SELECT
                fi."id",
                ('FAIL-' || LPAD(fi."id"::text, 6, '0'))  AS "logNo",
                fi."companyId",
                fi."sectorId",
                fi."productId",
                fi."vendorId",
                COALESCE(p."productName", '—')            AS "productReference",
                COALESCE(
                    NULLIF(qi."failureReason", ''),
                    NULLIF(qi."failedItemsDisposition", ''),
                    'Unspecified'
                )                                         AS "defectCategory",
                fi."failedQty"                            AS "rejectedQty",
                ROUND((fi."failedQty" * COALESCE(fi."unitCost", 0))::numeric, 2)
                                                          AS "costImpact",
                INITCAP(REPLACE(fi."status", '_', ' '))   AS "actionPlan",
                fi."status",
                fi."recordedAt",
                fi."created_at"
            FROM qc_failed_items fi
            LEFT JOIN products p ON p."id" = fi."productId"
            LEFT JOIN qc_inspections qi ON qi."id" = fi."qcInspectionId"
        SQL);

        // ---------------------------------------------------------------
        // 3) Quality Performance (vendor aggregate)
        // ---------------------------------------------------------------
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW qc_quality_performance_view AS
            SELECT
                v."id"                                    AS "vendorId",
                COALESCE(v."display_name", v."legal_name", v."vendor_code")
                                                          AS "vendorName",
                COALESCE(po."companyId", grn."companyId") AS "companyId",
                COALESCE(qi."sectorId", grn."sectorId")   AS "sectorId",
                COUNT(qi."id")                            AS "lotsAudited",
                ROUND(
                    CASE WHEN COUNT(qi."id") = 0 THEN 0
                    ELSE (
                        100.0 * SUM(CASE WHEN qi."result" IN ('passed', 'waived') THEN 1 ELSE 0 END)
                        / COUNT(qi."id")
                    ) END
                , 2)                                      AS "acceptRate",
                ROUND(
                    CASE WHEN COALESCE(SUM(qi."inspectedQty"), SUM(qi."sampleQty"), 0) = 0 THEN 0
                    ELSE (
                        1000000.0 * COALESCE(SUM(qi."failedQty"), 0)
                        / NULLIF(COALESCE(SUM(qi."inspectedQty"), SUM(qi."sampleQty")), 0)
                    ) END
                , 0)                                      AS "ppm",
                CASE
                    WHEN AVG(
                        CASE WHEN qi."inspectedAt" IS NOT NULL AND qi."created_at" IS NOT NULL
                        THEN EXTRACT(EPOCH FROM (qi."inspectedAt" - qi."created_at")) / 3600.0
                        ELSE NULL END
                    ) IS NULL THEN 'N/A'
                    ELSE ROUND(AVG(
                        CASE WHEN qi."inspectedAt" IS NOT NULL AND qi."created_at" IS NOT NULL
                        THEN EXTRACT(EPOCH FROM (qi."inspectedAt" - qi."created_at")) / 3600.0
                        ELSE NULL END
                    )::numeric, 1)::text || ' Hours'
                END                                       AS "responseTime",
                CASE
                    WHEN COUNT(qi."id") = 0 THEN 'N/A'
                    WHEN (
                        100.0 * SUM(CASE WHEN qi."result" IN ('passed', 'waived') THEN 1 ELSE 0 END)
                        / COUNT(qi."id")
                    ) >= 98 THEN 'A'
                    WHEN (
                        100.0 * SUM(CASE WHEN qi."result" IN ('passed', 'waived') THEN 1 ELSE 0 END)
                        / COUNT(qi."id")
                    ) >= 90 THEN 'B'
                    WHEN (
                        100.0 * SUM(CASE WHEN qi."result" IN ('passed', 'waived') THEN 1 ELSE 0 END)
                        / COUNT(qi."id")
                    ) >= 80 THEN 'C'
                    ELSE 'D'
                END                                       AS "performanceGrade",
                MIN(qi."created_at")                      AS "periodFrom",
                MAX(COALESCE(qi."inspectedAt", qi."created_at")) AS "periodTo"
            FROM qc_inspections qi
            LEFT JOIN goods_receive_notes grn ON grn."id" = qi."grnId"
            LEFT JOIN purchase_orders po ON po."id" = qi."poId"
            INNER JOIN vendors v ON v."id" = COALESCE(grn."vendorId", po."vendorId")
            WHERE qi."deleted_at" IS NULL
            GROUP BY
                v."id",
                v."display_name",
                v."legal_name",
                v."vendor_code",
                COALESCE(po."companyId", grn."companyId"),
                COALESCE(qi."sectorId", grn."sectorId")
        SQL);

        // ---------------------------------------------------------------
        // 4) Receipt Accuracy (GRN line discrepancies)
        // ---------------------------------------------------------------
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

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS qc_receipt_accuracy_view');
        DB::statement('DROP VIEW IF EXISTS qc_quality_performance_view');
        DB::statement('DROP VIEW IF EXISTS qc_failure_analysis_view');
        DB::statement('DROP VIEW IF EXISTS qc_quality_assurance_view');
    }
};
