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
        Schema::create('cycle_counts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('planId')->constrained('cycle_count_plans')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    
    $table->foreignId('sectorId')->constrained('sectors');
    
    // System Quantities (at count time)
    $table->decimal('systemQty', 15, 4);
    $table->decimal('systemValue', 15, 2)->default(0);
    
    // Counted Quantities
    $table->decimal('countedQty', 15, 4)->nullable();
    $table->decimal('countedValue', 15, 2)->nullable();
    
    // First Count
    $table->decimal('firstCountQty', 15, 4)->nullable();
    $table->foreignId('firstCountBy')->nullable()->constrained('users');
    $table->timestamp('firstCountAt')->nullable();
    
    // Recount (if variance)
    $table->decimal('recountQty', 15, 4)->nullable();
    $table->foreignId('recountBy')->nullable()->constrained('users');
    $table->timestamp('recountAt')->nullable();
    $table->boolean('recountRequired')->default(false);
    
    // Variance
    $table->decimal('varianceQty', 15, 4)->nullable();  // counted - system
    $table->decimal('varianceValue', 15, 2)->nullable();
    $table->decimal('variancePercent', 8, 2)->nullable();
    
    // Batch/Lot (if tracking)
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    
    // Status
    $table->enum('status', [
        'pending',
        'counted',
        'recount_required',
        'recounted',
        'variance_approved',
        'adjusted',
        'skipped'
    ])->default('pending');
    
    $table->text('remarks')->nullable();
    $table->text('varianceReason')->nullable();
    
    $table->timestamps();
    
    $table->index(['planId', 'status']);
    $table->index(['productId', 'sectorId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('cycle_counts');
    }
};
