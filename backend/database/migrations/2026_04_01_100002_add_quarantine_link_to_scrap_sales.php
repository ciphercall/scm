<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Allow scrap sales to link directly to quarantine entries (not only disposals)
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->foreignId('quarantineEntryId')
                ->nullable()
                ->after('disposalId')
                ->constrained('quarantine_entries');

            // Make disposalId nullable since scrap sales can now come from quarantine
            $table->foreignId('disposalId')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->dropForeign(['quarantineEntryId']);
            $table->dropColumn('quarantineEntryId');
        });
    }
};
