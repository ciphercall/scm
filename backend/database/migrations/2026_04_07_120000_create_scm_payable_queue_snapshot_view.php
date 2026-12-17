<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_payable_queue_snapshot');

        DB::statement(<<<'SQL'
CREATE VIEW view_scm_payable_queue_snapshot AS
SELECT
    si.id AS "invoiceId",
    si."companyId",
    si."vendorId",
    si."invoiceNo",
    si.status,
    si."grandTotal",
    si."paidAmount",
    si."balanceAmount",
    si."invoiceDate",
    si."dueDate" AS "invoiceDueDate",
    si."approvedAt",
    si.created_at AS "invoiceCreatedAt",
    COALESCE(v.display_name, v.legal_name, v.vendor_code, 'Vendor ' || si."vendorId"::text) AS "vendorName",
    ps.id AS "scheduleId",
    ps."baseDate",
    ps."calculatedDueDate",
    ps."plannedPaymentDate",
    COALESCE(ps."plannedPaymentDate", ps."calculatedDueDate", si."dueDate") AS "queueDueDate",
    COALESCE(ps."termDays", 0) AS "termDays",
    COALESCE(ps."extraDays", 0) AS "extraDays",
    ps.status AS "scheduleStatus",
    COALESCE(NULLIF(ps."calculationMeta"->>'baseType', ''), 'invoice_date') AS "baseType",
    COALESCE(NULLIF(ps."calculationMeta"->>'ruleCode', ''), pdr."ruleCode", '') AS "ruleCode",
    ipp.id AS "priorityId",
    ipp."manualPriority",
    COALESCE(ipp."isPinned", false) AS "isPinned",
    COALESCE(ipp."prioritySource", 'auto') AS "prioritySource",
    ipp.reason AS "priorityReason",
    ipp."effectiveFrom",
    ipp."effectiveTo",
    COALESCE(ipp."isActive", false) AS "priorityConfiguredActive",
    CASE
        WHEN ipp.id IS NOT NULL
            AND COALESCE(ipp."isActive", false) = true
            AND (ipp."effectiveFrom" IS NULL OR ipp."effectiveFrom" <= CURRENT_DATE)
            AND (ipp."effectiveTo" IS NULL OR ipp."effectiveTo" >= CURRENT_DATE)
        THEN true
        ELSE false
    END AS "priorityApplies",
    CASE
        WHEN ipp.id IS NOT NULL
            AND COALESCE(ipp."isActive", false) = true
            AND ipp."manualPriority" IS NOT NULL
            AND (ipp."effectiveFrom" IS NULL OR ipp."effectiveFrom" <= CURRENT_DATE)
            AND (ipp."effectiveTo" IS NULL OR ipp."effectiveTo" >= CURRENT_DATE)
        THEN true
        ELSE false
    END AS "manualPriorityApplies",
    CASE
        WHEN COALESCE(ps."plannedPaymentDate", ps."calculatedDueDate", si."dueDate") < CURRENT_DATE
        THEN true
        ELSE false
    END AS "isOverdue"
FROM supplier_invoices si
INNER JOIN payable_schedules ps ON ps."invoiceId" = si.id
LEFT JOIN vendors v ON v.id = si."vendorId"
LEFT JOIN payment_date_rules pdr ON pdr.id = ps."ruleId"
LEFT JOIN (
    SELECT DISTINCT ON ("invoiceId")
        id,
        "invoiceId",
        "manualPriority",
        "isPinned",
        "prioritySource",
        reason,
        "effectiveFrom",
        "effectiveTo",
        "isActive",
        "setAt",
        updated_at
    FROM invoice_payment_priorities
    ORDER BY "invoiceId", "setAt" DESC NULLS LAST, updated_at DESC NULLS LAST, id DESC
) ipp ON ipp."invoiceId" = si.id
WHERE si.deleted_at IS NULL
    AND si.status IN ('approved', 'scheduled_for_payment', 'partially_paid')
    AND si."balanceAmount" > 0
SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS view_scm_payable_queue_snapshot');
    }
};