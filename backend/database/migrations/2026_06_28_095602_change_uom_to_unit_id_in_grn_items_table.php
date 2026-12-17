<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('grn_items', function (Blueprint $table) {
            // Drop the old string column
            $table->dropColumn('uom');

            // Add the foreign key
            $table->foreignId('uom')
                ->nullable()
                ->constrained('units')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('grn_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('uom');

            $table->string('uom')->nullable();
        });
    }
};