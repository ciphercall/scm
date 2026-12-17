<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stock_transfers', function (Blueprint $table) {
            $table->unsignedBigInteger('quarantineId')->nullable()->after('id');
        });

        Schema::table('stock_transfer_items', function (Blueprint $table) {
            $table->unsignedBigInteger('quarantineItemId')->nullable()->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('stock_transfers', function (Blueprint $table) {
            $table->dropColumn('quarantineId');
        });

        Schema::table('stock_transfer_items', function (Blueprint $table) {
            $table->dropColumn('quarantineItemId');
        });
    }
};