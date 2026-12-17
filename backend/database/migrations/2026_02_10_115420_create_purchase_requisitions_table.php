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
               Schema::create('purchase_requisitions', function (Blueprint $table) {
    $table->id();
    $table->string('prNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->foreignId('departmentId')->nullable()->constrained('departments');
    $table->foreignId('costCenterId')->nullable()->constrained('cost_centers');
    $table->foreignId('projectId')->nullable()->constrained('projects');
    $table->foreignId('sbuId')->nullable()->constrained('sbus');
    
    // PR Type & Priority
    $table->enum('prType', ['standard', 'urgent', 'blanket', 'contract'])->default('standard');
    $table->enum('priority', ['low', 'medium', 'high', 'urgent'])->default('medium');
    
    // Dates
    $table->date('prDate');
    $table->date('requiredDate');
    $table->date('validUntil')->nullable();  // For blanket/contract PRs
    
    // Amounts
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->string('currency')->default('BDT');
    
    // Description
    $table->string('title')->nullable();
    $table->text('justification')->nullable();
    $table->text('termsConditions')->nullable();
    $table->json('attachments')->nullable();
    $table->text('note')->nullable();
    
    // Status
    $table->enum('status', [
        'draft',
        'submitted',
        'pending_approval',
        'approved',
        'rfq_created',
        'po_created',
        'partially_ordered',
        'fully_ordered',
        'closed',
        'rejected',
        'cancelled'
    ])->default('draft');
    
    // Rejection
    $table->text('rejectionReason')->nullable();
    
    // Source Tracking
    $table->boolean('isFromRequests')->default(false);  // Created from product requests
    $table->integer('linkedRequestsCount')->default(0);
    
    // Progress Tracking
    $table->decimal('orderedPercentage', 5, 2)->default(0);
    
    // Approval Info
    $table->foreignId('submittedBy')->nullable()->constrained('users');
    $table->timestamp('submittedAt')->nullable();
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->foreignId('rejectedBy')->nullable()->constrained('users');
    $table->timestamp('rejectedAt')->nullable();
    $table->timestamp('closedAt')->nullable();
    
    // Metadata
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('updatedBy')->nullable()->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    // Indexes
    $table->index(['status', 'companyId']);
    $table->index('prDate');
    $table->index('requiredDate');
    });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchase_requisitions');
    }
};
