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
        Schema::create('stock_valuations', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->date('valuationDate');
    
    // Valuation Method
    $table->enum('method', ['fifo', 'lifo', 'weighted_average', 'standard', 'specific'])->default('weighted_average');
    
    // Current Values
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // FIFO/LIFO Layers (JSON for cost layers)
    $table->json('costLayers')->nullable();
    
    // Standard Costing
    $table->decimal('standardCost', 15, 2)->nullable();
    $table->decimal('variance', 15, 2)->nullable();
    
    // Period Info
    $table->date('periodStart');
    $table->date('periodEnd');
    $table->boolean('isPeriodClosed')->default(false);
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->unique(['productId', 'sectorId', 'valuationDate']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_valuations');
    }
};
