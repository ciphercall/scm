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
        Schema::create('material_issue_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('issueId')->constrained('material_issues')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    $table->foreignId('reservationId')->nullable()->constrained('stock_reservations');
    
    // Quantities
    $table->decimal('requestedQty', 15, 4);
    $table->decimal('approvedQty', 15, 4)->default(0);
    $table->decimal('issuedQty', 15, 4)->default(0);
    $table->decimal('returnedQty', 15, 4)->default(0);  // If any return
    $table->string('uom')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Batch/Lot
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    
    $table->enum('status', [
        'requested',
        'approved',
        'partially_issued',
        'issued',
        'cancelled'
    ])->default('requested');
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('material_issue_items');
    }
};
