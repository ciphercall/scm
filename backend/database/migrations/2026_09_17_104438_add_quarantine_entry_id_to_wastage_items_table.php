<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wastage_items', function (Blueprint $table) {
         
            $table->foreignId('quarantineEntryId')
                ->nullable()
                ->after('stockId')
                ->constrained('quarantine_entries')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('wastage_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('quarantineEntryId');
        });
    }
};
