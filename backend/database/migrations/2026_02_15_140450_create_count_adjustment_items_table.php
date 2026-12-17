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
        Schema::create('count_adjustment_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('adjustmentId')->constrained('count_adjustments')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    $table->foreignId('cycleCountId')->nullable()->constrained('cycle_counts');
    
    // Quantities
    $table->decimal('systemQty', 15, 4);
    $table->decimal('actualQty', 15, 4);
    $table->decimal('adjustmentQty', 15, 4);  // actual - system
    $table->string('uom')->nullable();
    
    // Values
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('adjustmentValue', 15, 2);  // adjustmentQty * unitCost
    
    // Batch/Lot
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    
    $table->enum('adjustmentDirection', ['positive', 'negative']);
    $table->text('reason')->nullable();
    
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('count_adjustment_items');
    }
};
