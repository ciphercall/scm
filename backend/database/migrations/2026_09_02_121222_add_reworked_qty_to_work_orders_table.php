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
        Schema::table('work_orders', function (Blueprint $table) {
            if (! Schema::hasColumn('work_orders', 'reworkedQty')) {
                $table->decimal('reworkedQty', 15, 4)->default(0)->after('rejectedQty');
            }
        });

        DB::statement('UPDATE "work_orders" SET "reworkedQty" = 0 WHERE "reworkedQty" IS NULL');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('work_orders', function (Blueprint $table) {
            if (Schema::hasColumn('work_orders', 'reworkedQty')) {
                $table->dropColumn('reworkedQty');
            }
        });
    }
};
