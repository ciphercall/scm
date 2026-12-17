<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('repair_order_items', 'failedDisposition')) {
            Schema::table('repair_order_items', function (Blueprint $table) {
                // scrap_sale | wastage | return_to_sector: what happens to the failed units
                $table->string('failedDisposition', 30)->nullable()->after('failedQty');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('repair_order_items', 'failedDisposition')) {
            Schema::table('repair_order_items', function (Blueprint $table) {
                $table->dropColumn('failedDisposition');
            });
        }
    }
};