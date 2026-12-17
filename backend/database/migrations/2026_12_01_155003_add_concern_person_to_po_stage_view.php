<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * purchase_orders."poConcernPerson" stores an employee id (the API resolves it to name + empId).
 * Redefines the "concernPerson" column of audit_po_purchase_view and audit_po_stage_view to show
 * that employee's name, e.g. "ABDUS SALAM (emp-135)". Same columns as before, so dependants are untouched.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Employee table: first_name + last_name (+ emp_id), or a single name column.
        $table = null;
        $nameExpr = null;
        $idExpr = null;
        foreach (['employees', 'employee', 'hr_employees'] as $t) {
            if (!Schema::hasTable($t)) {
                continue;
            }
            if (Schema::hasColumn($t, 'first_name')) {
                $nameExpr = Schema::hasColumn($t, 'last_name')
                    ? "NULLIF(TRIM(CONCAT_WS(' ', e.first_name, e.last_name)), '')"
                    : "NULLIF(TRIM(e.first_name::text), '')";
            } elseif (Schema::hasColumn($t, 'name')) {
                $nameExpr = "NULLIF(TRIM(e.\"name\"::text), '')";
            } else {
                continue;
            }
            foreach (['emp_id', 'empId'] as $c) {
                if (Schema::hasColumn($t, $c)) {
                    $idExpr = "NULLIF(TRIM(e.\"{$c}\"::text), '')";
                    break;
                }
            }
            $table = $t;
            break;
        }

        $label = "'Employee #' || po.\"poConcernPerson\"::text";
        $join = '';
        if ($table) {
            $withId = $idExpr
                ? "CASE WHEN {$idExpr} IS NOT NULL THEN {$nameExpr} || ' (' || {$idExpr} || ')' ELSE {$nameExpr} END"
                : $nameExpr;
            $label = "COALESCE({$withId}, 'Employee #' || po.\"poConcernPerson\"::text)";
            $join = "LEFT JOIN public.{$table} e ON e.id::text = po.\"poConcernPerson\"::text";
        }
        $concern = "COALESCE({$label}, 'Not assigned')";

        // company name, same lookup as the earlier migration
        $companyName = 'NULL::text';
        $companyJoin = '';
        if (Schema::hasTable('companies')) {
            foreach (['name', 'nameEn', 'companyName', 'company_name', 'title'] as $c) {
                if (Schema::hasColumn('companies', $c)) {
                    $companyName = 'c."' . $c . '"::text';
                    $companyJoin = 'LEFT JOIN public.companies c ON c.id = po."companyId"';
                    break;
                }
            }
        }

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
                {$concern} AS "concernPerson"
            FROM public.purchase_order_items poi
            JOIN public.purchase_orders po ON po.id = poi."poId" AND po.deleted_at IS NULL
            LEFT JOIN public.sectors s ON s.id = po."sectorId"
            LEFT JOIN public.vendors v ON v.id = po."vendorId"
            LEFT JOIN public.products_view p ON p.id = poi."productId"
            {$companyJoin}
            {$join}
            WHERE COALESCE(po.status, '') NOT IN ('draft', 'cancelled', 'rejected')
        SQL);

        DB::statement(<<<SQL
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
                END AS "poStage",
                {$concern} AS "concernPerson"
            FROM public.audit_po_summary_view s
            LEFT JOIN public.purchase_orders po ON po.id = s."poId"
            {$join}
        SQL);
    }

    public function down(): void
    {
        // Previous definitions: 2026_11_30_120000 and 2026_12_01_100000.
    }
};