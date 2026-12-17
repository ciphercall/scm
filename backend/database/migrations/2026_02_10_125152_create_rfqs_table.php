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
       Schema::create('rfqs', function (Blueprint $table) {
    $table->id();
    $table->string('rfqNo')->unique();
    $table->foreignId('prId')->nullable()->constrained('purchase_requisitions');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    $table->string('title');
    $table->text('description')->nullable();
    $table->date('issueDate');
    $table->date('dueDate');  // Quotation submission deadline
    $table->date('validityDate')->nullable();  // Quote validity requirement
    
    $table->decimal('estimatedTotal', 15, 2)->default(0);
    $table->string('currency')->default('BDT');
    
    $table->json('termsConditions')->nullable();
    $table->json('deliveryTerms')->nullable();
    $table->json('paymentTerms')->nullable();
    $table->json('attachments')->nullable();
    $table->text('instructions')->nullable();  // Instructions for vendors
    
    $table->enum('status', [
        'draft',
        'sent',
        'quotations_received',
        'under_evaluation',
        'evaluated',
        'po_created',
        'closed',
        'cancelled'
    ])->default('draft');
    
    $table->integer('vendorsInvited')->default(0);
    $table->integer('quotationsReceived')->default(0);
    
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('sentBy')->nullable()->constrained('users');
    $table->timestamp('sentAt')->nullable();
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index('dueDate');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('rfqs');
    }
};
