<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('qc_inspections') && ! Schema::hasColumn('qc_inspections', 'updatedBy')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
            });
        }

        if (Schema::hasTable('qc_departments')) {
            Schema::table('qc_departments', function (Blueprint $table) {
                if (! Schema::hasColumn('qc_departments', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('qc_departments', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
                if (! Schema::hasColumn('qc_departments', 'approvedBy')) {
                    $table->foreignId('approvedBy')->nullable()->after('submittedBy')->constrained('users');
                }
            });
        }

        if (Schema::hasTable('qc_failed_items')) {
            Schema::table('qc_failed_items', function (Blueprint $table) {
                if (! Schema::hasColumn('qc_failed_items', 'createdBy')) {
                    $table->foreignId('createdBy')->nullable()->constrained('users');
                }
                if (! Schema::hasColumn('qc_failed_items', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->constrained('users');
                }
                if (! Schema::hasColumn('qc_failed_items', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->constrained('users');
                }
                if (! Schema::hasColumn('qc_failed_items', 'approvedBy')) {
                    $table->foreignId('approvedBy')->nullable()->constrained('users');
                }
            });

            if (Schema::hasColumn('qc_failed_items', 'createdBy') && Schema::hasTable('qc_inspections')) {
                DB::statement('
                    UPDATE qc_failed_items AS fi
                    SET "createdBy" = COALESCE(qi."createdBy", qi."inspectedBy")
                    FROM qc_inspections AS qi
                    WHERE fi."qcInspectionId" = qi.id
                      AND fi."createdBy" IS NULL
                      AND COALESCE(qi."createdBy", qi."inspectedBy") IS NOT NULL
                ');
            }
        }

        if (Schema::hasTable('goods_receive_notes') && ! Schema::hasColumn('goods_receive_notes', 'updatedBy')) {
            Schema::table('goods_receive_notes', function (Blueprint $table) {
                $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
            });
        }

        if (Schema::hasTable('supplier_invoices')) {
            Schema::table('supplier_invoices', function (Blueprint $table) {
                if (! Schema::hasColumn('supplier_invoices', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('supplier_invoices', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
            });
        }

        if (Schema::hasTable('qc_parameters')) {
            Schema::table('qc_parameters', function (Blueprint $table) {
                if (! Schema::hasColumn('qc_parameters', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('qc_parameters', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
                if (! Schema::hasColumn('qc_parameters', 'approvedBy')) {
                    $table->foreignId('approvedBy')->nullable()->after('submittedBy')->constrained('users');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('qc_parameters')) {
            Schema::table('qc_parameters', function (Blueprint $table) {
                foreach (['approvedBy', 'submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('qc_parameters', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('supplier_invoices')) {
            Schema::table('supplier_invoices', function (Blueprint $table) {
                foreach (['submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('supplier_invoices', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('goods_receive_notes') && Schema::hasColumn('goods_receive_notes', 'updatedBy')) {
            Schema::table('goods_receive_notes', function (Blueprint $table) {
                $table->dropConstrainedForeignId('updatedBy');
            });
        }

        if (Schema::hasTable('qc_failed_items')) {
            Schema::table('qc_failed_items', function (Blueprint $table) {
                foreach (['approvedBy', 'submittedBy', 'updatedBy', 'createdBy'] as $column) {
                    if (Schema::hasColumn('qc_failed_items', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('qc_departments')) {
            Schema::table('qc_departments', function (Blueprint $table) {
                foreach (['approvedBy', 'submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('qc_departments', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('qc_inspections') && Schema::hasColumn('qc_inspections', 'updatedBy')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->dropConstrainedForeignId('updatedBy');
            });
        }
    }
};
