<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_order_stocks', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('workOrderId');
            $table->unsignedBigInteger('companyId');
            $table->unsignedBigInteger('sectorId');
            $table->unsignedBigInteger('productId');
            $table->decimal('quantity', 15, 4)->default(0);
            $table->decimal('issuedToProductionQty', 15, 4)->default(0);
            $table->decimal('consumedQty', 15, 4)->default(0);
            $table->decimal('returnedQty', 15, 4)->default(0);
            $table->timestamps();

            $table->foreign('workOrderId')->references('id')->on('work_orders')->cascadeOnDelete();
            $table->foreign('companyId')->references('id')->on('companies');
            $table->foreign('sectorId')->references('id')->on('sectors');
            $table->foreign('productId')->references('id')->on('products');
            $table->unique(['workOrderId', 'productId'], 'wo_stocks_wo_product_unique');
            $table->index(['sectorId', 'productId']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_order_stocks');
    }
};
