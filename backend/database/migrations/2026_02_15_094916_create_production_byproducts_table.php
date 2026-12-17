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
        Schema::create('production_byproducts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('workOrderId')->constrained('work_orders');
    $table->foreignId('productId')->constrained('products');  // Byproduct
    $table->foreignId('sectorId')->constrained('sectors');
    
    $table->date('outputDate');
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    
    $table->string('batchNo')->nullable();
    $table->decimal('estimatedValue', 15, 2)->default(0);
    
    $table->enum('disposition', [
        'stock',       // Add to inventory
        'sale',        // For sale
        'waste',       // Waste/scrap
        'recycle',     // Re-use in production
        'other'
    ])->default('stock');
    
    $table->enum('status', [
        'received',
        'disposed',
        'sold',
        'recycled'
    ])->default('received');
    
    $table->text('remarks')->nullable();
    $table->foreignId('receivedBy')->constrained('users');
    $table->timestamps();
    
    $table->index('workOrderId');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('production_byproducts');
    }
};
