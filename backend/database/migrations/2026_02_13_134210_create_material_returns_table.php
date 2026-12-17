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
        Schema::create('material_returns', function (Blueprint $table) {
    $table->id();
    $table->string('returnNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Original Issue Reference
    $table->foreignId('issueId')->nullable()->constrained('material_issues');
    
    // Returner
    $table->foreignId('departmentId')->nullable()->constrained('sectors');
    $table->foreignId('sbuId')->nullable()->constrained('sbus');
    $table->foreignId('projectId')->nullable()->constrained('projects');
    $table->foreignId('returnedBy')->constrained('users');
    
    // Dates
    $table->date('returnDate');
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Return Type
    $table->enum('returnType', [
        'excess_return',         // Unused material
        'defective_return',      // Found defective
        'project_completion',    // Project ended
        'other'
    ])->default('excess_return');
    
    $table->string('returnReason')->nullable();
    $table->text('remarks')->nullable();
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_inspection',
        'inspected',
        'accepted',
        'partially_accepted',
        'rejected',
        'completed',
        'cancelled'
    ])->default('draft');
    
    // Inspection
    $table->foreignId('inspectedBy')->nullable()->constrained('users');
    $table->timestamp('inspectedAt')->nullable();
    
    // Acceptance
    $table->foreignId('acceptedBy')->nullable()->constrained('users');
    $table->timestamp('acceptedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['sectorId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('material_returns');
    }
};
