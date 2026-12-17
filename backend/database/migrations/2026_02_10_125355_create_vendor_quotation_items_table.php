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
        Schema::create('vendor_quotation_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('quotationId')->constrained('vendor_quotations')->onDelete('cascade');
    $table->foreignId('rfqItemId')->constrained('rfq_items');
    $table->foreignId('productId')->constrained('products');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('discount', 15, 2)->default(0);
    $table->decimal('discountPercent', 5, 2)->default(0);
    $table->decimal('taxRate', 5, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('amount', 15, 2);
    
    $table->integer('leadTimeDays')->nullable();
    $table->string('brand')->nullable();
    $table->string('origin')->nullable();  // Country of origin
    $table->text('specifications')->nullable();
    $table->text('remarks')->nullable();
    
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('vendor_quotation_items');
    }
};
