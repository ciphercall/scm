<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('qc_standards')) {
            return;
        }

        $this->replaceForeign('qc_standards', 'qc_standards_productid_foreign', 'productId', 'products');
        $this->replaceForeign('qc_standards', 'qc_standards_categoryid_foreign', 'categoryId', 'categories');
        $this->replaceForeign('qc_standards', 'qc_standards_vendorid_foreign', 'vendorId', 'vendors');
        $this->replaceForeign('qc_standards', 'qc_standards_qcplanid_foreign', 'qcPlanId', 'qc_plans');
    }

    public function down(): void
    {
        // This migration brings qc_standards in line with the later consolidated March schema.
    }

    private function replaceForeign(string $table, string $constraint, string $column, string $referencesTable): void
    {
        if (!Schema::hasColumn($table, $column)) {
            return;
        }

        DB::statement(sprintf('ALTER TABLE "%s" DROP CONSTRAINT IF EXISTS "%s"', $table, $constraint));
        DB::statement(sprintf(
            'ALTER TABLE "%s" ADD CONSTRAINT "%s" FOREIGN KEY ("%s") REFERENCES "%s"(id) ON DELETE SET NULL',
            $table,
            $constraint,
            $column,
            $referencesTable
        ));
    }
};