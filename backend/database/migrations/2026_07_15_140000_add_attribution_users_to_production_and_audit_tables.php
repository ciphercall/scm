<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('boms')) {
            Schema::table('boms', function (Blueprint $table) {
                if (! Schema::hasColumn('boms', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('boms', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
            });
        }

        if (Schema::hasTable('work_orders')) {
            Schema::table('work_orders', function (Blueprint $table) {
                if (! Schema::hasColumn('work_orders', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('work_orders', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
            });
        }

        if (Schema::hasTable('production_outputs')) {
            Schema::table('production_outputs', function (Blueprint $table) {
                if (! Schema::hasColumn('production_outputs', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('production_outputs', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
                if (! Schema::hasColumn('production_outputs', 'approvedBy')) {
                    $table->foreignId('approvedBy')->nullable()->after('submittedBy')->constrained('users');
                }
            });
        }

        if (Schema::hasTable('cycle_count_plans')) {
            Schema::table('cycle_count_plans', function (Blueprint $table) {
                if (! Schema::hasColumn('cycle_count_plans', 'updatedBy')) {
                    $table->foreignId('updatedBy')->nullable()->after('createdBy')->constrained('users');
                }
                if (! Schema::hasColumn('cycle_count_plans', 'submittedBy')) {
                    $table->foreignId('submittedBy')->nullable()->after('updatedBy')->constrained('users');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('cycle_count_plans')) {
            Schema::table('cycle_count_plans', function (Blueprint $table) {
                foreach (['submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('cycle_count_plans', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('production_outputs')) {
            Schema::table('production_outputs', function (Blueprint $table) {
                foreach (['approvedBy', 'submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('production_outputs', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('work_orders')) {
            Schema::table('work_orders', function (Blueprint $table) {
                foreach (['submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('work_orders', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }

        if (Schema::hasTable('boms')) {
            Schema::table('boms', function (Blueprint $table) {
                foreach (['submittedBy', 'updatedBy'] as $column) {
                    if (Schema::hasColumn('boms', $column)) {
                        $table->dropConstrainedForeignId($column);
                    }
                }
            });
        }
    }
};
