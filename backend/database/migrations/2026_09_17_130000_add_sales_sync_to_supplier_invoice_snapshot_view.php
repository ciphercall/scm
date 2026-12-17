<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_supplier_invoice_match_snapshot');
        DB::statement('DROP VIEW IF EXISTS view_scm_supplier_invoice_snapshot');

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_supplier_invoice_snapshot AS
SELECT
    si.id AS "invoiceId",
    si."companyId",
    si."vendorId",
    si."poId",
    si."grnId",
    si."invoiceNo",
    si."vendorInvoiceNo",
    si.status,
    si."paymentType",
    si."paymentStatus",
    si."accountHead",
    si."paymentHead",
    si."invoiceDate",
    si."dueDate",
    si."receivedDate",
    si.subtotal,
    si."taxRate",
    si."taxAmount",
    si."vatAmount",
    si."aitAmount",
    si."discountAmount",
    si."roundAmount",
    si."freightCharges",
    si."otherCharges",
    si."grandTotal",
    si."paidAmount",
    si."balanceAmount",
    si."sales_transaction_id",
    si."sales_synced_at",
    si.currency,
    si."exchangeRate",
    COALESCE(si."isPoMatched", false) AS "isPoMatched",
    COALESCE(si."isGrnMatched", false) AS "isGrnMatched",
    COALESCE(si."isQtyMatched", false) AS "isQtyMatched",
    COALESCE(si."isPriceMatched", false) AS "isPriceMatched",
    si."matchDiscrepancies",
    si."verifiedAt",
    si."approvedAt",
    si."postedAt",
    COALESCE(v.display_name, v.legal_name, v.vendor_code, 'Vendor ' || si."vendorId"::text) AS "vendorName",
    po."poNo",
    grn."grnNo",
    grn_sector.name AS "grnSectorName",
    (
        SELECT qi."inspectionNo"
        FROM qc_inspections qi
        WHERE qi."grnId" = grn.id OR qi."poId" = grn."poId"
        ORDER BY CASE WHEN qi."grnId" = grn.id THEN 0 ELSE 1 END, qi."id" DESC
        LIMIT 1
    ) AS "grnQcReference",
    ps.id AS "scheduleId",
    ps."baseDate",
    ps."calculatedDueDate",
    ps."plannedPaymentDate",
    COALESCE(ps."termDays", 0) AS "termDays",
    COALESCE(ps."extraDays", 0) AS "extraDays",
    ps.status AS "scheduleStatus",
    ps."calculatedAt" AS "scheduleCalculatedAt",
    ps.remarks AS "scheduleRemarks",
    COALESCE(NULLIF(ps."calculationMeta"->>'ruleCode', ''), pdr."ruleCode", '') AS "scheduleRuleCode",
    COALESCE(NULLIF(ps."calculationMeta"->>'baseType', ''), 'invoice_date') AS "scheduleBaseType"
FROM supplier_invoices si
LEFT JOIN vendors v ON v.id = si."vendorId"
LEFT JOIN purchase_orders po ON po.id = si."poId"
LEFT JOIN goods_receive_notes grn ON grn.id = si."grnId"
LEFT JOIN sectors grn_sector ON grn_sector.id = grn."sectorId"
LEFT JOIN payable_schedules ps ON ps."invoiceId" = si.id
LEFT JOIN payment_date_rules pdr ON pdr.id = ps."ruleId"
WHERE si.deleted_at IS NULL
SQL);

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_supplier_invoice_match_snapshot AS
SELECT
    sii.id AS "itemId",
    sii."invoiceId",
    sii."productId",
    sii."poItemId",
    sii."grnItemId",
    COALESCE(p."productName", p."productId", 'Product ' || sii."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || sii."productId"::text) AS sku,
    sii.quantity,
    sii."uomId",
    COALESCE(u.name, '') AS uom,
    sii."unitPrice",
    sii.discount,
    sii."discountPercent",
    sii."roundAmount",
    sii."taxRate",
    sii."taxAmount",
    sii.amount,
    sii."poQty",
    sii."poPrice",
    sii."grnQty",
    sii."qtyVariance",
    sii."priceVariance",
    sii.remarks
FROM supplier_invoice_items sii
LEFT JOIN products p ON p.id = sii."productId"
LEFT JOIN units u ON u.id = sii."uomId"
SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_supplier_invoice_match_snapshot');
        DB::statement('DROP VIEW IF EXISTS view_scm_supplier_invoice_snapshot');

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_supplier_invoice_snapshot AS
SELECT
    si.id AS "invoiceId",
    si."companyId",
    si."vendorId",
    si."poId",
    si."grnId",
    si."invoiceNo",
    si."vendorInvoiceNo",
    si.status,
    si."paymentType",
    si."paymentStatus",
    si."accountHead",
    si."paymentHead",
    si."invoiceDate",
    si."dueDate",
    si."receivedDate",
    si.subtotal,
    si."taxRate",
    si."taxAmount",
    si."vatAmount",
    si."aitAmount",
    si."discountAmount",
    si."roundAmount",
    si."freightCharges",
    si."otherCharges",
    si."grandTotal",
    si."paidAmount",
    si."balanceAmount",
    si.currency,
    si."exchangeRate",
    COALESCE(si."isPoMatched", false) AS "isPoMatched",
    COALESCE(si."isGrnMatched", false) AS "isGrnMatched",
    COALESCE(si."isQtyMatched", false) AS "isQtyMatched",
    COALESCE(si."isPriceMatched", false) AS "isPriceMatched",
    si."matchDiscrepancies",
    si."verifiedAt",
    si."approvedAt",
    si."postedAt",
    COALESCE(v.display_name, v.legal_name, v.vendor_code, 'Vendor ' || si."vendorId"::text) AS "vendorName",
    po."poNo",
    grn."grnNo",
    grn_sector.name AS "grnSectorName",
    (
        SELECT qi."inspectionNo"
        FROM qc_inspections qi
        WHERE qi."grnId" = grn.id OR qi."poId" = grn."poId"
        ORDER BY CASE WHEN qi."grnId" = grn.id THEN 0 ELSE 1 END, qi."id" DESC
        LIMIT 1
    ) AS "grnQcReference",
    ps.id AS "scheduleId",
    ps."baseDate",
    ps."calculatedDueDate",
    ps."plannedPaymentDate",
    COALESCE(ps."termDays", 0) AS "termDays",
    COALESCE(ps."extraDays", 0) AS "extraDays",
    ps.status AS "scheduleStatus",
    ps."calculatedAt" AS "scheduleCalculatedAt",
    ps.remarks AS "scheduleRemarks",
    COALESCE(NULLIF(ps."calculationMeta"->>'ruleCode', ''), pdr."ruleCode", '') AS "scheduleRuleCode",
    COALESCE(NULLIF(ps."calculationMeta"->>'baseType', ''), 'invoice_date') AS "scheduleBaseType"
FROM supplier_invoices si
LEFT JOIN vendors v ON v.id = si."vendorId"
LEFT JOIN purchase_orders po ON po.id = si."poId"
LEFT JOIN goods_receive_notes grn ON grn.id = si."grnId"
LEFT JOIN sectors grn_sector ON grn_sector.id = grn."sectorId"
LEFT JOIN payable_schedules ps ON ps."invoiceId" = si.id
LEFT JOIN payment_date_rules pdr ON pdr.id = ps."ruleId"
WHERE si.deleted_at IS NULL
SQL);

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_supplier_invoice_match_snapshot AS
SELECT
    sii.id AS "itemId",
    sii."invoiceId",
    sii."productId",
    sii."poItemId",
    sii."grnItemId",
    COALESCE(p."productName", p."productId", 'Product ' || sii."productId"::text) AS "productName",
    COALESCE(p."productId", 'SKU-' || sii."productId"::text) AS sku,
    sii.quantity,
    sii."uomId",
    COALESCE(u.name, '') AS uom,
    sii."unitPrice",
    sii.discount,
    sii."discountPercent",
    sii."roundAmount",
    sii."taxRate",
    sii."taxAmount",
    sii.amount,
    sii."poQty",
    sii."poPrice",
    sii."grnQty",
    sii."qtyVariance",
    sii."priceVariance",
    sii.remarks
FROM supplier_invoice_items sii
LEFT JOIN products p ON p.id = sii."productId"
LEFT JOIN units u ON u.id = sii."uomId"
SQL);
    }
};
