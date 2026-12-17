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
       Schema::create('purchase_order_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('poId')->constrained('purchase_orders')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('prItemId')->nullable()->constrained('purchase_requisition_items');
    $table->foreignId('quotationItemId')->nullable()->constrained('vendor_quotation_items');
    
    // Quantities
    $table->decimal('quantity', 15, 4);
    $table->decimal('receivedQty', 15, 4)->default(0);
    $table->decimal('acceptedQty', 15, 4)->default(0);
    $table->decimal('rejectedQty', 15, 4)->default(0);
    $table->decimal('invoicedQty', 15, 4)->default(0);
    $table->decimal('pendingQty', 15, 4)->default(0);  // quantity - receivedQty
    $table->string('uom')->nullable();
    
    // Pricing
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('discount', 15, 2)->default(0);
    $table->decimal('discountPercent', 5, 2)->default(0);
    $table->decimal('taxRate', 5, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('amount', 15, 2);
    $table->decimal('totalAmount', 15, 2);  // amount + taxAmount
    
    // Product Details
    $table->string('brand')->nullable();
    $table->string('origin')->nullable();
    $table->text('specifications')->nullable();
    $table->text('remarks')->nullable();
    
    // Delivery
    $table->date('expectedDeliveryDate')->nullable();
    $table->integer('leadTimeDays')->nullable();
    
    // Status
    $table->enum('status', [
        'pending',
        'partially_received',
        'fully_received',
        'over_received',
        'cancelled'
    ])->default('pending');
    
    $table->timestamps();
    
    $table->index(['poId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchase_order_items');
    }
};
