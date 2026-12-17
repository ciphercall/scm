<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
               // PROCUREMENT DASHBOARD VIEWS
       
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.procurement_product_request_view AS
            SELECT
                pr.id AS "requestId",
                pr."requestNo",
                pr."requestType",
                pr."companyId",
                pr."sectorId",
                s.name AS "sectorName",
                pr."departmentId",
                d.name AS "departmentName",
                pr.priority,
                pr."requiredDate",
                pr."totalAmount",
                pr.status,
                pr."submittedBy",
                su.name AS "submittedByName",
                pr."approvedBy",
                au.name AS "approvedByName",
                pr.created_at,
                pr.deleted_at
            FROM public.product_requests pr
            LEFT JOIN public.sectors s ON s.id = pr."sectorId"
            LEFT JOIN public.departments d ON d.id = pr."departmentId"
            LEFT JOIN public.users su ON su.id = pr."submittedBy"
            LEFT JOIN public.users au ON au.id = pr."approvedBy"
            WHERE pr.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.procurement_requisition_view AS
            SELECT
                req.id AS "prId",
                req."prNo",
                req.title,
                req."companyId",
                req."sectorId",
                s.name AS "sectorName",
                req."departmentId",
                d.name AS "departmentName",
                req."prType",
                req.priority,
                req."prDate",
                req."requiredDate",
                req."grandTotal",
                req.status,
                req."isFromRequests",
                req."linkedRequestsCount",
                req."orderedPercentage",
                req."submittedBy",
                su.name AS "submittedByName",
                req.created_at,
                req.deleted_at
            FROM public.purchase_requisitions req
            LEFT JOIN public.sectors s ON s.id = req."sectorId"
            LEFT JOIN public.departments d ON d.id = req."departmentId"
            LEFT JOIN public.users su ON su.id = req."submittedBy"
            WHERE req.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.procurement_rfq_view AS
            SELECT
                rfq.id AS "rfqId",
                rfq."rfqNo",
                rfq.title,
                rfq."prId",
                pr."prNo",
                rfq."companyId",
                rfq."sectorId",
                s.name AS "sectorName",
                rfq."issueDate",
                rfq."dueDate",
                rfq."estimatedTotal",
                rfq.status,
                rfq."vendorsInvited",
                rfq."quotationsReceived",
                rfq.created_at,
                rfq.deleted_at
            FROM public.rfqs rfq
            LEFT JOIN public.purchase_requisitions pr ON pr.id = rfq."prId"
            LEFT JOIN public.sectors s ON s.id = rfq."sectorId"
            WHERE rfq.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.procurement_quotation_view AS
            SELECT
                vq.id AS "quotationId",
                vq."quotationNo",
                vq."rfqId",
                vq."prId",
                vq."vendorId",
                COALESCE(
                    v.display_name,
                    v.legal_name,
                    v.vendor_code
                ) AS "vendorName",
                vq."companyId",
                vq."sectorId",
                vq."quotationDate",
                vq."validUntil",
                vq."grandTotal",
                vq.status,
                vq."isRecommended",
                vq.rank,
                vq.created_at,
                vq.deleted_at
            FROM public.vendor_quotations vq
            LEFT JOIN public.vendors v ON v.id = vq."vendorId"
            WHERE vq.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.procurement_purchase_order_view AS
            SELECT
                po.id AS "poId",
                po."poNo",
                po."prId",
                po."rfqId",
                po."quotationId",
                po."vendorId",
                COALESCE(
                    v.display_name,
                    v.legal_name,
                    v.vendor_code
                ) AS "vendorName",
                po."companyId",
                po."sectorId",
                s.name AS "sectorName",
                po."poDate",
                po."expectedDeliveryDate",
                po."actualDeliveryDate",
                po."grandTotal",
                po.status,
                po."receivedPercentage",
                po."invoicedPercentage",
                po."paidPercentage",
                po.created_at,
                po.deleted_at
            FROM public.purchase_orders po
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.sectors s ON s.id = po."sectorId"
            WHERE po.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.procurement_po_item_view AS
            SELECT
                poi.id AS "poItemId",
                poi."poId",
                po."poNo",
                po."poDate",
                po."vendorId",
                po."companyId",
                po."sectorId",
                po.status AS "poStatus",
                poi."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                poi.quantity,
                poi."receivedQty",
                poi."acceptedQty",
                poi."rejectedQty",
                poi."pendingQty",
                poi."unitPrice",
                poi."totalAmount"
            FROM public.purchase_order_items poi
            JOIN public.purchase_orders po
                ON po.id = poi."poId"
            LEFT JOIN public.products_view p
                ON p.id = poi."productId"
            WHERE po.deleted_at IS NULL
        SQL);


               // QC & RECEIVING DASHBOARD VIEWS
       
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.view_scm_grn_summary AS
            SELECT
                grn.id AS "grnId",
                grn."grnNo",
                grn."poId",
                po."poNo",
                grn."vendorId",
                COALESCE(
                    v.display_name,
                    v.legal_name,
                    v.vendor_code
                ) AS "vendorName",
                grn."companyId",
                grn."sectorId",
                s.name AS "sectorName",
                grn."grnDate",
                grn."totalItems",
                grn."totalReceivedQty",
                grn."totalAcceptedQty",
                grn."totalRejectedQty",
                grn."totalPendingQcQty",
                grn.status,
                grn."requiresQc",
                COALESCE(gv."grnValue", 0) AS "grnValue",
                grn.created_at,
                grn.deleted_at
            FROM public.goods_receive_notes grn
            LEFT JOIN public.purchase_orders po
                ON po.id = grn."poId"
            LEFT JOIN public.vendors v
                ON v.id = grn."vendorId"
            LEFT JOIN public.sectors s
                ON s.id = grn."sectorId"
            LEFT JOIN (
                SELECT
                    "grnId",
                    SUM("totalAmount") AS "grnValue"
                FROM public.grn_items
                GROUP BY "grnId"
            ) gv ON gv."grnId" = grn.id
            WHERE grn.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.view_scm_qc_inspection_summary AS
            SELECT
                qi.id AS "inspectionId",
                qi."inspectionNo",
                qi."grnId",
                grn."grnNo",
                qi."poId",
                po."poNo",
                qi."productId",
                p."productName",
                qi."companyId",
                qi."sectorId",
                s.name AS "sectorName",
                qi."qcDepartmentId",
                d.name AS "qcDepartmentName",
                qi."receivedQty",
                qi."sampleQty",
                qi."passedQty",
                qi."failedQty",
                qi."pendingQty",
                qi.result,
                qi.status,
                qi."inspectedBy",
                u.name AS "inspectedByName",
                COALESCE(
                    qi."inspectedAt",
                    qi.created_at
                ) AS "inspectedAt",
                qi.created_at,
                qi.deleted_at
            FROM public.qc_inspections qi
            LEFT JOIN public.goods_receive_notes grn
                ON grn.id = qi."grnId"
            LEFT JOIN public.purchase_orders po
                ON po.id = qi."poId"
            LEFT JOIN public.products_view p
                ON p.id = qi."productId"
            LEFT JOIN public.sectors s
                ON s.id = qi."sectorId"
            LEFT JOIN public.qc_departments d
                ON d.id = qi."qcDepartmentId"
            LEFT JOIN public.users u
                ON u.id = qi."inspectedBy"
            WHERE qi.deleted_at IS NULL
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.view_scm_qc_failed_item_summary AS
            SELECT
                qf.id AS "failedItemId",
                qf."qcInspectionId",
                qf."grnItemId",
                qf."poId",
                po."poNo",
                qf."productId",
                p."productName",
                qf."vendorId",
                COALESCE(
                    v.display_name,
                    v.legal_name,
                    v.vendor_code
                ) AS "vendorName",
                qf."companyId",
                qf."sectorId",
                s.name AS "sectorName",
                qf."failedQty",
                qf."returnedQty",
                qf."unitCost",
                (
                    qf."failedQty" * qf."unitCost"
                ) AS "failedValue",
                qf.status,
                COALESCE(
                    qf."recordedAt",
                    qf.created_at
                ) AS "recordedAt",
                qf.created_at
            FROM public.qc_failed_items qf
            LEFT JOIN public.purchase_orders po
                ON po.id = qf."poId"
            LEFT JOIN public.products_view p
                ON p.id = qf."productId"
            LEFT JOIN public.vendors v
                ON v.id = qf."vendorId"
            LEFT JOIN public.sectors s
                ON s.id = qf."sectorId"
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.view_scm_three_way_match_summary AS
            SELECT
                t.id AS "matchId",
                t."invoiceId",
                si."invoiceNo",
                si."vendorId",
                COALESCE(
                    v.display_name,
                    v.legal_name,
                    v.vendor_code
                ) AS "vendorName",
                si."companyId",
                t."poId",
                po."poNo",
                t."grnId",
                grn."grnNo",
                t.status,
                t."qtyMatched",
                t."priceMatched",
                t."totalMatched",
                t."qtyVariance",
                t."priceVariance",
                t."totalVariance",
                t."exceptionApproved",
                t."matchedBy",
                t."matchedAt"
            FROM public.three_way_matches t
            LEFT JOIN public.supplier_invoices si
                ON si.id = t."invoiceId"
            LEFT JOIN public.vendors v
                ON v.id = si."vendorId"
            LEFT JOIN public.purchase_orders po
                ON po.id = t."poId"
            LEFT JOIN public.goods_receive_notes grn
                ON grn.id = t."grnId"
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.view_scm_three_way_match_summary');
        DB::statement('DROP VIEW IF EXISTS public.view_scm_qc_failed_item_summary');
        DB::statement('DROP VIEW IF EXISTS public.view_scm_qc_inspection_summary');
        DB::statement('DROP VIEW IF EXISTS public.view_scm_grn_summary');

        DB::statement('DROP VIEW IF EXISTS public.procurement_po_item_view');
        DB::statement('DROP VIEW IF EXISTS public.procurement_purchase_order_view');
        DB::statement('DROP VIEW IF EXISTS public.procurement_quotation_view');
        DB::statement('DROP VIEW IF EXISTS public.procurement_rfq_view');
        DB::statement('DROP VIEW IF EXISTS public.procurement_requisition_view');
        DB::statement('DROP VIEW IF EXISTS public.procurement_product_request_view');
    }
};