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
        Schema::create('work_order_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('workOrderId')->constrained('work_orders')->onDelete('cascade');
    $table->foreignId('bomItemId')->nullable()->constrained('bom_items');
    $table->foreignId('productId')->constrained('products');
    
    $table->decimal('requiredQty', 15, 4);
    $table->decimal('allocatedQty', 15, 4)->default(0);
    $table->decimal('issuedQty', 15, 4)->default(0);
    $table->decimal('consumedQty', 15, 4)->default(0);
    $table->decimal('returnedQty', 15, 4)->default(0);
    $table->decimal('scrapQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Stock Reservation
    $table->foreignId('reservationId')->nullable()->constrained('stock_reservations');
    
    // Material Issue Reference
    $table->foreignId('issueId')->nullable()->constrained('material_issues');
    
    // Source
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    
    $table->enum('status', [
        'pending',
        'allocated',
        'partially_issued',
        'issued',
        'consumed',
        'returned'
    ])->default('pending');
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('work_order_items');
    }
};
