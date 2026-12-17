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
        Schema::create('vendor_return_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('returnId')->constrained('vendor_returns')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('grnItemId')->nullable()->constrained('grn_items');
    $table->foreignId('poItemId')->nullable()->constrained('purchase_order_items');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitPrice', 15, 2)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    $table->string('batchNo')->nullable();
    $table->string('serialNo')->nullable();
    
    $table->string('defectDescription')->nullable();
    
    $table->enum('status', [
        'pending',
        'returned',
        'credited',
        'replaced',
        'rejected'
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
        Schema::dropIfExists('vendor_return_items');
    }
};
