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
        Schema::create('vendor_product_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vendorId')->constrained('dealers');
            $table->foreignId('productId')->constrained('products');
            $table->decimal('unitPrice', 15, 2);
            $table->decimal('minOrderQty', 15, 4)->default(1);
            $table->string('currency')->default('BDT');
            $table->date('effectiveFrom');
            $table->date('effectiveTo')->nullable();
            $table->json('priceBreaks')->nullable();
            $table->boolean('isContractPrice')->default(false);
            $table->string('contractNo')->nullable();
            $table->boolean('isActive')->default(true);
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();

            $table->index(['vendorId', 'productId', 'isActive']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('vendor_product_prices');
    }
};
