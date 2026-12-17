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
        Schema::create('product_requests', function (Blueprint $table) {
            $table->id();
            $table->string('requestNo')->unique();
            $table->enum('requestType', ['consumption', 'production', 'repair', 'capex', 'maintenance', 'other']);
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sectorId')->constrained('sectors');
            $table->foreignId('departmentId')->nullable()->constrained('departments');
            $table->foreignId('costCenterId')->nullable()->constrained('cost_centers');
            $table->foreignId('projectId')->nullable()->constrained('projects');
            $table->foreignId('sbuId')->nullable()->constrained('sbus');
            $table->enum('priority', ['low', 'medium', 'high', 'urgent'])->default('medium');
            $table->date('requiredDate');
            $table->text('reason')->nullable();
            $table->text('justification')->nullable();  // Business justification
            $table->decimal('totalAmount', 15, 2)->default(0);
            $table->decimal('budgetLimit', 15, 2)->nullable();
            $table->boolean('budgetExceeded')->default(false);
            $table->enum('status', [
                'draft', 
                'submitted', 
                'pending_sector_approval',
                'pending_procurement_approval',
                'pending_finance_approval',
                'approved', 
                'partially_fulfilled', 
                'fulfilled', 
                'rejected', 
                'cancelled'
            ])->default('draft');
            $table->json('attachments')->nullable();
            $table->text('rejectionReason')->nullable();
            
            // Fulfillment tracking
            $table->boolean('isLinkedToPr')->default(false);  // Linked to PR
            $table->boolean('isDirectIssue')->default(false);  // Direct issue from stock
            
            // Approval info
            $table->foreignId('submittedBy')->nullable()->constrained('users');
            $table->timestamp('submittedAt')->nullable();
            $table->foreignId('approvedBy')->nullable()->constrained('users');
            $table->timestamp('approvedAt')->nullable();
            $table->foreignId('rejectedBy')->nullable()->constrained('users');
            $table->timestamp('rejectedAt')->nullable();
            
            // Metadata
            $table->foreignId('createdBy')->constrained('users');
            $table->foreignId('updatedBy')->nullable()->constrained('users');
            $table->timestamps();
            $table->softDeletes();
            
            // Indexes
            $table->index(['status', 'sectorId']);
            $table->index(['requestType', 'status']);
            $table->index('requiredDate');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('product_requests');
    }
};
