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
        Schema::create('three_way_matches', function (Blueprint $table) {
    $table->id();
    $table->foreignId('invoiceId')->constrained('supplier_invoices');
    $table->foreignId('poId')->constrained('purchase_orders');
    $table->foreignId('grnId')->constrained('goods_receive_notes');
    
    $table->enum('status', ['pending', 'matched', 'discrepancy', 'exception_approved'])->default('pending');
    
    // Match Results
    $table->boolean('qtyMatched')->default(false);
    $table->boolean('priceMatched')->default(false);
    $table->boolean('totalMatched')->default(false);
    
    // Variances
    $table->decimal('qtyVariance', 15, 4)->nullable();
    $table->decimal('priceVariance', 15, 2)->nullable();
    $table->decimal('totalVariance', 15, 2)->nullable();
    $table->decimal('tolerancePercent', 5, 2)->default(0);
    
    $table->json('discrepancies')->nullable();  // Detailed discrepancy data
    $table->text('remarks')->nullable();
    
    // Exception Handling
    $table->boolean('exceptionApproved')->default(false);
    $table->text('exceptionReason')->nullable();
    $table->foreignId('exceptionApprovedBy')->nullable()->constrained('users');
    $table->timestamp('exceptionApprovedAt')->nullable();
    
    $table->foreignId('matchedBy')->constrained('users');
    $table->timestamp('matchedAt');
    $table->timestamps();
    
    $table->unique(['invoiceId', 'poId', 'grnId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('three_way_matches');
    }
};
