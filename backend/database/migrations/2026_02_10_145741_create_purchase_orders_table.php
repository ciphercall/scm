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
        Schema::create('purchase_orders', function (Blueprint $table) {
    $table->id();
    $table->string('poNo')->unique();
    
    // References
    $table->foreignId('quotationId')->nullable()->constrained('vendor_quotations');
    $table->foreignId('prId')->nullable()->constrained('purchase_requisitions');
    $table->foreignId('rfqId')->nullable()->constrained('rfqs');
    $table->foreignId('vendorId')->constrained('dealers');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');  // Delivery location
    $table->foreignId('costCenterId')->nullable()->constrained('cost_centers');
    $table->foreignId('projectId')->nullable()->constrained('projects');
    
    // Dates
    $table->date('poDate');
    $table->date('expectedDeliveryDate');
    $table->date('actualDeliveryDate')->nullable();
    $table->date('validUntil')->nullable();
    
    // Amounts
    $table->decimal('subtotal', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('discountAmount', 15, 2)->default(0);
    $table->decimal('discountPercent', 5, 2)->default(0);
    $table->decimal('freightCharges', 15, 2)->default(0);
    $table->decimal('otherCharges', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->string('currency')->default('BDT');
    $table->decimal('exchangeRate', 10, 4)->default(1);
    
    // Payment & Delivery Terms
    $table->string('paymentTerms')->nullable();
    $table->integer('paymentTermDays')->default(30);
    $table->string('deliveryTerms')->nullable();  // FOB, CIF, etc.
    $table->text('deliveryAddress')->nullable();
    $table->text('billingAddress')->nullable();
    
    // Warranty & Penalties
    $table->integer('warrantyMonths')->nullable();
    $table->text('warrantyTerms')->nullable();
    $table->decimal('penaltyRate', 5, 2)->nullable();  // Late delivery penalty %
    $table->text('penaltyTerms')->nullable();
    
    // Terms & Conditions
    $table->json('termsConditions')->nullable();
    $table->json('specialInstructions')->nullable();
    $table->json('attachments')->nullable();
    $table->text('note')->nullable();
    $table->text('internalNote')->nullable();  // Not shared with vendor
    
    // Configuration
    $table->boolean('partialDeliveryAllowed')->default(true);
    $table->boolean('requiresQc')->default(true);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'sent',
        'acknowledged',
        'in_progress',
        'partially_received',
        'fully_received',
        'invoiced',
        'closed',
        'cancelled'
    ])->default('draft');
    
    // Progress Tracking
    $table->decimal('receivedPercentage', 5, 2)->default(0);
    $table->decimal('invoicedPercentage', 5, 2)->default(0);
    $table->decimal('paidPercentage', 5, 2)->default(0);
    
    // Vendor Response
    $table->timestamp('acknowledgedAt')->nullable();
    $table->text('vendorRemarks')->nullable();
    
    // Rejection
    $table->text('rejectionReason')->nullable();
    $table->text('cancellationReason')->nullable();
    
    // Approval Info
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('updatedBy')->nullable()->constrained('users');
    $table->foreignId('submittedBy')->nullable()->constrained('users');
    $table->timestamp('submittedAt')->nullable();
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->foreignId('sentBy')->nullable()->constrained('users');
    $table->timestamp('sentAt')->nullable();
    $table->foreignId('closedBy')->nullable()->constrained('users');
    $table->timestamp('closedAt')->nullable();
    
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['vendorId', 'status']);
    $table->index('poDate');
    $table->index('expectedDeliveryDate');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('purchase_orders');
    }
};
