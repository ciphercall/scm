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
        Schema::create('disposals', function (Blueprint $table) {
    $table->id();
    $table->string('disposalNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Link to Wastage (optional)
    $table->foreignId('wastageId')->nullable()->constrained('wastages');
    
    $table->date('disposalDate');
    
    // Disposal Method
    $table->enum('disposalMethod', [
        'scrap_sale',
        'destruction',
        'donation',
        'recycling',
        'auction',
        'write_off',
        'other'
    ]);
    
    $table->text('description')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('originalValue', 15, 2)->default(0);  // Book value
    $table->decimal('recoveryValue', 15, 2)->default(0);  // Scrap sale value
    $table->decimal('lossValue', 15, 2)->default(0);      // Write-off amount
    
    // Disposal Party (if sold)
    $table->string('disposedTo')->nullable();  // Buyer/Scrap dealer
    $table->string('disposedToContact')->nullable();
    $table->string('invoiceNo')->nullable();
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'in_progress',
        'completed',
        'cancelled'
    ])->default('draft');
    
    // Attachments
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    // Completion
    $table->foreignId('completedBy')->nullable()->constrained('users');
    $table->timestamp('completedAt')->nullable();
    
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
        Schema::dropIfExists('disposals');
    }
};
