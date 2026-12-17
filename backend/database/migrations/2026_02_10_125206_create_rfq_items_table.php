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
       Schema::create('rfq_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('rfqId')->constrained('rfqs')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('prItemId')->nullable()->constrained('purchase_requisition_items');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('estimatedPrice', 15, 2)->nullable();
    $table->decimal('estimatedAmount', 15, 2)->default(0);
    
    $table->text('specifications')->nullable();
    $table->text('remarks')->nullable();
    
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('rfq_items');
    }
};
