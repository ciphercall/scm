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
        Schema::create('work_orders', function (Blueprint $table) {
    $table->id();
    $table->string('workOrderNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');  // Production location
    
    // BOM Reference
    $table->foreignId('bomId')->constrained('boms');
    $table->foreignId('productId')->constrained('products');  // Output product
    
    // Quantities
    $table->decimal('plannedQty', 15, 4);
    $table->decimal('completedQty', 15, 4)->default(0);
    $table->decimal('rejectedQty', 15, 4)->default(0);
    $table->decimal('scrapQty', 15, 4)->default(0);
    $table->string('uom')->nullable();
    
    // Dates
    $table->date('plannedStartDate');
    $table->date('plannedEndDate');
    $table->date('actualStartDate')->nullable();
    $table->date('actualEndDate')->nullable();
    $table->timestamp('startedAt')->nullable();
    $table->timestamp('completedAt')->nullable();
    
    // Priority
    $table->enum('priority', ['low', 'normal', 'high', 'urgent'])->default('normal');
    
    // Reference (if from sales order)
    $table->string('referenceType')->nullable();
    $table->unsignedBigInteger('referenceId')->nullable();
    
    // Cost
    $table->decimal('estimatedMaterialCost', 15, 2)->default(0);
    $table->decimal('actualMaterialCost', 15, 2)->default(0);
    $table->decimal('estimatedLaborCost', 15, 2)->default(0);
    $table->decimal('actualLaborCost', 15, 2)->default(0);
    $table->decimal('estimatedOverheadCost', 15, 2)->default(0);
    $table->decimal('actualOverheadCost', 15, 2)->default(0);
    $table->decimal('totalEstimatedCost', 15, 2)->default(0);
    $table->decimal('totalActualCost', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'released',
        'materials_allocated',
        'in_progress',
        'on_hold',
        'completed',
        'closed',
        'cancelled'
    ])->default('draft');
    
    // Assignment
    $table->foreignId('assignedTo')->nullable()->constrained('users');
    $table->foreignId('supervisorId')->nullable()->constrained('users');
    
    $table->text('instructions')->nullable();
    $table->text('remarks')->nullable();
    $table->json('attachments')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->foreignId('releasedBy')->nullable()->constrained('users');
    $table->timestamp('releasedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['bomId', 'status']);
    $table->index(['plannedStartDate', 'plannedEndDate']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('work_orders');
    }
};
