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
       Schema::create('material_issues', function (Blueprint $table) {
    $table->id();
    $table->string('issueNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Requestor
    $table->foreignId('departmentId')->nullable()->constrained('sectors');
    $table->foreignId('sbuId')->nullable()->constrained('sbus');
    $table->foreignId('costCenterId')->nullable()->constrained('cost_centers');
    $table->foreignId('projectId')->nullable()->constrained('projects');
    $table->foreignId('requestedBy')->constrained('users');
    
    // Reference
    $table->foreignId('requestId')->nullable()->constrained('product_requests');
    $table->foreignId('workOrderId')->nullable();  // Will be constrained after BOM batch
    
    // Dates
    $table->date('issueDate');
    $table->date('requiredDate')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Issue Type
    $table->enum('issueType', [
        'department_issue',
        'project_issue',
        'production_issue',
        'maintenance_issue',
        'other'
    ])->default('department_issue');
    
    $table->string('purpose')->nullable();
    $table->text('remarks')->nullable();
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'partially_issued',
        'issued',
        'completed',
        'cancelled'
    ])->default('draft');
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    // Issue
    $table->foreignId('issuedBy')->nullable()->constrained('users');
    $table->timestamp('issuedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['departmentId', 'status']);
    $table->index(['sectorId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('material_issues');
    }
};
