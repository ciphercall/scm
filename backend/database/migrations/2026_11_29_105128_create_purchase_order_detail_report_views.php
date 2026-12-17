<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Purchase Order detail report ("first to last"):
 *   Request -> PR -> RFQ -> Quotation -> PO (approval, sent) -> Delivery schedule
 *   -> GRN -> QC -> Invoice / 3-way match -> payment %
 *
 * The spine is the PO (not the PR item), so direct POs without a requisition are included.
 * All stage aggregates are SET-BASED (one grouped pass per table), never per-row LATERAL.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach ([
            'idx_po_rpt_poi_po ON public.purchase_order_items ("poId")',
            'idx_po_rpt_ds_po_item ON public.po_delivery_schedules ("poItemId")',
            'idx_po_rpt_gi_po_item ON public.grn_items ("poItemId")',
            'idx_po_rpt_grn_po ON public.goods_receive_notes ("poId")',
            'idx_po_rpt_qc_po ON public.qc_inspections ("poId")',
            'idx_po_rpt_qf_po_item ON public.qc_failed_items ("poItemId")',
            'idx_po_rpt_twm_po ON public.three_way_matches ("poId")',
        ] as $idx) {
            DB::statement('CREATE INDEX IF NOT EXISTS ' . $idx);
        }

        // ---------- 1. LIFECYCLE: one row per PO item ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_lifecycle_view AS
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
                po."expectedDeliveryDate",
                po."actualDeliveryDate",
                COALESCE(po."requiresQc", false) AS "requiresQc",
                po."createdBy" AS "poCreatedById",
                cu.name AS "poCreatedByName",
                po.created_at AS "poCreatedAt",
                po."submittedAt" AS "poSubmittedAt",
                po."approvedBy" AS "poApprovedById",
                au.name AS "poApprovedByName",
                po."approvedAt" AS "poApprovedAt",
                po."sentAt" AS "poSentAt",
                po."paymentTerms",
                po."deliveryTerms",
                po.subtotal AS "poSubtotal",
                po."taxAmount" AS "poTaxAmount",
                po."discountAmount" AS "poDiscountAmount",
                po."freightCharges" AS "poFreightCharges",
                po."otherCharges" AS "poOtherCharges",
                po."grandTotal" AS "poGrandTotal",
                po."receivedPercentage",
                po."invoicedPercentage",
                po."paidPercentage",
                po."cancellationReason",

                -- PO item
                poi."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                poi.quantity AS "poQty",
                poi."unitPrice" AS "poUnitPrice",
                poi.discount AS "poItemDiscount",
                poi."taxAmount" AS "poItemTax",
                poi."totalAmount" AS "poItemAmount",
                COALESCE(poi."receivedQty", 0) AS "poItemReceivedQty",
                COALESCE(poi."acceptedQty", 0) AS "poItemAcceptedQty",
                COALESCE(poi."rejectedQty", 0) AS "poItemRejectedQty",
                COALESCE(poi."invoicedQty", 0) AS "poItemInvoicedQty",

                -- Upstream: requisition, request, RFQ, quotation
                pri.id AS "prItemId",
                pr.id AS "prId",
                pr."prNo",
                pr.status AS "prStatus",
                pr."prDate",
                pr.created_at AS "prCreatedAt",
                pr."approvedAt" AS "prApprovedAt",
                prau.name AS "prApprovedByName",
                pri.quantity AS "prQty",
                pri."estimatedPrice" AS "prEstPrice",
                rq."requestNos",
                rq."requestFromSectors",
                rq."requestToSectors",
                COALESCE(rq."requestedQty", 0) AS "requestedQty",
                rq."firstRequestApprovedAt",
                rf."rfqNos",
                rf."firstRfqDate",
                vq."quotationNo",
                vq."vendorQuotationNo",
                vq."quotationDate",
                qq."unitPrice" AS "quotedUnitPrice",
                COALESCE(qt."quotationCount", 0) AS "quotationCount",
                COALESCE(qt."quotedVendorCount", 0) AS "quotedVendorCount",
                qt."lowestQuotePrice",

                -- Delivery schedule
                COALESCE(dl."scheduleCount", 0) AS "scheduleCount",
                COALESCE(dl."scheduledQty", 0) AS "scheduledQty",
                dl."firstScheduledDate",
                dl."lastScheduledDate",
                dl."deliverySectors",

                -- GRN
                COALESCE(gra."grnCount", 0) AS "grnCount",
                gra."grnNos",
                gra."firstGrnDate",
                gra."lastGrnDate",
                COALESCE(gra."grnReceivedQty", 0) AS "grnReceivedQty",
                COALESCE(gra."grnAcceptedQty", 0) AS "grnAcceptedQty",
                COALESCE(gra."grnRejectedQty", 0) AS "grnRejectedQty",
                COALESCE(gra."grnPendingQcQty", 0) AS "grnPendingQcQty",
                gra."grnAvgPrice",
                COALESCE(gra."grnAmount", 0) AS "grnAmount",
                gra."grnSectors",

                -- QC
                COALESCE(qca."qcCount", 0) AS "qcCount",
                qca."inspectionNos",
                qca."qcResults",
                COALESCE(qca."qcPassedQty", 0) AS "qcPassedQty",
                COALESCE(qca."qcFailedQty", 0) AS "qcFailedQty",
                COALESCE(qca."qcPendingQty", 0) AS "qcPendingQty",
                qca."lastQcAt",
                COALESCE(fa."failedItemQty", 0) AS "failedItemQty",
                COALESCE(fa."returnedToVendorQty", 0) AS "returnedToVendorQty",
                COALESCE(fa."failedValue", 0) AS "failedValue",

                -- Invoice / 3-way match (PO level: the match table has no item link)
                COALESCE(tw."matchCount", 0) AS "matchCount",
                tw."invoiceNos",
                tw."matchStatuses",

                -- Derived: quantities, prices
                poi.quantity - COALESCE(gra."grnReceivedQty", 0) AS "pendingDeliveryQty",
                GREATEST(COALESCE(gra."grnReceivedQty", 0) - poi.quantity, 0) AS "overReceiptQty",
                poi."unitPrice" - qq."unitPrice" AS "poVsQuotePriceVariance",
                poi."unitPrice" - pri."estimatedPrice" AS "poVsPrPriceVariance",
                gra."grnAvgPrice" - poi."unitPrice" AS "grnVsPoPriceVariance",
                (po."createdBy" IS NOT NULL AND po."createdBy" = po."approvedBy") AS "poSelfApproved",

                -- Derived: delivery outcome
                CASE
                    WHEN COALESCE(po.status, '') = 'cancelled' THEN 'Cancelled'
                    WHEN poi.quantity > 0 AND COALESCE(gra."grnReceivedQty", 0) >= poi.quantity THEN
                        CASE WHEN po."expectedDeliveryDate" IS NOT NULL
                                  AND gra."lastGrnDate" > po."expectedDeliveryDate"
                             THEN 'Delivered late' ELSE 'Delivered on time' END
                    WHEN COALESCE(gra."grnReceivedQty", 0) > 0 THEN
                        CASE WHEN po."expectedDeliveryDate" < CURRENT_DATE
                             THEN 'Partial - overdue' ELSE 'Partially delivered' END
                    WHEN po."expectedDeliveryDate" < CURRENT_DATE THEN 'Overdue'
                    ELSE 'Awaiting delivery'
                END AS "deliveryState",
                CASE
                    WHEN COALESCE(po.status, '') = 'cancelled' THEN NULL
                    WHEN poi.quantity > 0 AND COALESCE(gra."grnReceivedQty", 0) >= poi.quantity
                        THEN (gra."lastGrnDate" - po."expectedDeliveryDate")
                    WHEN po."expectedDeliveryDate" < CURRENT_DATE
                        THEN (CURRENT_DATE - po."expectedDeliveryDate")
                    ELSE NULL
                END AS "deliveryDelayDays",

                -- Derived: cycle time (days)
                (po."poDate" - pr."prDate") AS "daysPrToPo",
                ROUND(EXTRACT(EPOCH FROM (po."approvedAt" - po."submittedAt")) / 86400.0, 1) AS "daysPoApproval",
                (gra."firstGrnDate" - po."poDate") AS "daysPoToFirstGrn",
                (gra."lastGrnDate" - po."poDate") AS "daysPoToLastGrn",

                -- Sector filter arrays (hidden from API output)
                ARRAY(
                    SELECT DISTINCT sid
                    FROM UNNEST(
                        ARRAY[po."sectorId", pr."sectorId"]::bigint[]
                        || COALESCE(rq."requestFromSectorIds", '{}'::bigint[])
                        || COALESCE(rq."requestToSectorIds", '{}'::bigint[])
                        || COALESCE(dl."deliverySectorIds", '{}'::bigint[])
                        || COALESCE(gra."grnSectorIds", '{}'::bigint[])
                    ) AS sid
                    WHERE sid IS NOT NULL
                ) AS "involvedSectorIds"

            FROM public.purchase_order_items poi
            JOIN public.purchase_orders po ON po.id = poi."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.sectors s ON s.id = po."sectorId"
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.users cu ON cu.id = po."createdBy"
            LEFT JOIN public.users au ON au.id = po."approvedBy"
            LEFT JOIN public.products_view p ON p.id = poi."productId"
            LEFT JOIN public.purchase_requisition_items pri ON pri.id = poi."prItemId"
            LEFT JOIN public.purchase_requisitions pr ON pr.id = pri."prId" AND pr.deleted_at IS NULL
            LEFT JOIN public.users prau ON prau.id = pr."approvedBy"
            LEFT JOIN public.vendor_quotations vq ON vq.id = po."quotationId" AND vq.deleted_at IS NULL
            LEFT JOIN public.vendor_quotation_items qq ON qq.id = poi."quotationItemId"

            -- Request (either link direction)
            LEFT JOIN (
                SELECT
                    m."prItemId",
                    STRING_AGG(DISTINCT prq."requestNo", ', ') AS "requestNos",
                    STRING_AGG(DISTINCT fs.name, ', ') AS "requestFromSectors",
                    STRING_AGG(DISTINCT ts.name, ', ') AS "requestToSectors",
                    ARRAY_AGG(DISTINCT prq."sectorId"::bigint) FILTER (WHERE prq."sectorId" IS NOT NULL) AS "requestFromSectorIds",
                    ARRAY_AGG(DISTINCT prq."toSectorId"::bigint) FILTER (WHERE prq."toSectorId" IS NOT NULL) AS "requestToSectorIds",
                    SUM(pqi."requestedQty") AS "requestedQty",
                    MIN(prq."approvedAt") AS "firstRequestApprovedAt"
                FROM (
                    SELECT pqi0."prItemId", pqi0.id AS "reqItemId"
                    FROM public.product_request_items pqi0
                    WHERE pqi0."prItemId" IS NOT NULL
                    UNION
                    SELECT pri0.id, pri0."requestItemId"
                    FROM public.purchase_requisition_items pri0
                    WHERE pri0."requestItemId" IS NOT NULL
                ) m
                JOIN public.product_request_items pqi ON pqi.id = m."reqItemId"
                JOIN public.product_requests prq ON prq.id = pqi."requestId" AND prq.deleted_at IS NULL
                LEFT JOIN public.sectors fs ON fs.id = prq."sectorId"
                LEFT JOIN public.sectors ts ON ts.id = prq."toSectorId"
                GROUP BY m."prItemId"
            ) rq ON rq."prItemId" = pri.id

            -- RFQ
            LEFT JOIN (
                SELECT
                    ri."prItemId",
                    STRING_AGG(DISTINCT rfq."rfqNo", ', ') AS "rfqNos",
                    MIN(rfq."issueDate") AS "firstRfqDate"
                FROM public.rfq_items ri
                JOIN public.rfqs rfq ON rfq.id = ri."rfqId" AND rfq.deleted_at IS NULL
                WHERE ri."prItemId" IS NOT NULL
                GROUP BY ri."prItemId"
            ) rf ON rf."prItemId" = pri.id

            -- Quotations received for the PR item
            LEFT JOIN (
                SELECT
                    x."prItemId",
                    COUNT(DISTINCT vq2.id) AS "quotationCount",
                    COUNT(DISTINCT vq2."vendorId") AS "quotedVendorCount",
                    MIN(x."unitPrice") AS "lowestQuotePrice"
                FROM (
                    SELECT qi.id AS "qiId", qi."quotationId", qi."unitPrice", qi."prItemId"
                    FROM public.vendor_quotation_items qi
                    WHERE qi."prItemId" IS NOT NULL
                    UNION
                    SELECT qi.id, qi."quotationId", qi."unitPrice", ri."prItemId"
                    FROM public.vendor_quotation_items qi
                    JOIN public.rfq_items ri ON ri.id = qi."rfqItemId"
                    WHERE ri."prItemId" IS NOT NULL
                ) x
                JOIN public.vendor_quotations vq2 ON vq2.id = x."quotationId" AND vq2.deleted_at IS NULL
                GROUP BY x."prItemId"
            ) qt ON qt."prItemId" = pri.id

            -- Delivery schedule per PO item
            LEFT JOIN (
                SELECT
                    ds."poItemId",
                    COUNT(*) AS "scheduleCount",
                    SUM(ds."scheduledQty") AS "scheduledQty",
                    MIN(ds."scheduledDate") AS "firstScheduledDate",
                    MAX(ds."scheduledDate") AS "lastScheduledDate",
                    STRING_AGG(DISTINCT dsec.name, ', ') AS "deliverySectors",
                    ARRAY_AGG(DISTINCT ds."sectorId"::bigint) FILTER (WHERE ds."sectorId" IS NOT NULL) AS "deliverySectorIds"
                FROM public.po_delivery_schedules ds
                LEFT JOIN public.sectors dsec ON dsec.id = ds."sectorId"
                GROUP BY ds."poItemId"
            ) dl ON dl."poItemId" = poi.id

            -- GRN per PO item
            LEFT JOIN (
                SELECT
                    gi."poItemId",
                    COUNT(DISTINCT g.id) AS "grnCount",
                    STRING_AGG(DISTINCT g."grnNo", ', ') AS "grnNos",
                    MIN(g."grnDate") AS "firstGrnDate",
                    MAX(g."grnDate") AS "lastGrnDate",
                    SUM(gi."receivedQty") AS "grnReceivedQty",
                    SUM(gi."acceptedQty") AS "grnAcceptedQty",
                    SUM(gi."rejectedQty") AS "grnRejectedQty",
                    SUM(gi."pendingQcQty") AS "grnPendingQcQty",
                    SUM(gi."unitPrice" * gi."receivedQty") / NULLIF(SUM(gi."receivedQty"), 0) AS "grnAvgPrice",
                    SUM(gi."totalAmount") AS "grnAmount",
                    STRING_AGG(DISTINCT gsec.name, ', ') AS "grnSectors",
                    ARRAY_AGG(DISTINCT g."sectorId"::bigint) FILTER (WHERE g."sectorId" IS NOT NULL) AS "grnSectorIds"
                FROM public.grn_items gi
                JOIN public.goods_receive_notes g ON g.id = gi."grnId" AND g.deleted_at IS NULL
                LEFT JOIN public.sectors gsec ON gsec.id = g."sectorId"
                GROUP BY gi."poItemId"
            ) gra ON gra."poItemId" = poi.id

            -- QC per PO item
            LEFT JOIN (
                SELECT
                    qi."poItemId",
                    COUNT(*) AS "qcCount",
                    STRING_AGG(DISTINCT qi."inspectionNo", ', ') AS "inspectionNos",
                    STRING_AGG(DISTINCT qi.result, ', ') AS "qcResults",
                    SUM(qi."passedQty") AS "qcPassedQty",
                    SUM(qi."failedQty") AS "qcFailedQty",
                    SUM(qi."pendingQty") AS "qcPendingQty",
                    MAX(qi."inspectedAt") AS "lastQcAt"
                FROM public.qc_inspections qi
                WHERE qi.deleted_at IS NULL AND qi."poItemId" IS NOT NULL
                GROUP BY qi."poItemId"
            ) qca ON qca."poItemId" = poi.id

            -- QC failed items / vendor returns per PO item
            LEFT JOIN (
                SELECT
                    f."poItemId",
                    SUM(f."failedQty") AS "failedItemQty",
                    SUM(f."returnedQty") AS "returnedToVendorQty",
                    SUM(f."failedQty" * COALESCE(f."unitCost", 0)) AS "failedValue"
                FROM public.qc_failed_items f
                WHERE f."poItemId" IS NOT NULL
                GROUP BY f."poItemId"
            ) fa ON fa."poItemId" = poi.id

            -- Invoices / 3-way matches per PO
            LEFT JOIN (
                SELECT
                    t."poId",
                    COUNT(*) AS "matchCount",
                    STRING_AGG(DISTINCT si."invoiceNo", ', ') AS "invoiceNos",
                    STRING_AGG(DISTINCT t.status, ', ') AS "matchStatuses"
                FROM public.three_way_matches t
                LEFT JOIN public.supplier_invoices si ON si.id = t."invoiceId"
                GROUP BY t."poId"
            ) tw ON tw."poId" = po.id
        SQL);

        // ---------- 2. PO SUMMARY: one row per PO ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_summary_view AS
            SELECT
                h."poId",
                h."poNo",
                h."poDate",
                h."poStatus",
                h."purchaseType",
                h."companyId",
                h."sectorId",
                h."sectorName",
                h."vendorId",
                h."vendorName",
                h."expectedDeliveryDate",
                h."actualDeliveryDate",
                h."requiresQc",
                h."poCreatedByName",
                h."poCreatedAt",
                h."poSubmittedAt",
                h."poApprovedByName",
                h."poApprovedAt",
                h."poSentAt",
                h."paymentTerms",
                h."deliveryTerms",
                h."poSubtotal",
                h."poTaxAmount",
                h."poDiscountAmount",
                h."poFreightCharges",
                h."poOtherCharges",
                h."poGrandTotal",
                h."receivedPercentage",
                h."invoicedPercentage",
                h."paidPercentage",
                h."cancellationReason",
                h."quotationNo",
                h."quotationDate",
                h."poSelfApproved",

                a."itemCount",
                a."itemsPreview",
                a."prNos",
                a."requestNos",
                a."rfqNos",
                a."requestFromSectors",
                a."requestToSectors",
                a."deliverySectors",
                a."grnSectors",
                a."totalQty",
                a."receivedQty",
                a."acceptedQty",
                a."rejectedQty",
                a."invoicedQty",
                a."pendingDeliveryQty",
                a."poItemsAmount",
                a."grnAmount",
                a."failedValue",
                a."firstPrDate",
                a."productIdList",
                a."categoryIdList",
                a."involvedSectorIds",

                COALESCE(ga."grnCount", 0) AS "grnCount",
                ga."grnNos",
                ga."firstGrnDate",
                ga."lastGrnDate",
                COALESCE(qa."qcCount", 0) AS "qcCount",
                qa."qcResults",
                COALESCE(qa."qcFailedQty", 0) AS "qcFailedQty",
                COALESCE(qa."qcPendingQty", 0) AS "qcPendingQty",
                COALESCE(da."scheduleCount", 0) AS "scheduleCount",
                COALESCE(h."matchCount", 0) AS "matchCount",
                h."invoiceNos",
                h."matchStatuses",

                CASE
                    WHEN COALESCE(h."poStatus", '') = 'cancelled' THEN 'Cancelled'
                    WHEN a."totalQty" > 0 AND a."pendingDeliveryQty" <= 0 THEN
                        CASE WHEN h."expectedDeliveryDate" IS NOT NULL AND ga."lastGrnDate" > h."expectedDeliveryDate"
                             THEN 'Delivered late' ELSE 'Delivered on time' END
                    WHEN a."receivedQty" > 0 THEN
                        CASE WHEN h."expectedDeliveryDate" < CURRENT_DATE
                             THEN 'Partial - overdue' ELSE 'Partially delivered' END
                    WHEN h."expectedDeliveryDate" < CURRENT_DATE THEN 'Overdue'
                    ELSE 'Awaiting delivery'
                END AS "deliveryState",
                CASE
                    WHEN COALESCE(h."poStatus", '') = 'cancelled' THEN NULL
                    WHEN a."totalQty" > 0 AND a."pendingDeliveryQty" <= 0
                        THEN (ga."lastGrnDate" - h."expectedDeliveryDate")
                    WHEN h."expectedDeliveryDate" < CURRENT_DATE
                        THEN (CURRENT_DATE - h."expectedDeliveryDate")
                    ELSE NULL
                END AS "deliveryDelayDays",
                (h."poDate" - a."firstPrDate") AS "daysPrToPo",
                ROUND(EXTRACT(EPOCH FROM (h."poApprovedAt" - h."poSubmittedAt")) / 86400.0, 1) AS "daysPoApproval",
                (ga."firstGrnDate" - h."poDate") AS "daysPoToFirstGrn",
                (ga."lastGrnDate" - h."poDate") AS "daysPoToLastGrn"

            FROM (
                SELECT DISTINCT ON (l."poId")
                    l."poId", l."poNo", l."poDate", l."poStatus", l."purchaseType", l."companyId",
                    l."sectorId", l."sectorName", l."vendorId", l."vendorName",
                    l."expectedDeliveryDate", l."actualDeliveryDate", l."requiresQc",
                    l."poCreatedByName", l."poCreatedAt", l."poSubmittedAt", l."poApprovedByName",
                    l."poApprovedAt", l."poSentAt", l."paymentTerms", l."deliveryTerms",
                    l."poSubtotal", l."poTaxAmount", l."poDiscountAmount", l."poFreightCharges",
                    l."poOtherCharges", l."poGrandTotal", l."receivedPercentage", l."invoicedPercentage",
                    l."paidPercentage", l."cancellationReason", l."quotationNo", l."quotationDate",
                    l."poSelfApproved", l."matchCount", l."invoiceNos", l."matchStatuses"
                FROM public.audit_po_lifecycle_view l
                ORDER BY l."poId", l."poItemId"
            ) h
            JOIN (
                SELECT
                    l."poId",
                    COUNT(*) AS "itemCount",
                    ARRAY_TO_STRING((ARRAY_AGG(l."productName" ORDER BY l."poItemId"))[1:3], '; ') AS "itemsPreview",
                    STRING_AGG(DISTINCT l."prNo", ', ') AS "prNos",
                    STRING_AGG(DISTINCT l."requestNos", ', ') AS "requestNos",
                    STRING_AGG(DISTINCT l."rfqNos", ', ') AS "rfqNos",
                    STRING_AGG(DISTINCT l."requestFromSectors", ', ') AS "requestFromSectors",
                    STRING_AGG(DISTINCT l."requestToSectors", ', ') AS "requestToSectors",
                    STRING_AGG(DISTINCT l."deliverySectors", ', ') AS "deliverySectors",
                    STRING_AGG(DISTINCT l."grnSectors", ', ') AS "grnSectors",
                    SUM(l."poQty") AS "totalQty",
                    SUM(l."grnReceivedQty") AS "receivedQty",
                    SUM(l."grnAcceptedQty") AS "acceptedQty",
                    SUM(l."grnRejectedQty") AS "rejectedQty",
                    SUM(l."poItemInvoicedQty") AS "invoicedQty",
                    SUM(GREATEST(l."poQty" - l."grnReceivedQty", 0)) AS "pendingDeliveryQty",
                    SUM(l."poItemAmount") AS "poItemsAmount",
                    SUM(l."grnAmount") AS "grnAmount",
                    SUM(l."failedValue") AS "failedValue",
                    MIN(l."prDate") AS "firstPrDate",
                    ARRAY_AGG(DISTINCT l."productId"::bigint) FILTER (WHERE l."productId" IS NOT NULL) AS "productIdList",
                    ARRAY_AGG(DISTINCT l."categoryId"::bigint) FILTER (WHERE l."categoryId" IS NOT NULL) AS "categoryIdList",
                    STRING_TO_ARRAY(
                        STRING_AGG(NULLIF(ARRAY_TO_STRING(l."involvedSectorIds", ','), ''), ','),
                        ','
                    )::bigint[] AS "involvedSectorIds"
                FROM public.audit_po_lifecycle_view l
                GROUP BY l."poId"
            ) a ON a."poId" = h."poId"
            LEFT JOIN (
                SELECT
                    g."poId",
                    COUNT(DISTINCT g.id) AS "grnCount",
                    STRING_AGG(DISTINCT g."grnNo", ', ') AS "grnNos",
                    MIN(g."grnDate") AS "firstGrnDate",
                    MAX(g."grnDate") AS "lastGrnDate"
                FROM public.goods_receive_notes g
                WHERE g.deleted_at IS NULL
                GROUP BY g."poId"
            ) ga ON ga."poId" = h."poId"
            LEFT JOIN (
                SELECT
                    qi."poId",
                    COUNT(*) AS "qcCount",
                    STRING_AGG(DISTINCT qi.result, ', ') AS "qcResults",
                    SUM(qi."failedQty") AS "qcFailedQty",
                    SUM(qi."pendingQty") AS "qcPendingQty"
                FROM public.qc_inspections qi
                WHERE qi.deleted_at IS NULL
                GROUP BY qi."poId"
            ) qa ON qa."poId" = h."poId"
            LEFT JOIN (
                SELECT ds."poId", COUNT(*) AS "scheduleCount"
                FROM public.po_delivery_schedules ds
                GROUP BY ds."poId"
            ) da ON da."poId" = h."poId"
        SQL);

        // ---------- 3. DELIVERY: one row per delivery schedule ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_delivery_view AS
            SELECT
                ds.id AS "scheduleId",
                po.id AS "poId",
                po."poNo",
                po."poDate",
                po.status AS "poStatus",
                po."companyId",
                po."sectorId" AS "poSectorId",
                ps.name AS "poSectorName",
                COALESCE(v.display_name, v.legal_name, v.vendor_code) AS "vendorName",
                po."expectedDeliveryDate",
                ds."scheduleNo",
                ds."scheduledDate",
                ds."sectorId",
                dsec.name AS "sectorName",
                poi.id AS "poItemId",
                poi."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                ds."scheduledQty",
                COALESCE(ds."deliveredQty", 0) AS "deliveredQty",
                GREATEST(ds."scheduledQty" - COALESCE(ds."deliveredQty", 0), 0) AS "pendingQty",
                ds.status AS "scheduleStatus",
                ds.remarks AS "scheduleRemarks",
                ds."deliveryNoteNo",
                ds."vehicleNo",
                ds."driverName",
                ds."driverPhone",

                -- What the GRNs actually booked at the scheduled sector for this PO item
                COALESCE(rs."receivedAtSectorQty", 0) AS "receivedAtSectorQty",
                rs."grnNosAtSector",
                rs."firstGrnDateAtSector",
                rs."lastGrnDateAtSector",

                CASE
                    WHEN COALESCE(po.status, '') = 'cancelled' THEN 'Cancelled'
                    WHEN ds."scheduledQty" > 0 AND COALESCE(rs."receivedAtSectorQty", 0) >= ds."scheduledQty" THEN
                        CASE WHEN rs."lastGrnDateAtSector" > ds."scheduledDate"
                             THEN 'Received late' ELSE 'Received on time' END
                    WHEN COALESCE(rs."receivedAtSectorQty", 0) > 0 THEN
                        CASE WHEN ds."scheduledDate" < CURRENT_DATE
                             THEN 'Partial - overdue' ELSE 'Partly received' END
                    WHEN ds."scheduledDate" < CURRENT_DATE THEN 'Overdue'
                    ELSE 'Scheduled'
                END AS "deliveryState",
                CASE
                    WHEN COALESCE(po.status, '') = 'cancelled' THEN NULL
                    WHEN ds."scheduledQty" > 0 AND COALESCE(rs."receivedAtSectorQty", 0) >= ds."scheduledQty"
                        THEN (rs."lastGrnDateAtSector" - ds."scheduledDate")
                    WHEN ds."scheduledDate" < CURRENT_DATE THEN (CURRENT_DATE - ds."scheduledDate")
                    ELSE NULL
                END AS "delayDays"
            FROM public.po_delivery_schedules ds
            JOIN public.purchase_orders po ON po.id = ds."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.purchase_order_items poi ON poi.id = ds."poItemId"
            LEFT JOIN public.sectors ps ON ps.id = po."sectorId"
            LEFT JOIN public.sectors dsec ON dsec.id = ds."sectorId"
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.products_view p ON p.id = poi."productId"
            LEFT JOIN (
                SELECT
                    gi."poItemId",
                    g."sectorId",
                    SUM(gi."receivedQty") AS "receivedAtSectorQty",
                    STRING_AGG(DISTINCT g."grnNo", ', ') AS "grnNosAtSector",
                    MIN(g."grnDate") AS "firstGrnDateAtSector",
                    MAX(g."grnDate") AS "lastGrnDateAtSector"
                FROM public.grn_items gi
                JOIN public.goods_receive_notes g ON g.id = gi."grnId" AND g.deleted_at IS NULL
                GROUP BY gi."poItemId", g."sectorId"
            ) rs ON rs."poItemId" = ds."poItemId" AND rs."sectorId" = ds."sectorId"
        SQL);

        // ---------- 4. INVOICE & 3-WAY MATCH: one row per match ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_invoice_match_view AS
            SELECT
                t.id AS "matchId",
                t."invoiceId",
                si."invoiceNo",
                si."vendorId",
                COALESCE(v.display_name, v.legal_name, v.vendor_code) AS "vendorName",
                COALESCE(si."companyId", po."companyId") AS "companyId",
                t."poId",
                po."poNo",
                po."poDate",
                po.status AS "poStatus",
                po."sectorId",
                ps.name AS "sectorName",
                t."grnId",
                g."grnNo",
                g."grnDate",
                t.status AS "matchStatus",
                t."qtyMatched",
                t."priceMatched",
                t."totalMatched",
                t."qtyVariance",
                t."priceVariance",
                t."totalVariance",
                t."exceptionApproved",
                t."matchedBy",
                t."matchedAt",
                po."grandTotal" AS "poGrandTotal",
                po."receivedPercentage",
                po."invoicedPercentage",
                po."paidPercentage"
            FROM public.three_way_matches t
            LEFT JOIN public.supplier_invoices si ON si.id = t."invoiceId"
            LEFT JOIN public.purchase_orders po ON po.id = t."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.goods_receive_notes g ON g.id = t."grnId"
            LEFT JOIN public.vendors v ON v.id = COALESCE(si."vendorId", po."vendorId")
            LEFT JOIN public.sectors ps ON ps.id = po."sectorId"
        SQL);

        // ---------- 5. PO EXCEPTIONS: one row per triggered rule ----------
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_po_exception_view AS
            SELECT
                l."poItemId",
                l."poId",
                l."poNo",
                l."poDate",
                l."poStatus",
                l."companyId",
                l."sectorId",
                l."sectorName",
                l."vendorName",
                l."prNo",
                l."productId",
                l."productName",
                l."categoryId",
                l."requestNos",
                l."grnNos",
                l."involvedSectorIds",
                e.code AS "exceptionCode",
                e.severity,
                e.description AS "exceptionDescription",
                e.detail AS "exceptionDetail"
            FROM public.audit_po_lifecycle_view l
            CROSS JOIN LATERAL (VALUES
                ('PO_WITHOUT_REQUISITION', 'medium',
                 'PO item has no purchase requisition (direct purchase)',
                 'No PR item linked to this PO item',
                 (l."prItemId" IS NULL AND COALESCE(l."poStatus", '') <> 'cancelled')),
                ('PO_WITHOUT_QUOTATION', 'high',
                 'PO placed with no quotation on record',
                 'No quotation linked to the PO or its PR item',
                 (l."quotationNo" IS NULL AND l."quotationCount" = 0 AND COALESCE(l."poStatus", '') <> 'cancelled')),
                ('PO_PRICE_ABOVE_QUOTE', 'high',
                 'PO unit price is higher than the quoted unit price',
                 CONCAT('Quote ', ROUND(l."quotedUnitPrice", 2), ' / PO ', ROUND(l."poUnitPrice", 2)),
                 (l."quotedUnitPrice" IS NOT NULL AND l."poUnitPrice" > l."quotedUnitPrice" + 0.005)),
                ('PO_PRICE_ABOVE_PR_ESTIMATE', 'medium',
                 'PO price is more than 10% above the PR estimate',
                 CONCAT('PR est ', ROUND(l."prEstPrice", 2), ' / PO ', ROUND(l."poUnitPrice", 2)),
                 (COALESCE(l."prEstPrice", 0) > 0 AND l."poUnitPrice" > l."prEstPrice" * 1.10)),
                ('PO_BEFORE_PR_APPROVAL', 'high',
                 'PO dated before the PR was approved',
                 CONCAT('PO date ', l."poDate", ' / PR approved ', l."prApprovedAt"::date),
                 (l."prApprovedAt" IS NOT NULL AND l."poDate" < l."prApprovedAt"::date)),
                ('GRN_BEFORE_PO_APPROVAL', 'high',
                 'Goods received before the PO was approved',
                 CONCAT('GRN date ', l."firstGrnDate", ' / PO approved ', l."poApprovedAt"::date),
                 (l."firstGrnDate" IS NOT NULL AND l."poApprovedAt" IS NOT NULL
                  AND l."firstGrnDate" < l."poApprovedAt"::date)),
                ('GRN_WITHOUT_PO_APPROVAL', 'high',
                 'Goods received but the PO has no approval date',
                 CONCAT('GRN ', l."grnNos"),
                 (l."poApprovedAt" IS NULL AND l."grnCount" > 0)),
                ('SELF_APPROVED_PO', 'medium',
                 'PO created and approved by the same user',
                 CONCAT('User: ', l."poCreatedByName"),
                 COALESCE(l."poSelfApproved", false)),
                ('OVER_RECEIPT', 'high',
                 'Received quantity exceeds ordered quantity',
                 CONCAT('PO ', l."poQty", ' / GRN ', l."grnReceivedQty"),
                 (l."overReceiptQty" > 0)),
                ('OVERDUE_DELIVERY', 'medium',
                 'Delivery is past the expected date and not complete',
                 CONCAT('Expected ', l."expectedDeliveryDate", ' / ', l."deliveryDelayDays", ' days late / pending ', l."pendingDeliveryQty"),
                 (l."deliveryState" IN ('Overdue', 'Partial - overdue'))),
                ('LATE_DELIVERY', 'low',
                 'Delivery completed after the expected date',
                 CONCAT('Expected ', l."expectedDeliveryDate", ' / last GRN ', l."lastGrnDate"),
                 (l."deliveryState" = 'Delivered late')),
                ('REJECTED_GOODS', 'medium',
                 'Goods were rejected or failed QC',
                 CONCAT('GRN rejected ', l."grnRejectedQty", ' / QC failed ', l."failedItemQty"),
                 (l."grnRejectedQty" > 0 OR l."failedItemQty" > 0)),
                ('QC_PENDING', 'medium',
                 'Received goods still pending QC decision',
                 CONCAT('GRN pending ', l."grnPendingQcQty", ' / QC pending ', l."qcPendingQty"),
                 (l."grnPendingQcQty" > 0 OR l."qcPendingQty" > 0)),
                ('INVOICED_MORE_THAN_RECEIVED', 'high',
                 'Invoiced quantity exceeds received quantity',
                 CONCAT('Invoiced ', l."poItemInvoicedQty", ' / received ', l."grnReceivedQty"),
                 (l."poItemInvoicedQty" > l."grnReceivedQty" + 0.0001)),
                ('CANCELLED_PO_RECEIPT', 'high',
                 'Goods received or accepted against a cancelled PO',
                 CONCAT('Received ', l."grnReceivedQty", ' / PO item received ', l."poItemReceivedQty"),
                 (COALESCE(l."poStatus", '') = 'cancelled' AND (l."grnReceivedQty" > 0 OR l."poItemReceivedQty" > 0))),
                ('GRN_PRICE_MISMATCH', 'medium',
                 'GRN unit price differs from PO unit price',
                 CONCAT('PO ', ROUND(l."poUnitPrice", 2), ' / GRN ', ROUND(l."grnAvgPrice", 2)),
                 (l."grnAvgPrice" IS NOT NULL AND ABS(l."grnAvgPrice" - l."poUnitPrice") > 0.005))
            ) AS e(code, severity, description, detail, triggered)
            WHERE e.triggered
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.audit_po_exception_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_po_invoice_match_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_po_delivery_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_po_summary_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_po_lifecycle_view');
    }
};
