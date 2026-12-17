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
        Schema::create('wastage_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('wastageId')->constrained('wastages')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Batch/Lot
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->date('expiryDate')->nullable();
    
    $table->enum('condition', [
        'expired',
        'damaged',
        'spoiled',
        'obsolete'
    ])->nullable();
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('wastage_items');
    }
};
