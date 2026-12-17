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
        Schema::create('stock_transfer_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('transferId')->constrained('stock_transfers')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    
    
    // Quantities
    $table->decimal('requestedQty', 15, 4);
    $table->decimal('dispatchedQty', 15, 4)->default(0);
    $table->decimal('receivedQty', 15, 4)->default(0);
    $table->decimal('varianceQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Batch/Lot
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->date('expiryDate')->nullable();
    
    $table->enum('status', [
        'pending',
        'dispatched',
        'in_transit',
        'received',
        'short_received',
        'cancelled'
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
        Schema::dropIfExists('stock_transfer_items');
    }
};
