<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('work_order_stock_movements', function (Blueprint $table) {
            if (! Schema::hasColumn('work_order_stock_movements', 'unitCost')) {
                $table->decimal('unitCost', 15, 4)->nullable()->after('qty');
            }
            if (! Schema::hasColumn('work_order_stock_movements', 'remainingQty')) {
                $table->decimal('remainingQty', 15, 4)->nullable()->after('unitCost');
            }
            if (! Schema::hasColumn('work_order_stock_movements', 'sourceMovementId')) {
                $table->unsignedBigInteger('sourceMovementId')->nullable()->after('stockLedgerId');
            }
        });

        DB::statement(<<<'SQL'
            UPDATE "work_order_stock_movements"
            SET "remainingQty" = CASE
                WHEN "direction" = 'in' THEN "qty"
                ELSE 0
            END
            WHERE "remainingQty" IS NULL
        SQL);

        DB::statement(<<<'SQL'
            UPDATE "work_order_stock_movements" w
            SET "unitCost" = (
                SELECT "unitCost"
                FROM "stock_ledgers" s
                WHERE s."id" = w."stockLedgerId"
                LIMIT 1
            )
            WHERE w."direction" = 'in'
              AND w."stockLedgerId" IS NOT NULL
              AND w."unitCost" IS NULL
        SQL);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('work_order_stock_movements', function (Blueprint $table) {
            if (Schema::hasColumn('work_order_stock_movements', 'unitCost')) {
                $table->dropColumn('unitCost');
            }
            if (Schema::hasColumn('work_order_stock_movements', 'remainingQty')) {
                $table->dropColumn('remainingQty');
            }
            if (Schema::hasColumn('work_order_stock_movements', 'sourceMovementId')) {
                $table->dropColumn('sourceMovementId');
            }
        });
    }
};
