<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_order_stock_movements', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('workOrderStockId');
            $table->unsignedBigInteger('workOrderId');
            $table->unsignedBigInteger('productId');
            $table->decimal('qty', 15, 4);
            $table->string('direction', 10); // in | out
            $table->string('reason', 50);
            $table->unsignedBigInteger('stockLedgerId')->nullable();
            $table->unsignedBigInteger('productRequestId')->nullable();
            $table->unsignedBigInteger('createdBy')->nullable();
            $table->timestamps();

            $table->foreign('workOrderStockId')->references('id')->on('work_order_stocks')->cascadeOnDelete();
            $table->foreign('workOrderId')->references('id')->on('work_orders')->cascadeOnDelete();
            $table->foreign('productId')->references('id')->on('products');
            $table->index(['workOrderId', 'reason']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_order_stock_movements');
    }
};
