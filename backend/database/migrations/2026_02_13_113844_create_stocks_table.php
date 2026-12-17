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
        Schema::create('stocks', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    
    // Quantities
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('reservedQty', 15, 4)->default(0);  // Allocated for orders
    $table->decimal('availableQty', 15, 4)->default(0);  // quantity - reservedQty
    $table->decimal('inTransitQty', 15, 4)->default(0);  // In transfer
    $table->decimal('onOrderQty', 15, 4)->default(0);  // Pending POs
    $table->string('uom')->nullable();
    
    // Lot/Batch Tracking
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->string('serialNo')->nullable();
    $table->date('manufactureDate')->nullable();
    $table->date('expiryDate')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'available',
        'reserved',
        'quarantine',
        'damaged',
        'expired',
        'in_qc'
    ])->default('available');
    
    // Last Activity
    $table->timestamp('lastMovementAt')->nullable();
    $table->string('lastMovementType')->nullable();
    
    $table->timestamps();
    $table->softDeletes();
    
    // Unique constraint for bin-level tracking
    $table->unique(['productId', 'sectorId', 'batchNo', 'lotNo'], 'unique_stock_location');
    $table->index(['productId', 'sectorId', 'status']);
    $table->index('expiryDate');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stocks');
    }
};
