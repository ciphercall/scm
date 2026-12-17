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
        Schema::create('count_adjustments', function (Blueprint $table) {
    $table->id();
    $table->string('adjustmentNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Source
    $table->foreignId('cycleCountId')->nullable()->constrained('cycle_counts');
    $table->foreignId('planId')->nullable()->constrained('cycle_count_plans');
    
    $table->date('adjustmentDate');
    
    // Type
    $table->enum('adjustmentType', [
        'cycle_count',
        'physical_count',
        'correction',
        'write_off',
        'found_stock',
        'system_error'
    ])->default('cycle_count');
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalPositiveAdj', 15, 2)->default(0);  // Gain
    $table->decimal('totalNegativeAdj', 15, 2)->default(0);  // Loss
    $table->decimal('netAdjustment', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'posted',
        'cancelled'
    ])->default('draft');
    
    $table->text('reason')->nullable();
    $table->text('remarks')->nullable();
    $table->json('attachments')->nullable();
    
    // Accounting
    $table->boolean('isPosted')->default(false);
    $table->timestamp('postedAt')->nullable();
    $table->foreignId('postedBy')->nullable()->constrained('users');
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('count_adjustments');
    }
};
