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
        Schema::create('qc_inspections', function (Blueprint $table) {
    $table->id();
    $table->string('inspectionNo')->unique();
    $table->foreignId('grnId')->constrained('goods_receive_notes');
    $table->foreignId('grnItemId')->constrained('grn_items');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('qcPlanId')->nullable()->constrained('qc_plans');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Quantities
    $table->decimal('receivedQty', 15, 4);
    $table->decimal('sampleQty', 15, 4);  // Qty actually inspected
    $table->decimal('passedQty', 15, 4)->default(0);
    $table->decimal('failedQty', 15, 4)->default(0);
    $table->decimal('pendingQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Lot/Batch Info
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->date('manufactureDate')->nullable();
    $table->date('expiryDate')->nullable();
    
    // Results
    $table->json('parameterResults')->nullable();  // Individual parameter results
    $table->json('checklistResults')->nullable();  // Checklist item results
    $table->decimal('overallScore', 5, 2)->nullable();  // 0-100
    
    $table->enum('result', ['pending', 'passed', 'failed', 'partial', 'waived'])->default('pending');
    $table->text('resultSummary')->nullable();
    
    // Failure Details
    $table->text('failureReason')->nullable();
    $table->json('defectsFound')->nullable();
    $table->enum('failedItemsDisposition', [
        'return_to_vendor',
        'rework',
        'accept_as_is',
        'scrap',
        'hold'
    ])->nullable();
    
    // Attachments
    $table->json('photos')->nullable();
    $table->json('documents')->nullable();
    $table->text('remarks')->nullable();
    
    // Status
    $table->enum('status', [
        'pending',
        'in_progress',
        'completed',
        'cancelled'
    ])->default('pending');
    
    // Personnel
    $table->foreignId('assignedTo')->nullable()->constrained('users');
    $table->foreignId('inspectedBy')->nullable()->constrained('users');
    $table->timestamp('inspectedAt')->nullable();
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'grnId']);
    $table->index(['result', 'companyId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('qc_inspections');
    }
};
