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
        Schema::create('production_outputs', function (Blueprint $table) {
    $table->id();
    $table->string('outputNo')->unique();
    $table->foreignId('workOrderId')->constrained('work_orders');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    $table->foreignId('productId')->constrained('products');
    $table->date('outputDate');
    $table->timestamp('outputTime')->nullable();
    
    // Quantities
    $table->decimal('quantity', 15, 4);
    $table->decimal('goodQty', 15, 4)->default(0);
    $table->decimal('rejectQty', 15, 4)->default(0);
    $table->decimal('reworkQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Lot/Batch for output
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->date('manufactureDate')->nullable();
    $table->date('expiryDate')->nullable();
    
    // Storage Location
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // QC
    $table->boolean('requiresQc')->default(true);
    $table->enum('qcStatus', ['pending', 'passed', 'failed', 'partial'])->nullable();
    $table->foreignId('qcInspectionId')->nullable()->constrained('qc_inspections');
    
    $table->text('remarks')->nullable();
    
    $table->foreignId('producedBy')->constrained('users');
    $table->foreignId('verifiedBy')->nullable()->constrained('users');
    $table->timestamp('verifiedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['workOrderId', 'outputDate']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('production_outputs');
    }
};
