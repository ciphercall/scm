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
        Schema::table('production_outputs', function (Blueprint $table) {
            if (! Schema::hasColumn('production_outputs', 'baseTotalQty')) {
                $table->decimal('baseTotalQty', 15, 4)->nullable()->after('baseGoodQty');
            }
        });

        DB::statement(<<<SQL
            UPDATE "production_outputs"
            SET "baseTotalQty" = ROUND(
                "quantity" * COALESCE(
                    "conversionFactor",
                    CASE
                        WHEN "goodQty" > 0 AND "baseGoodQty" > 0 THEN "baseGoodQty" / "goodQty"
                        ELSE 1
                    END
                ),
                4
            )
            WHERE "baseTotalQty" IS NULL
              AND "quantity" IS NOT NULL
            SQL);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('production_outputs', function (Blueprint $table) {
            if (Schema::hasColumn('production_outputs', 'baseTotalQty')) {
                $table->dropColumn('baseTotalQty');
            }
        });
    }
};
