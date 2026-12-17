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
       Schema::create('disposal_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('disposalId')->constrained('disposals')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('wastageItemId')->nullable()->constrained('wastage_items');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('bookValue', 15, 2)->default(0);
    $table->decimal('recoveryValue', 15, 2)->default(0);
    
    $table->string('batchNo')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('disposal_items');
    }
};
