<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('scrap_sale_return_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('scrapSaleId')->index();
            // Plain column (no FK): the sale line is deleted when fully returned.
            $table->unsignedBigInteger('scrapSaleItemId')->nullable();
            $table->unsignedBigInteger('productId')->index();
            $table->string('batchNo')->nullable();
            $table->unsignedBigInteger('uomId')->nullable();
            $table->decimal('returnQty', 15, 4);
            $table->decimal('baseReturnQty', 15, 4);
            $table->unsignedBigInteger('returnSectorId');
            $table->string('returnDestination')->nullable();
            $table->string('stockCondition')->nullable();
            $table->unsignedBigInteger('returnedBy')->nullable();
            $table->timestamp('returnedAt')->nullable();
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->foreign('scrapSaleId')->references('id')->on('scrap_sales')->cascadeOnDelete();
        });

        // If scrap_sales.status is guarded by a CHECK constraint or enum, add 'returned_to_stock' here.
    }

    public function down(): void
    {
        Schema::dropIfExists('scrap_sale_return_items');
    }
};
