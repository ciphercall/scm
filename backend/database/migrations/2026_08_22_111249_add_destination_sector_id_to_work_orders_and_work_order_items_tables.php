<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('work_orders', function (Blueprint $table) {
            $table->foreignId('destinationSectorId')
                ->nullable()
                ->after('sectorId')
                ->constrained('sectors')
                ->nullOnDelete();

            $table->index('destinationSectorId');
        });

        Schema::table('work_order_items', function (Blueprint $table) {
            $table->foreignId('destinationSectorId')
                ->nullable()
                ->after('sectorId')
                ->constrained('sectors')
                ->nullOnDelete();

            $table->index('destinationSectorId');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('work_order_items', function (Blueprint $table) {
            $table->dropForeign(['destinationSectorId']);
            $table->dropIndex(['destinationSectorId']);
            $table->dropColumn('destinationSectorId');
        });

        Schema::table('work_orders', function (Blueprint $table) {
            $table->dropForeign(['destinationSectorId']);
            $table->dropIndex(['destinationSectorId']);
            $table->dropColumn('destinationSectorId');
        });
    }
};

