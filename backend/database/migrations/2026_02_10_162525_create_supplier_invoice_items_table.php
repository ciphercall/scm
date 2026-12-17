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
       Schema::create('supplier_invoice_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('invoiceId')->constrained('supplier_invoices')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('poItemId')->nullable()->constrained('purchase_order_items');
    $table->foreignId('grnItemId')->nullable()->constrained('grn_items');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('discount', 15, 2)->default(0);
    $table->decimal('taxRate', 5, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('amount', 15, 2);
    
    // Matching
    $table->decimal('poQty', 15, 4)->nullable();
    $table->decimal('poPrice', 15, 2)->nullable();
    $table->decimal('grnQty', 15, 4)->nullable();
    $table->decimal('qtyVariance', 15, 4)->nullable();
    $table->decimal('priceVariance', 15, 2)->nullable();
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('supplier_invoice_items');
    }
};
