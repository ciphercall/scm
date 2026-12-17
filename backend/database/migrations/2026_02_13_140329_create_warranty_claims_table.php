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
       Schema::create('warranty_claims', function (Blueprint $table) {
    $table->id();
    $table->string('claimNo')->unique();
    $table->foreignId('warrantyId')->constrained('warranties');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->date('claimDate');
    
    // Issue Details
    $table->string('issueTitle');
    $table->text('issueDescription');
    $table->date('issueOccurredDate')->nullable();
    
    // Claim Type
    $table->enum('claimType', [
        'repair',
        'replacement',
        'refund',
        'service'
    ]);
    
    // Status
    $table->enum('status', [
        'draft',
        'submitted',
        'acknowledged',
        'in_process',
        'completed',
        'rejected',
        'cancelled'
    ])->default('draft');
    
    // Vendor Response
    $table->string('vendorTicketNo')->nullable();
    $table->date('acknowledgedDate')->nullable();
    $table->date('expectedResolutionDate')->nullable();
    $table->date('actualResolutionDate')->nullable();
    
    // Resolution
    $table->enum('resolution', [
        'repaired',
        'replaced',
        'refunded',
        'rejected',
        'pending'
    ])->nullable();
    
    $table->text('resolutionDetails')->nullable();
    $table->decimal('claimAmount', 15, 2)->default(0);
    $table->decimal('approvedAmount', 15, 2)->default(0);
    
    // Shipping (if item sent for repair)
    $table->string('shippingMethod')->nullable();
    $table->string('trackingNo')->nullable();
    $table->date('sentDate')->nullable();
    $table->date('receivedBackDate')->nullable();
    
    // Documents
    $table->json('photos')->nullable();
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    $table->text('vendorRemarks')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['warrantyId', 'status']);
    $table->index(['status', 'companyId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('warranty_claims');
    }
};
