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
        Schema::table('ledgers', function (Blueprint $table) {
            $table->foreign('sales_endpoint_id')
                ->references('id')
                ->on('sales_endpoints')
                ->onDelete('set null');
        });

        Schema::table('stock_adjustments', function (Blueprint $table) {
            $table->foreign('sales_endpoint_id')
                ->references('id')
                ->on('sales_endpoints')
                ->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('ledgers', function (Blueprint $table) {
            $table->dropForeign(['sales_endpoint_id']);
        });

        Schema::table('stock_adjustments', function (Blueprint $table) {
            $table->dropForeign(['sales_endpoint_id']);
        });
    }
};
