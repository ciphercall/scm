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
        Schema::create('material_return_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('returnId')->constrained('material_returns')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('issueItemId')->nullable()->constrained('material_issue_items');
    
    
    // Quantities
    $table->decimal('returnedQty', 15, 4);
    $table->decimal('acceptedQty', 15, 4)->default(0);
    $table->decimal('rejectedQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Condition
    $table->enum('condition', [
        'good',
        'damaged',
        'expired',
        'needs_repair'
    ])->default('good');
    
    // Batch/Lot
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    
    $table->enum('status', [
        'pending',
        'inspected',
        'accepted',
        'rejected',
        'restocked'
    ])->default('pending');
    
    $table->text('inspectionRemarks')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('material_return_items');
    }
};
