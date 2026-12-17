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
        Schema::create('wastages', function (Blueprint $table) {
    $table->id();
    $table->string('wastageNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    $table->date('wastageDate');
    
    // Type & Reason
    $table->enum('wastageType', [
        'expired',
        'damaged',
        'spoilage',
        'obsolete',
        'production_waste',
        'handling_damage',
        'natural_loss',
        'other'
    ]);
    
    $table->string('reason')->nullable();
    $table->text('description')->nullable();
    
    // Reference (optional - if from production, QC, etc.)
    $table->string('referenceType')->nullable();
    $table->unsignedBigInteger('referenceId')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Accountability
    $table->foreignId('responsibleUserId')->nullable()->constrained('users');
    $table->foreignId('departmentId')->nullable()->constrained('sectors');
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'pending_disposal',
        'disposed',
        'cancelled'
    ])->default('draft');
    
    // Attachments
    $table->json('photos')->nullable();
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['wastageType', 'wastageDate']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('wastages');
    }
};
