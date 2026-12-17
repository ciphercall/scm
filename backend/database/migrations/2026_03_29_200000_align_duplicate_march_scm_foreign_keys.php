<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $this->alignInvoicePaymentPriorities();
        $this->alignQcStandardsFamily();
        $this->alignStockAlertSnoozes();
        $this->alignReplenishmentTables();
        $this->alignVendorScoringTables();
    }

    public function down(): void
    {
        // This migration normalizes legacy and consolidated March schemas into one runtime shape.
        // Reversing those parity changes would reintroduce the drift it was created to remove.
    }

    private function alignInvoicePaymentPriorities(): void
    {
        if (!Schema::hasTable('invoice_payment_priorities')) {
            return;
        }

        $this->replaceForeign('invoice_payment_priorities', 'invoice_payment_priorities_invoiceid_foreign', 'invoiceId', 'supplier_invoices', 'CASCADE');
        $this->replaceForeign('invoice_payment_priorities', 'invoice_payment_priorities_scheduleid_foreign', 'scheduleId', 'payable_schedules', 'SET NULL');
        $this->replaceForeign('invoice_payment_priorities', 'invoice_payment_priorities_setby_foreign', 'setBy', 'users', 'SET NULL');
    }

    private function alignQcStandardsFamily(): void
    {
        if (Schema::hasTable('qc_standard_details')) {
            DB::statement('ALTER TABLE "qc_standard_details" ALTER COLUMN "parameterId" DROP NOT NULL');
            $this->replaceForeign('qc_standard_details', 'qc_standard_details_parameterid_foreign', 'parameterId', 'qc_parameters', 'SET NULL');
        }

        if (Schema::hasTable('qc_warning_logs')) {
            $this->replaceForeign('qc_warning_logs', 'qc_warning_logs_inspectionid_foreign', 'inspectionId', 'qc_inspections', 'CASCADE');
            $this->replaceForeign('qc_warning_logs', 'qc_warning_logs_inspectiondetailid_foreign', 'inspectionDetailId', 'qc_inspection_details', 'SET NULL');
            $this->replaceForeign('qc_warning_logs', 'qc_warning_logs_standardid_foreign', 'standardId', 'qc_standards', 'SET NULL');
            $this->replaceForeign('qc_warning_logs', 'qc_warning_logs_standarddetailid_foreign', 'standardDetailId', 'qc_standard_details', 'SET NULL');
            $this->replaceForeign('qc_warning_logs', 'qc_warning_logs_parameterid_foreign', 'parameterId', 'qc_parameters', 'SET NULL');
            $this->replaceForeign('qc_warning_logs', 'qc_warning_logs_resolvedby_foreign', 'resolvedBy', 'users', 'SET NULL');

            DB::statement('ALTER TABLE "qc_warning_logs" DROP CONSTRAINT IF EXISTS "qc_warning_logs_resolutionStatus_check"');
            DB::statement('ALTER TABLE "qc_warning_logs" DROP CONSTRAINT IF EXISTS "qc_warning_logs_resolutionstatus_check"');
            DB::statement("ALTER TABLE \"qc_warning_logs\" ADD CONSTRAINT \"qc_warning_logs_resolutionstatus_check\" CHECK (\"resolutionStatus\" IN ('open', 'accepted_with_note', 'overridden', 'rejected', 'escalated', 'auto_cleared'))");
        }
    }

    private function alignStockAlertSnoozes(): void
    {
        if (Schema::hasTable('stock_alerts') && Schema::hasColumn('stock_alerts', 'lastSnoozedBy')) {
            $this->replaceForeign('stock_alerts', 'stock_alerts_lastsnoozedby_foreign', 'lastSnoozedBy', 'users', 'SET NULL');
        }

        if (!Schema::hasTable('stock_alert_snoozes')) {
            return;
        }

        $this->replaceForeign('stock_alert_snoozes', 'stock_alert_snoozes_alertid_foreign', 'alertId', 'stock_alerts', 'CASCADE');
        $this->replaceForeign('stock_alert_snoozes', 'stock_alert_snoozes_sectorid_foreign', 'sectorId', 'sectors', 'SET NULL');
        $this->replaceForeign('stock_alert_snoozes', 'stock_alert_snoozes_endedby_foreign', 'endedBy', 'users', 'SET NULL');
    }

    private function alignReplenishmentTables(): void
    {
        if (Schema::hasTable('reorder_policies')) {
            $this->replaceForeign('reorder_policies', 'reorder_policies_sectorid_foreign', 'sectorId', 'sectors', 'SET NULL');
            $this->replaceForeign('reorder_policies', 'reorder_policies_vendorid_foreign', 'vendorId', 'vendors', 'SET NULL');
        }

        if (!Schema::hasTable('replenishment_recommendations')) {
            return;
        }

        $this->replaceForeign('replenishment_recommendations', 'replenishment_recommendations_sectorid_foreign', 'sectorId', 'sectors', 'SET NULL');
        $this->replaceForeign('replenishment_recommendations', 'replenishment_recommendations_vendorid_foreign', 'vendorId', 'vendors', 'SET NULL');
        $this->replaceForeign('replenishment_recommendations', 'replenishment_recommendations_policyid_foreign', 'policyId', 'reorder_policies', 'SET NULL');
        $this->replaceForeign('replenishment_recommendations', 'replenishment_recommendations_convertedrequestid_foreign', 'convertedRequestId', 'product_requests', 'SET NULL');
    }

    private function alignVendorScoringTables(): void
    {
        if (Schema::hasTable('vendor_review_cycles')) {
            $this->assertNoDuplicateCompositeRows('vendor_review_cycles', ['companyId', 'vendorId', 'periodStart', 'periodEnd'], 'Cannot add the vendor review cycle unique constraint because duplicate cycles already exist.');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS "uq_vendor_review_cycle_period" ON "vendor_review_cycles" ("companyId", "vendorId", "periodStart", "periodEnd")');
        }

        if (Schema::hasTable('vendor_scorecards')) {
            DB::statement('ALTER TABLE "vendor_scorecards" ALTER COLUMN "createdBy" DROP NOT NULL');
            $this->replaceForeign('vendor_scorecards', 'vendor_scorecards_productid_foreign', 'productId', 'products', 'SET NULL');
            $this->replaceForeign('vendor_scorecards', 'vendor_scorecards_categoryid_foreign', 'categoryId', 'categories', 'SET NULL');
            $this->replaceForeign('vendor_scorecards', 'vendor_scorecards_reviewcycleid_foreign', 'reviewCycleId', 'vendor_review_cycles', 'SET NULL');
            $this->replaceForeign('vendor_scorecards', 'vendor_scorecards_createdby_foreign', 'createdBy', 'users', 'SET NULL');
        }

        if (Schema::hasTable('vendor_product_scores')) {
            $this->assertNoDuplicateCompositeRows('vendor_product_scores', ['scorecardId', 'factorId'], 'Cannot add the vendor product score unique constraint because duplicate score/factor rows already exist.');
            DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS "vendor_product_scores_scorecardid_factorid_unique" ON "vendor_product_scores" ("scorecardId", "factorId")');
        }
    }

    private function replaceForeign(string $table, string $constraint, string $column, string $referencesTable, ?string $onDelete = null): void
    {
        if (!Schema::hasColumn($table, $column)) {
            return;
        }

        DB::statement(sprintf('ALTER TABLE "%s" DROP CONSTRAINT IF EXISTS "%s"', $table, $constraint));

        $sql = sprintf(
            'ALTER TABLE "%s" ADD CONSTRAINT "%s" FOREIGN KEY ("%s") REFERENCES "%s"(id)',
            $table,
            $constraint,
            $column,
            $referencesTable
        );

        if ($onDelete) {
            $sql .= ' ON DELETE ' . $onDelete;
        }

        DB::statement($sql);
    }

    private function assertNoDuplicateCompositeRows(string $table, array $columns, string $message): void
    {
        $query = DB::table($table)->select($columns);

        foreach ($columns as $column) {
            $query->groupBy($column);
        }

        $hasDuplicates = $query->havingRaw('COUNT(*) > 1')->exists();

        if ($hasDuplicates) {
            throw new RuntimeException($message);
        }
    }
};