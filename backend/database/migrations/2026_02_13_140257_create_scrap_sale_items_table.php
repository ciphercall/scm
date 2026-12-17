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
        Schema::create('scrap_sale_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('scrapSaleId')->constrained('scrap_sales')->onDelete('cascade');
    $table->foreignId('disposalItemId')->nullable()->constrained('disposal_items');
    $table->foreignId('productId')->constrained('products');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitPrice', 15, 2)->default(0);
    $table->decimal('totalAmount', 15, 2)->default(0);
    
    $table->string('batchNo')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('scrap_sale_items');
    }
};
