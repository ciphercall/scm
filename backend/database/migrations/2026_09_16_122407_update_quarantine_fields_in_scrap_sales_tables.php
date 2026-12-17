<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Add quarantineEntryIds array column to scrap_sales
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->json('quarantineEntryIds')->nullable()->after('quarantineEntryId');
        });

        // Add quarantineCondition to scrap_sale_items
        Schema::table('scrap_sale_items', function (Blueprint $table) {
            $table->string('quarantineCondition')->nullable()->after('batchNo');
        });
    }

    public function down(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->dropColumn('quarantineEntryIds');
        });

        Schema::table('scrap_sale_items', function (Blueprint $table) {
            $table->dropColumn('quarantineCondition');
        });
    }
};