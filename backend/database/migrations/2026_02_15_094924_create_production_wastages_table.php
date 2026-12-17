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
        Schema::create('production_wastages', function (Blueprint $table) {
    $table->id();
    $table->foreignId('workOrderId')->constrained('work_orders');
    $table->foreignId('productId')->nullable()->constrained('products');
    
    $table->enum('wastageType', [
        'material_loss',
        'defective',
        'spillage',
        'process_loss',
        'quality_reject',
        'setup_waste',
        'trial_run',
        'other'
    ]);
    
    $table->date('wastageDate');
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('estimatedValue', 15, 2)->default(0);
    
    $table->text('reason');
    
    // Variance tracking
    $table->boolean('isExpected')->default(false);  // Within BOM scrap %
    $table->boolean('isAbnormal')->default(false);  // Unexpected loss
    
    $table->foreignId('reportedBy')->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    
    $table->index('workOrderId');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('production_wastages');
    }
};
