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
       Schema::create('grn_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('grnId')->constrained('goods_receive_notes')->onDelete('cascade');
    $table->foreignId('poItemId')->constrained('purchase_order_items');
    $table->foreignId('productId')->constrained('products');
    
    // Quantities
    $table->decimal('orderedQty', 15, 4);
    $table->decimal('previouslyReceivedQty', 15, 4)->default(0);
    $table->decimal('receivedQty', 15, 4);
    $table->decimal('acceptedQty', 15, 4)->default(0);
    $table->decimal('rejectedQty', 15, 4)->default(0);
    $table->decimal('pendingQcQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Pricing (from PO for reference)
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('totalAmount', 15, 2);
    
    // Product Details
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->string('serialNo')->nullable();
    $table->date('manufactureDate')->nullable();
    $table->date('expiryDate')->nullable();
    
 

    
    // Status
    $table->enum('status', [
        'received',
        'pending_qc',
        'qc_passed',
        'qc_failed',
        'partial_pass',
        'putaway_pending',
        'putaway_complete'
    ])->default('received');
    
    // Rejection
    $table->string('rejectionReason')->nullable();
    $table->text('remarks')->nullable();
    
    $table->timestamps();
    
    $table->index(['grnId', 'productId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('grn_items');
    }
};
