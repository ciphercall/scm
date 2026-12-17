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
    Schema::create('purchase_requisition_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('prId')->constrained('purchase_requisitions')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('preferredVendorId')->nullable()->constrained('dealers');
    
    // Quantities
    $table->decimal('quantity', 15, 4);
    $table->decimal('orderedQty', 15, 4)->default(0);
    $table->decimal('pendingQty', 15, 4)->default(0);  // quantity - orderedQty
    $table->string('uom')->nullable();
    
    // Pricing
    $table->decimal('estimatedPrice', 15, 2)->nullable();
    $table->decimal('amount', 15, 2)->default(0);
    $table->decimal('taxRate', 5, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('totalAmount', 15, 2)->default(0);
    
    // Specifications
    $table->text('specifications')->nullable();
    $table->text('remarks')->nullable();
    
    // Status
    $table->enum('status', [
        'pending',
        'rfq_sent',
        'po_created',
        'partially_ordered',
        'fully_ordered',
        'cancelled'
    ])->default('pending');
    
    // Source Tracking (if from product request)
    $table->foreignId('requestItemId')->nullable()->constrained('product_request_items');
    
    $table->timestamps();
    
    $table->index(['prId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchase_requisition_items');
    }
};
