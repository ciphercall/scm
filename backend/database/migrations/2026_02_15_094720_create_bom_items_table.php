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
        Schema::create('bom_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('bomId')->constrained('boms')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');  // Component/raw material
    
    $table->decimal('quantity', 15, 4);  // Qty needed per output unit
    $table->string('uom')->nullable();
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Wastage/Scrap
    $table->decimal('scrapPercent', 5, 2)->default(0);
    $table->decimal('quantityWithScrap', 15, 4)->default(0);  // qty * (1 + scrap%)
    
    // Options
    $table->boolean('isOptional')->default(false);
    $table->boolean('isPhantom')->default(false);  // Sub-assembly
    $table->foreignId('phantomBomId')->nullable()->constrained('boms');  // If component has its own BOM
    
    // Sequence
    $table->integer('sequence')->default(0);
    $table->string('operationStep')->nullable();  // Which step in routing
    
    // Substitutes
    $table->boolean('hasSubstitute')->default(false);
    $table->foreignId('substituteProductId')->nullable()->constrained('products');
    
    $table->text('remarks')->nullable();
    $table->timestamps();
    
    $table->index(['bomId', 'sequence']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('bom_items');
    }
};
