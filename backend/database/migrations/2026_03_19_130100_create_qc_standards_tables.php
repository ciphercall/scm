<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('qc_standards')) {
            Schema::create('qc_standards', function (Blueprint $table) {
                $table->id();
                $table->string('standardCode')->unique();
                $table->string('standardName');
                $table->foreignId('companyId')->constrained('companies');
                $table->foreignId('productId')->nullable()->constrained('products')->nullOnDelete();
                $table->foreignId('categoryId')->nullable()->constrained('categories')->nullOnDelete();
                $table->foreignId('vendorId')->nullable()->constrained('vendors')->nullOnDelete();
                $table->foreignId('qcPlanId')->nullable()->constrained('qc_plans')->nullOnDelete();
                $table->boolean('isActive')->default(true);
                $table->text('description')->nullable();
                $table->foreignId('createdBy')->constrained('users');
                $table->timestamps();
                $table->softDeletes();

                $table->index(['companyId', 'isActive']);
            });
        } else {
            DB::statement('CREATE INDEX IF NOT EXISTS qc_standards_companyid_isactive_index ON qc_standards ("companyId", "isActive")');
        }

        if (!Schema::hasTable('qc_standard_details')) {
            Schema::create('qc_standard_details', function (Blueprint $table) {
                $table->id();
                $table->foreignId('standardId')->constrained('qc_standards')->cascadeOnDelete();
                $table->foreignId('parameterId')->nullable()->constrained('qc_parameters')->nullOnDelete();
                $table->string('parameterName');
                $table->string('unit')->nullable();
                $table->string('targetValue')->nullable();
                $table->string('minValue')->nullable();
                $table->string('maxValue')->nullable();
                $table->string('toleranceValue')->nullable();
                $table->boolean('isMandatory')->default(true);
                $table->timestamps();

                $table->index(['standardId', 'parameterId']);
            });
        } else {
            DB::statement('CREATE INDEX IF NOT EXISTS qc_standard_details_standardid_parameterid_index ON qc_standard_details ("standardId", "parameterId")');
        }

        if (!Schema::hasTable('qc_warning_logs')) {
            Schema::create('qc_warning_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('inspectionId')->constrained('qc_inspections')->cascadeOnDelete();
                $table->foreignId('inspectionDetailId')->nullable()->constrained('qc_inspection_details')->nullOnDelete();
                $table->foreignId('standardId')->nullable()->constrained('qc_standards')->nullOnDelete();
                $table->foreignId('standardDetailId')->nullable()->constrained('qc_standard_details')->nullOnDelete();
                $table->foreignId('parameterId')->nullable()->constrained('qc_parameters')->nullOnDelete();
                $table->string('actualValue')->nullable();
                $table->string('expectedRange')->nullable();
                $table->enum('warningType', ['below_minimum', 'above_maximum', 'outside_tolerance', 'missing_value']);
                $table->enum('resolutionStatus', ['open', 'accepted_with_note', 'overridden', 'rejected', 'escalated', 'auto_cleared'])->default('open');
                $table->text('warningMessage')->nullable();
                $table->text('resolutionNote')->nullable();
                $table->foreignId('resolvedBy')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('resolvedAt')->nullable();
                $table->timestamps();

                $table->index(['inspectionId', 'resolutionStatus']);
            });
        } else {
            if (!Schema::hasColumn('qc_warning_logs', 'standardDetailId')) {
                Schema::table('qc_warning_logs', function (Blueprint $table) {
                    $table->foreignId('standardDetailId')->nullable()->constrained('qc_standard_details')->nullOnDelete();
                });
            }

            DB::statement('ALTER TABLE qc_warning_logs DROP CONSTRAINT IF EXISTS qc_warning_logs_resolutionstatus_check');
            DB::statement("ALTER TABLE qc_warning_logs ADD CONSTRAINT qc_warning_logs_resolutionstatus_check CHECK (\"resolutionStatus\" IN ('open', 'accepted_with_note', 'overridden', 'rejected', 'escalated', 'auto_cleared'))");
            DB::statement('CREATE INDEX IF NOT EXISTS qc_warning_logs_inspectionid_resolutionstatus_index ON qc_warning_logs ("inspectionId", "resolutionStatus")');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('qc_warning_logs');
        Schema::dropIfExists('qc_standard_details');
        Schema::dropIfExists('qc_standards');
    }
};