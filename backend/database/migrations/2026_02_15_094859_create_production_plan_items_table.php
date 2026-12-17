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
        Schema::create('production_plan_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('planId')->constrained('production_plans')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('bomId')->nullable()->constrained('boms');
    
    $table->decimal('plannedQty', 15, 4);
    $table->decimal('producedQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Scheduling
    $table->date('scheduledDate')->nullable();
    $table->integer('priority')->default(0);
    
    // Linked Work Orders
    $table->integer('workOrderCount')->default(0);
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('production_plan_items');
    }
};
