<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // ---------- Indexes the audit lateral joins depend on ----------
        foreach ([
            'idx_audit_pri_request_item   ON public.purchase_requisition_items ("requestItemId")',
            'idx_audit_pqi_pr_item        ON public.product_request_items ("prItemId")',
            'idx_audit_rfqi_pr_item       ON public.rfq_items ("prItemId")',
            'idx_audit_vqi_pr_item        ON public.vendor_quotation_items ("prItemId")',
            'idx_audit_vqi_rfq_item       ON public.vendor_quotation_items ("rfqItemId")',
            'idx_audit_poi_pr_item        ON public.purchase_order_items ("prItemId")',
            'idx_audit_gi_po_item         ON public.grn_items ("poItemId")',
            'idx_audit_qi_po_item         ON public.qc_inspections ("poItemId")',
            'idx_audit_qi_grn_item        ON public.qc_inspections ("grnItemId")',
            'idx_audit_qf_inspection      ON public.qc_failed_items ("qcInspectionId")',
        ] as $idx) {
            DB::statement('CREATE INDEX IF NOT EXISTS ' . $idx);
        }

        // ---------- 1. TRACE: one row per PR item ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_procurement_trace_view AS
            SELECT
                pri.id AS "prItemId",
                pr.id AS "prId",
                pr."prNo",
                pr.title AS "prTitle",
                pr."prType",
                pr."companyId",
                pr."sectorId",
                s.name AS "sectorName",
                pr."departmentId",
                d.name AS "departmentName",
                pr.status AS "prStatus",
                pr."isFromRequests",
                pr."prDate",
                pr."requiredDate" AS "prRequiredDate",
                pr.created_at AS "prCreatedAt",
                pr."submittedAt" AS "prSubmittedAt",
                pr."approvedAt" AS "prApprovedAt",
                pr."createdBy" AS "prCreatedById",
                cu.name AS "prCreatedByName",
                pr."approvedBy" AS "prApprovedById",
                au.name AS "prApprovedByName",

                pri."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                pri.status AS "prItemStatus",

                -- Request stage
                COALESCE(rq."requestItemCount", 0) AS "requestItemCount",
                rq."requestNos",
                rq."requestStatuses",
                COALESCE(rq."requestedQty", 0) AS "requestedQty",
                COALESCE(rq."requestApprovedQty", 0) AS "requestApprovedQty",
                rq."requestEstPrice",
                rq."firstRequestCreatedAt",
                rq."firstRequestApprovedAt",

                -- PR stage
                pri.quantity AS "prQty",
                pri."orderedQty" AS "prOrderedQty",
                pri."pendingQty" AS "prPendingQty",
                pri."estimatedPrice" AS "prEstPrice",
                pri."totalAmount" AS "prAmount",

                -- RFQ stage
                COALESCE(rf."rfqCount", 0) AS "rfqCount",
                rf."rfqNos",
                rf."firstRfqDate",
                rf."lastRfqDueDate",

                -- Quotation stage
                COALESCE(qt."quotationCount", 0) AS "quotationCount",
                COALESCE(qt."quotedVendorCount", 0) AS "quotedVendorCount",
                qt."lowestQuotePrice",
                qt."highestQuotePrice",
                qt."firstQuotationDate",

                -- PO stage (cancelled POs excluded from qty/price, counted separately)
                COALESCE(pol."poCount", 0) AS "poCount",
                COALESCE(pol."cancelledPoCount", 0) AS "cancelledPoCount",
                pol."poNos",
                pol."poStatuses",
                pol."poVendors",
                pol."firstPoDate",
                pol."firstPoApprovedAt",
                COALESCE(pol."poSelfApproved", false) AS "poSelfApproved",
                COALESCE(pol."poQty", 0) AS "poQty",
                COALESCE(pol."poReceivedQty", 0) AS "poReceivedQty",
                COALESCE(pol."poAcceptedQty", 0) AS "poAcceptedQty",
                COALESCE(pol."poRejectedQty", 0) AS "poRejectedQty",
                COALESCE(pol."poInvoicedQty", 0) AS "poInvoicedQty",
                pol."poAvgPrice",
                pol."awardedQuotePrice",
                COALESCE(pol."poAmount", 0) AS "poAmount",
                COALESCE(pol."cancelledPoReceivedQty", 0) AS "cancelledPoReceivedQty",

                -- GRN stage
                COALESCE(gr."grnCount", 0) AS "grnCount",
                gr."grnNos",
                gr."firstGrnDate",
                gr."lastGrnDate",
                COALESCE(gr."grnReceivedQty", 0) AS "grnReceivedQty",
                COALESCE(gr."grnAcceptedQty", 0) AS "grnAcceptedQty",
                COALESCE(gr."grnRejectedQty", 0) AS "grnRejectedQty",
                COALESCE(gr."grnPendingQcQty", 0) AS "grnPendingQcQty",
                gr."grnAvgPrice",
                COALESCE(gr."grnAmount", 0) AS "grnAmount",

                -- QC stage
                COALESCE(qc."qcCount", 0) AS "qcCount",
                COALESCE(qc."qcPassedQty", 0) AS "qcPassedQty",
                COALESCE(qc."qcFailedQty", 0) AS "qcFailedQty",
                COALESCE(qc."qcPendingQty", 0) AS "qcPendingQty",
                qc."qcResults",
                qc."lastQcAt",

                -- Variances
                COALESCE(pol."poQty", 0) - pri.quantity AS "poVsPrQtyVariance",
                COALESCE(gr."grnReceivedQty", 0) - COALESCE(pol."poQty", 0) AS "grnVsPoQtyVariance",
                pol."poAvgPrice" - pol."awardedQuotePrice" AS "poVsQuotePriceVariance",
                pol."poAvgPrice" - pri."estimatedPrice" AS "poVsPrPriceVariance",
                gr."grnAvgPrice" - pol."poAvgPrice" AS "grnVsPoPriceVariance",

                -- Cycle time (days)
                ROUND(EXTRACT(EPOCH FROM (pr.created_at - rq."firstRequestApprovedAt")) / 86400.0, 1) AS "daysRequestApprovalToPr",
                ROUND(EXTRACT(EPOCH FROM (pr."approvedAt" - pr."submittedAt")) / 86400.0, 1) AS "daysPrApproval",
                ROUND(EXTRACT(EPOCH FROM (pol."firstPoDate"::timestamp - pr."approvedAt")) / 86400.0, 1) AS "daysPrApprovedToPo",
                ROUND(EXTRACT(EPOCH FROM (gr."firstGrnDate"::timestamp - pol."firstPoDate"::timestamp)) / 86400.0, 1) AS "daysPoToFirstGrn",
                ROUND(EXTRACT(EPOCH FROM (gr."firstGrnDate"::timestamp - pr.created_at)) / 86400.0, 1) AS "daysPrToFirstGrn"

            FROM public.purchase_requisition_items pri
            JOIN public.purchase_requisitions pr
                ON pr.id = pri."prId" AND pr.deleted_at IS NULL
            LEFT JOIN public.sectors s ON s.id = pr."sectorId"
            LEFT JOIN public.departments d ON d.id = pr."departmentId"
            LEFT JOIN public.users cu ON cu.id = pr."createdBy"
            LEFT JOIN public.users au ON au.id = pr."approvedBy"
            LEFT JOIN public.products_view p ON p.id = pri."productId"

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(DISTINCT pqi.id) AS "requestItemCount",
                    STRING_AGG(DISTINCT prq."requestNo", ', ') AS "requestNos",
                    STRING_AGG(DISTINCT prq.status, ', ') AS "requestStatuses",
                    SUM(pqi."requestedQty") AS "requestedQty",
                    SUM(COALESCE(pqi."approvedQty", 0)) AS "requestApprovedQty",
                    SUM(pqi."estimatedAmount") / NULLIF(SUM(pqi."requestedQty"), 0) AS "requestEstPrice",
                    MIN(prq.created_at) AS "firstRequestCreatedAt",
                    MIN(prq."approvedAt") AS "firstRequestApprovedAt"
                FROM public.product_request_items pqi
                JOIN public.product_requests prq
                    ON prq.id = pqi."requestId" AND prq.deleted_at IS NULL
                WHERE pqi."prItemId" = pri.id OR pqi.id = pri."requestItemId"
            ) rq ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(DISTINCT rfq.id) AS "rfqCount",
                    STRING_AGG(DISTINCT rfq."rfqNo", ', ') AS "rfqNos",
                    MIN(rfq."issueDate") AS "firstRfqDate",
                    MAX(rfq."dueDate") AS "lastRfqDueDate"
                FROM public.rfq_items ri
                JOIN public.rfqs rfq ON rfq.id = ri."rfqId" AND rfq.deleted_at IS NULL
                WHERE ri."prItemId" = pri.id
            ) rf ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(DISTINCT vq.id) AS "quotationCount",
                    COUNT(DISTINCT vq."vendorId") AS "quotedVendorCount",
                    MIN(qi."unitPrice") AS "lowestQuotePrice",
                    MAX(qi."unitPrice") AS "highestQuotePrice",
                    MIN(vq."quotationDate") AS "firstQuotationDate"
                FROM public.vendor_quotation_items qi
                JOIN public.vendor_quotations vq
                    ON vq.id = qi."quotationId" AND vq.deleted_at IS NULL
                WHERE qi."prItemId" = pri.id
                   OR qi."rfqItemId" IN (
                        SELECT ri2.id FROM public.rfq_items ri2 WHERE ri2."prItemId" = pri.id
                   )
            ) qt ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(DISTINCT x."poId") FILTER (WHERE x."isActive") AS "poCount",
                    COUNT(DISTINCT x."poId") FILTER (WHERE NOT x."isActive") AS "cancelledPoCount",
                    STRING_AGG(DISTINCT x."poNo", ', ') AS "poNos",
                    STRING_AGG(DISTINCT x."poStatus", ', ') AS "poStatuses",
                    STRING_AGG(DISTINCT x."vendorName", ', ') FILTER (WHERE x."isActive") AS "poVendors",
                    ARRAY_AGG(DISTINCT x."poItemId") AS "poItemIds",
                    MIN(x."poDate") FILTER (WHERE x."isActive") AS "firstPoDate",
                    MIN(x."approvedAt") FILTER (WHERE x."isActive") AS "firstPoApprovedAt",
                    BOOL_OR(x."createdBy" IS NOT NULL AND x."createdBy" = x."approvedBy")
                        FILTER (WHERE x."isActive") AS "poSelfApproved",
                    SUM(x.quantity) FILTER (WHERE x."isActive") AS "poQty",
                    SUM(x."receivedQty") FILTER (WHERE x."isActive") AS "poReceivedQty",
                    SUM(x."acceptedQty") FILTER (WHERE x."isActive") AS "poAcceptedQty",
                    SUM(x."rejectedQty") FILTER (WHERE x."isActive") AS "poRejectedQty",
                    SUM(x."invoicedQty") FILTER (WHERE x."isActive") AS "poInvoicedQty",
                    SUM(x."unitPrice" * x.quantity) FILTER (WHERE x."isActive")
                        / NULLIF(SUM(x.quantity) FILTER (WHERE x."isActive"), 0) AS "poAvgPrice",
                    SUM(x."quoteUnitPrice" * x.quantity) FILTER (WHERE x."isActive" AND x."quoteUnitPrice" IS NOT NULL)
                        / NULLIF(SUM(x.quantity) FILTER (WHERE x."isActive" AND x."quoteUnitPrice" IS NOT NULL), 0) AS "awardedQuotePrice",
                    SUM(x."totalAmount") FILTER (WHERE x."isActive") AS "poAmount",
                    SUM(COALESCE(x."receivedQty", 0) + COALESCE(x."acceptedQty", 0))
                        FILTER (WHERE NOT x."isActive") AS "cancelledPoReceivedQty"
                FROM (
                    SELECT
                        poi.id AS "poItemId",
                        poi."poId",
                        po."poNo",
                        po.status AS "poStatus",
                        po."poDate",
                        po."approvedAt",
                        po."createdBy",
                        po."approvedBy",
                        poi.quantity,
                        poi."receivedQty",
                        poi."acceptedQty",
                        poi."rejectedQty",
                        poi."invoicedQty",
                        poi."unitPrice",
                        poi."totalAmount",
                        qq."unitPrice" AS "quoteUnitPrice",
                        COALESCE(v.display_name, v.legal_name, v.vendor_code) AS "vendorName",
                        (COALESCE(po.status, '') <> 'cancelled') AS "isActive"
                    FROM public.purchase_order_items poi
                    JOIN public.purchase_orders po
                        ON po.id = poi."poId" AND po.deleted_at IS NULL
                    LEFT JOIN public.vendors v ON v.id = po."vendorId"
                    LEFT JOIN public.vendor_quotation_items qq ON qq.id = poi."quotationItemId"
                    WHERE poi."prItemId" = pri.id
                ) x
            ) pol ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(DISTINCT g.id) AS "grnCount",
                    STRING_AGG(DISTINCT g."grnNo", ', ') AS "grnNos",
                    MIN(g."grnDate") AS "firstGrnDate",
                    MAX(g."grnDate") AS "lastGrnDate",
                    SUM(gi."receivedQty") AS "grnReceivedQty",
                    SUM(gi."acceptedQty") AS "grnAcceptedQty",
                    SUM(gi."rejectedQty") AS "grnRejectedQty",
                    SUM(gi."pendingQcQty") AS "grnPendingQcQty",
                    SUM(gi."unitPrice" * gi."receivedQty") / NULLIF(SUM(gi."receivedQty"), 0) AS "grnAvgPrice",
                    SUM(gi."totalAmount") AS "grnAmount"
                FROM public.grn_items gi
                JOIN public.goods_receive_notes g
                    ON g.id = gi."grnId" AND g.deleted_at IS NULL
                WHERE gi."poItemId" = ANY(pol."poItemIds")
            ) gr ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(*) AS "qcCount",
                    SUM(qi."passedQty") AS "qcPassedQty",
                    SUM(qi."failedQty") AS "qcFailedQty",
                    SUM(qi."pendingQty") AS "qcPendingQty",
                    STRING_AGG(DISTINCT qi.result, ', ') AS "qcResults",
                    MAX(qi."inspectedAt") AS "lastQcAt"
                FROM public.qc_inspections qi
                WHERE qi.deleted_at IS NULL
                  AND qi."poItemId" = ANY(pol."poItemIds")
            ) qc ON TRUE
        SQL);

        // ---------- 2. EXCEPTIONS: one row per triggered rule ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_procurement_exception_view AS
            SELECT
                t."prItemId",
                t."prId",
                t."prNo",
                t."prDate",
                t."companyId",
                t."sectorId",
                t."sectorName",
                t."productId",
                t."categoryId",
                t."productName",
                t."requestNos",
                t."poNos",
                t."grnNos",
                e.code AS "exceptionCode",
                e.severity,
                e.description AS "exceptionDescription",
                e.detail AS "exceptionDetail"
            FROM public.audit_procurement_trace_view t
            CROSS JOIN LATERAL (VALUES
                ('PO_BEFORE_PR_APPROVAL', 'high',
                 'PO dated before the PR was approved',
                 CONCAT('PO date ', t."firstPoDate", ' / PR approved ', t."prApprovedAt"::date),
                 (t."firstPoDate" IS NOT NULL AND t."prApprovedAt" IS NOT NULL
                  AND t."firstPoDate" < t."prApprovedAt"::date)),
                ('GRN_BEFORE_PO_APPROVAL', 'high',
                 'Goods received before the PO was approved',
                 CONCAT('GRN date ', t."firstGrnDate", ' / PO approved ', t."firstPoApprovedAt"::date),
                 (t."firstGrnDate" IS NOT NULL AND t."firstPoApprovedAt" IS NOT NULL
                  AND t."firstGrnDate" < t."firstPoApprovedAt"::date)),
                ('PO_QTY_EXCEEDS_PR', 'medium',
                 'Ordered quantity exceeds the approved PR quantity',
                 CONCAT('PR ', t."prQty", ' / PO ', t."poQty"),
                 (t."poQty" > t."prQty")),
                ('OVER_RECEIPT', 'high',
                 'Received quantity exceeds ordered quantity',
                 CONCAT('PO ', t."poQty", ' / GRN ', t."grnReceivedQty"),
                 (t."poQty" > 0 AND t."grnReceivedQty" > t."poQty")),
                ('PO_PRICE_ABOVE_QUOTE', 'high',
                 'PO unit price is higher than the awarded quotation price',
                 CONCAT('Quote ', ROUND(t."awardedQuotePrice", 2), ' / PO ', ROUND(t."poAvgPrice", 2)),
                 (t."awardedQuotePrice" IS NOT NULL AND t."poAvgPrice" > t."awardedQuotePrice" + 0.005)),
                ('PO_PRICE_ABOVE_REQUEST_EST', 'medium',
                 'PO price is more than 10% above the request estimate',
                 CONCAT('Request est ', ROUND(t."requestEstPrice", 2), ' / PO ', ROUND(t."poAvgPrice", 2)),
                 (COALESCE(t."requestEstPrice", 0) > 0 AND t."poAvgPrice" > t."requestEstPrice" * 1.10)),
                ('NOT_LOWEST_BID', 'low',
                 'PO placed on a quotation that is not the lowest bid',
                 CONCAT('Lowest ', ROUND(t."lowestQuotePrice", 2), ' / Awarded ', ROUND(t."awardedQuotePrice", 2)),
                 (t."awardedQuotePrice" IS NOT NULL AND t."lowestQuotePrice" IS NOT NULL
                  AND t."awardedQuotePrice" > t."lowestQuotePrice" + 0.005)),
                ('SINGLE_QUOTATION', 'medium',
                 'PO placed with only one quotation (no competitive comparison)',
                 CONCAT('Quotations: ', t."quotationCount"),
                 (t."poCount" > 0 AND t."quotationCount" = 1)),
                ('NO_QUOTATION', 'high',
                 'PO placed with no quotation on record',
                 'No vendor_quotation_items linked to this PR item',
                 (t."poCount" > 0 AND t."quotationCount" = 0)),
                ('GRN_PRICE_MISMATCH', 'medium',
                 'GRN unit price differs from PO unit price',
                 CONCAT('PO ', ROUND(t."poAvgPrice", 2), ' / GRN ', ROUND(t."grnAvgPrice", 2)),
                 (t."poAvgPrice" IS NOT NULL AND t."grnAvgPrice" IS NOT NULL
                  AND ABS(t."grnAvgPrice" - t."poAvgPrice") > 0.005)),
                ('ACCEPTED_EXCEEDS_QC_PASSED', 'high',
                 'GRN accepted quantity exceeds QC passed quantity',
                 CONCAT('GRN accepted ', t."grnAcceptedQty", ' / QC passed ', t."qcPassedQty"),
                 (t."qcCount" > 0 AND t."grnAcceptedQty" > t."qcPassedQty")),
                ('QC_PENDING', 'medium',
                 'Received goods still pending QC decision',
                 CONCAT('GRN pending ', t."grnPendingQcQty", ' / QC pending ', t."qcPendingQty"),
                 (t."grnPendingQcQty" > 0 OR t."qcPendingQty" > 0)),
                ('CANCELLED_PO_RECEIPT', 'high',
                 'Goods received or accepted against a cancelled PO',
                 CONCAT('Qty on cancelled PO: ', t."cancelledPoReceivedQty"),
                 (t."cancelledPoReceivedQty" > 0)),
                ('SELF_APPROVED_PR', 'medium',
                 'PR created and approved by the same user',
                 CONCAT('User: ', t."prCreatedByName"),
                 (t."prCreatedById" IS NOT NULL AND t."prCreatedById" = t."prApprovedById")),
                ('SELF_APPROVED_PO', 'medium',
                 'PO created and approved by the same user',
                 t."poNos",
                 t."poSelfApproved"),
                ('APPROVED_NOT_ORDERED', 'medium',
                 'Approved PR item not ordered after 30 days',
                 CONCAT('Approved ', t."prApprovedAt"::date),
                 (t."prStatus" = 'approved' AND t."poCount" = 0 AND t."prApprovedAt" IS NOT NULL
                  AND t."prApprovedAt" < NOW() - INTERVAL '30 days')),
                ('ORDERED_NOT_RECEIVED', 'low',
                 'PO issued over 30 days ago with no GRN',
                 CONCAT('First PO ', t."firstPoDate"),
                 (t."poCount" > 0 AND t."grnCount" = 0 AND t."firstPoDate" < CURRENT_DATE - 30))
            ) AS e(code, severity, description, detail, triggered)
            WHERE e.triggered
        SQL);

        // ---------- 3. GRN LINE: one row per grn_item (Receiving & QC tab) ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_grn_line_view AS
            SELECT
                gi.id AS "grnItemId",
                g.id AS "grnId",
                g."grnNo",
                g."grnDate",
                g.status AS "grnStatus",
                g."companyId",
                g."sectorId",
                s.name AS "sectorName",
                g."requiresQc",
                g."stockPostedAt",
                g."parentGrnId",
                g."receivedBy",
                ru.name AS "receivedByName",

                po.id AS "poId",
                po."poNo",
                po."poDate",
                po.status AS "poStatus",
                po."vendorId",
                COALESCE(v.display_name, v.legal_name, v.vendor_code) AS "vendorName",
                poi.id AS "poItemId",
                poi.quantity AS "poQty",
                poi."receivedQty" AS "poItemReceivedQty",
                poi."unitPrice" AS "poUnitPrice",

                pr.id AS "prId",
                pr."prNo",

                gi."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                gi."orderedQty",
                gi."previouslyReceivedQty",
                gi."receivedQty",
                gi."acceptedQty",
                gi."rejectedQty",
                gi."pendingQcQty",
                gi."receivedQty" - (COALESCE(gi."acceptedQty", 0) + COALESCE(gi."rejectedQty", 0) + COALESCE(gi."pendingQcQty", 0)) AS "unaccountedQty",
                gi."unitPrice" AS "grnUnitPrice",
                gi."unitPrice" - poi."unitPrice" AS "priceVariance",
                gi."totalAmount",
                gi."batchNo",
                gi."lotNo",
                gi."expiryDate",
                gi.status AS "grnItemStatus",
                gi."rejectionReason",

                COALESCE(qc."qcCount", 0) AS "qcCount",
                qc."inspectionNos",
                qc."qcResults",
                qc."qcStatuses",
                COALESCE(qc."qcPassedQty", 0) AS "qcPassedQty",
                COALESCE(qc."qcFailedQty", 0) AS "qcFailedQty",
                COALESCE(qc."qcPendingQty", 0) AS "qcPendingQty",
                qc."inspectors",
                qc."lastInspectedAt",
                COALESCE(qf."failedItemQty", 0) AS "failedItemQty",
                COALESCE(qf."returnedQty", 0) AS "returnedToVendorQty",
                COALESCE(qf."failedValue", 0) AS "failedValue",
                qf."failedItemStatuses"

            FROM public.grn_items gi
            JOIN public.goods_receive_notes g
                ON g.id = gi."grnId" AND g.deleted_at IS NULL
            LEFT JOIN public.sectors s ON s.id = g."sectorId"
            LEFT JOIN public.users ru ON ru.id = g."receivedBy"
            LEFT JOIN public.purchase_order_items poi ON poi.id = gi."poItemId"
            LEFT JOIN public.purchase_orders po
                ON po.id = poi."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.purchase_requisition_items pri ON pri.id = poi."prItemId"
            LEFT JOIN public.purchase_requisitions pr ON pr.id = pri."prId"
            LEFT JOIN public.products_view p ON p.id = gi."productId"

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(*) AS "qcCount",
                    ARRAY_AGG(qi.id) AS "ids",
                    STRING_AGG(qi."inspectionNo", ', ') AS "inspectionNos",
                    STRING_AGG(DISTINCT qi.result, ', ') AS "qcResults",
                    STRING_AGG(DISTINCT qi.status, ', ') AS "qcStatuses",
                    SUM(qi."passedQty") AS "qcPassedQty",
                    SUM(qi."failedQty") AS "qcFailedQty",
                    SUM(qi."pendingQty") AS "qcPendingQty",
                    STRING_AGG(DISTINCT u.name, ', ') AS "inspectors",
                    MAX(qi."inspectedAt") AS "lastInspectedAt"
                FROM public.qc_inspections qi
                LEFT JOIN public.users u ON u.id = qi."inspectedBy"
                WHERE qi.deleted_at IS NULL
                  AND (
                        qi."grnItemId" = gi.id
                        OR (qi."grnItemId" IS NULL
                            AND qi."poItemId" = gi."poItemId"
                            AND qi."batchNo" IS NOT DISTINCT FROM gi."batchNo")
                  )
            ) qc ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    SUM(f."failedQty") AS "failedItemQty",
                    SUM(f."returnedQty") AS "returnedQty",
                    SUM(f."failedQty" * COALESCE(f."unitCost", 0)) AS "failedValue",
                    STRING_AGG(DISTINCT f.status, ', ') AS "failedItemStatuses"
                FROM public.qc_failed_items f
                WHERE f."qcInspectionId" = ANY(qc."ids")
            ) qf ON TRUE
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.audit_grn_line_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_procurement_exception_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_procurement_trace_view');
    }
};