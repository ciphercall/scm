<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('stock_custody_assignments') && ! Schema::hasColumn('stock_custody_assignments', 'uomId')) {
            Schema::table('stock_custody_assignments', function (Blueprint $table) {
                $table->unsignedBigInteger('uomId')->nullable()->after('assignedQty');
            });
        }

        if (Schema::hasTable('production_outputs')) {
            Schema::table('production_outputs', function (Blueprint $table) {
                if (! Schema::hasColumn('production_outputs', 'uomId')) {
                    $table->unsignedBigInteger('uomId')->nullable()->after('uom');
                }
                if (! Schema::hasColumn('production_outputs', 'conversionFactor')) {
                    $table->decimal('conversionFactor', 15, 6)->nullable()->after('uomId');
                }
                if (! Schema::hasColumn('production_outputs', 'baseGoodQty')) {
                    $table->decimal('baseGoodQty', 15, 4)->nullable()->after('conversionFactor');
                }
            });
        }

        if (Schema::hasTable('count_adjustment_items')) {
            Schema::table('count_adjustment_items', function (Blueprint $table) {
                if (! Schema::hasColumn('count_adjustment_items', 'uomId')) {
                    $table->unsignedBigInteger('uomId')->nullable()->after('actualQty');
                }
                if (! Schema::hasColumn('count_adjustment_items', 'conversionFactor')) {
                    $table->decimal('conversionFactor', 15, 6)->nullable()->after('uomId');
                }
                if (! Schema::hasColumn('count_adjustment_items', 'baseActualQty')) {
                    $table->decimal('baseActualQty', 15, 4)->nullable()->after('conversionFactor');
                }
                if (! Schema::hasColumn('count_adjustment_items', 'baseAdjustmentQty')) {
                    $table->decimal('baseAdjustmentQty', 15, 4)->nullable()->after('baseActualQty');
                }
            });
        }

        if (Schema::hasTable('cycle_counts')) {
            Schema::table('cycle_counts', function (Blueprint $table) {
                if (! Schema::hasColumn('cycle_counts', 'uomId')) {
                    $table->unsignedBigInteger('uomId')->nullable()->after('countedQty');
                }
                if (! Schema::hasColumn('cycle_counts', 'conversionFactor')) {
                    $table->decimal('conversionFactor', 15, 6)->nullable()->after('uomId');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('stock_custody_assignments') && Schema::hasColumn('stock_custody_assignments', 'uomId')) {
            Schema::table('stock_custody_assignments', function (Blueprint $table) {
                $table->dropColumn('uomId');
            });
        }

        if (Schema::hasTable('production_outputs')) {
            Schema::table('production_outputs', function (Blueprint $table) {
                foreach (['baseGoodQty', 'conversionFactor', 'uomId'] as $column) {
                    if (Schema::hasColumn('production_outputs', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }

        if (Schema::hasTable('count_adjustment_items')) {
            Schema::table('count_adjustment_items', function (Blueprint $table) {
                foreach (['baseAdjustmentQty', 'baseActualQty', 'conversionFactor', 'uomId'] as $column) {
                    if (Schema::hasColumn('count_adjustment_items', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }

        if (Schema::hasTable('cycle_counts')) {
            Schema::table('cycle_counts', function (Blueprint $table) {
                foreach (['conversionFactor', 'uomId'] as $column) {
                    if (Schema::hasColumn('cycle_counts', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
    }
};
