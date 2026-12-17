<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('qc_departments')) {
            Schema::create('qc_departments', function (Blueprint $table) {
                $table->id();
                $table->string('code', 20)->unique();
                $table->string('name', 120);
                $table->string('nameBn', 120)->nullable();
                $table->text('description')->nullable();
                $table->string('icon', 80)->nullable();
                $table->string('color', 20)->nullable()->default('#3b82f6');
                $table->boolean('isActive')->default(true);
                $table->foreignId('createdBy')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->softDeletes();
            });
        }

        if (!Schema::hasTable('qc_department_categories')) {
            Schema::create('qc_department_categories', function (Blueprint $table) {
                $table->id();
                $table->foreignId('qcDepartmentId')->constrained('qc_departments')->cascadeOnDelete();
                $table->foreignId('categoryId')->constrained('categories')->cascadeOnDelete();
                $table->timestamps();

                $table->unique(['qcDepartmentId', 'categoryId'], 'qc_dept_cat_unique');
            });
        }

        if (!Schema::hasTable('qc_department_users')) {
            Schema::create('qc_department_users', function (Blueprint $table) {
                $table->id();
                $table->foreignId('qcDepartmentId')->constrained('qc_departments')->cascadeOnDelete();
                $table->foreignId('userId')->constrained('users')->cascadeOnDelete();
                $table->boolean('canInspect')->default(true);
                $table->boolean('canApprove')->default(false);
                $table->boolean('canManage')->default(false);
                $table->foreignId('assignedBy')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(['qcDepartmentId', 'userId'], 'qc_dept_user_unique');
            });
        }

        // Add department reference to existing QC tables
        if (Schema::hasTable('qc_inspections') && !Schema::hasColumn('qc_inspections', 'qcDepartmentId')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->foreignId('qcDepartmentId')->nullable()->after('sectorId')
                      ->constrained('qc_departments')->nullOnDelete();
            });
        }

        if (Schema::hasTable('qc_plans') && !Schema::hasColumn('qc_plans', 'qcDepartmentId')) {
            Schema::table('qc_plans', function (Blueprint $table) {
                $table->foreignId('qcDepartmentId')->nullable()->after('companyId')
                      ->constrained('qc_departments')->nullOnDelete();
            });
        }

        if (Schema::hasTable('qc_parameters') && !Schema::hasColumn('qc_parameters', 'qcDepartmentId')) {
            Schema::table('qc_parameters', function (Blueprint $table) {
                $table->foreignId('qcDepartmentId')->nullable()->after('productId')
                      ->constrained('qc_departments')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('qc_parameters') && Schema::hasColumn('qc_parameters', 'qcDepartmentId')) {
            Schema::table('qc_parameters', function (Blueprint $table) {
                $table->dropConstrainedForeignId('qcDepartmentId');
            });
        }

        if (Schema::hasTable('qc_plans') && Schema::hasColumn('qc_plans', 'qcDepartmentId')) {
            Schema::table('qc_plans', function (Blueprint $table) {
                $table->dropConstrainedForeignId('qcDepartmentId');
            });
        }

        if (Schema::hasTable('qc_inspections') && Schema::hasColumn('qc_inspections', 'qcDepartmentId')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->dropConstrainedForeignId('qcDepartmentId');
            });
        }

        Schema::dropIfExists('qc_department_users');
        Schema::dropIfExists('qc_department_categories');
        Schema::dropIfExists('qc_departments');
    }
};
