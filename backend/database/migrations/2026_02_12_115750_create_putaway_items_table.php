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
        Schema::create('putaway_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('putawayId')->constrained('putaways')->onDelete('cascade');
    $table->foreignId('grnItemId')->constrained('grn_items');
    $table->foreignId('qcInspectionId')->nullable()->constrained('qc_inspections');
    $table->foreignId('productId')->constrained('products');
    
    
    // Quantities
    $table->decimal('quantity', 15, 4);
    $table->decimal('putawayQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Lot/Batch
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->string('serialNo')->nullable();
    $table->date('expiryDate')->nullable();
    
    $table->enum('status', ['pending', 'in_progress', 'completed', 'skipped'])->default('pending');
    $table->text('remarks')->nullable();
    
    $table->timestamps();
    
    $table->index(['putawayId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('putaway_items');
    }
};
