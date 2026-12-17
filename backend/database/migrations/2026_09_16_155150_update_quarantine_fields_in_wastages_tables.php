<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wastages', function (Blueprint $table) {
            // Store array of quarantine IDs
            $table->json('quarantineEntryIds')->nullable()->after('referenceId');
        });

        Schema::table('wastage_items', function (Blueprint $table) {
            // Track condition directly from quarantine_items
            $table->string('quarantineCondition')->nullable()->after('condition');
        });
    }

    public function down(): void
    {
        Schema::table('wastages', function (Blueprint $table) {
            $table->dropColumn('quarantineEntryIds');
        });

        Schema::table('wastage_items', function (Blueprint $table) {
            $table->dropColumn('quarantineCondition');
        });
    }
};