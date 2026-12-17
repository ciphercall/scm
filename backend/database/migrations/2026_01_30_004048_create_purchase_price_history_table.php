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
        Schema::create('purchase_price_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('productId')->constrained('products');
            $table->foreignId('vendorId')->constrained('dealers');
            $table->unsignedBigInteger('poId')->nullable();
            $table->decimal('unitPrice', 15, 2);
            $table->decimal('quantity', 15, 4);
            $table->string('currency')->default('BDT');
            $table->date('priceDate');
            $table->text('remarks')->nullable();
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();

            $table->index(['productId', 'vendorId', 'priceDate']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchase_price_history');
    }
};
