<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_order_stock_movements', function (Blueprint $table) {
            $table->unsignedBigInteger('productionOutputId')->nullable()->after('productRequestId');
            $table->foreign('productionOutputId')->references('id')->on('production_outputs')->nullOnDelete();
            $table->index(['workOrderId', 'reason', 'productionOutputId']);
        });
    }

    public function down(): void
    {
        Schema::table('work_order_stock_movements', function (Blueprint $table) {
            $table->dropForeign(['productionOutputId']);
            $table->dropIndex(['workOrderId', 'reason', 'productionOutputId']);
            $table->dropColumn('productionOutputId');
        });
    }
};
