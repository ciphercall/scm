<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Removes the QcPlan concept end-to-end.
 *
 * The drops are guarded with hasColumn/dropIfExists so this migration is safe on:
 *   - fresh-migrated environments (column + table present),
 *   - restored production dumps (also have them), and
 *   - environments where someone replayed a partial restore (table may already be gone).
 *
 * `down()` recreates the qc_plans table and the nullable FK columns so the migration
 * is fully reversible without losing the qc_inspections / qc_standards tables.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('qc_inspections') && Schema::hasColumn('qc_inspections', 'qcPlanId')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                // Drop the FK constraint first; the conventional name is <table>_<column>_foreign.
                $table->dropForeign(['qcPlanId']);
                $table->dropColumn('qcPlanId');
            });
        }

        if (Schema::hasTable('qc_standards') && Schema::hasColumn('qc_standards', 'qcPlanId')) {
            // The constraint name was hand-customised by 2026_03_29_201000_align_qc_standards_nullable_foreign_keys.
            DB::statement('ALTER TABLE "qc_standards" DROP CONSTRAINT IF EXISTS "qc_standards_qcplanid_foreign"');
            Schema::table('qc_standards', function (Blueprint $table) {
                $table->dropColumn('qcPlanId');
            });
        }

        Schema::dropIfExists('qc_plans');
    }

    public function down(): void
    {
        if (!Schema::hasTable('qc_plans')) {
            Schema::create('qc_plans', function (Blueprint $table) {
                $table->id();
                $table->string('planNo')->unique();
                $table->string('name');
                $table->foreignId('companyId')->constrained('companies');
                $table->foreignId('qcDepartmentId')->nullable()->constrained('qc_departments')->nullOnDelete();
                $table->enum('scope', ['product', 'category', 'vendor', 'global'])->default('product');
                $table->foreignId('productId')->nullable()->constrained('products');
                $table->foreignId('categoryId')->nullable()->constrained('categories');
                $table->foreignId('vendorId')->nullable()->constrained('vendors');
                $table->enum('samplingMethod', ['all', 'percentage', 'fixed', 'aql', 'skip_lot'])->default('all');
                $table->decimal('samplingValue', 8, 2)->nullable();
                $table->string('aqlLevel')->nullable();
                $table->json('parameters')->nullable();
                $table->json('checklist')->nullable();
                $table->decimal('acceptanceRate', 5, 2)->default(100);
                $table->boolean('strictMode')->default(false);
                $table->boolean('isActive')->default(true);
                $table->text('instructions')->nullable();
                $table->foreignId('createdBy')->constrained('users');
                $table->timestamps();
                $table->softDeletes();
                $table->index(['scope', 'isActive']);
            });
        }

        if (Schema::hasTable('qc_inspections') && !Schema::hasColumn('qc_inspections', 'qcPlanId')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->foreignId('qcPlanId')->nullable()->after('productId')->constrained('qc_plans');
            });
        }

        if (Schema::hasTable('qc_standards') && !Schema::hasColumn('qc_standards', 'qcPlanId')) {
            Schema::table('qc_standards', function (Blueprint $table) {
                $table->foreignId('qcPlanId')->nullable()->after('vendorId')->constrained('qc_plans');
            });
        }
    }
};
