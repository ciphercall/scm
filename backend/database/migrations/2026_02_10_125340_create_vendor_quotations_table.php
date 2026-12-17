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
        Schema::create('vendor_quotations', function (Blueprint $table) {
    $table->id();
    $table->string('quotationNo');
    $table->string('vendorQuotationNo')->nullable();  // Vendor's own ref no
    $table->foreignId('rfqId')->constrained('rfqs');
    $table->foreignId('vendorId')->constrained('dealers');
    
    $table->date('quotationDate');
    $table->date('validUntil');
    
    // Amounts
    $table->decimal('subtotal', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('discountAmount', 15, 2)->default(0);
    $table->decimal('discountPercent', 5, 2)->default(0);
    $table->decimal('freightCharges', 15, 2)->default(0);
    $table->decimal('otherCharges', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->string('currency')->default('BDT');
    
    // Delivery & Payment
    $table->integer('deliveryDays')->nullable();
    $table->date('expectedDeliveryDate')->nullable();
    $table->string('paymentTerms')->nullable();
    $table->integer('paymentTermDays')->nullable();
    $table->string('deliveryTerms')->nullable();  // FOB, CIF, etc.
    
    // Warranty
    $table->integer('warrantyMonths')->nullable();
    $table->text('warrantyTerms')->nullable();
    
    $table->text('remarks')->nullable();
    $table->json('attachments')->nullable();
    
    $table->enum('status', [
        'draft',
        'submitted',
        'under_review',
        'shortlisted',
        'selected',
        'rejected',
        'expired'
    ])->default('draft');
    
    // Evaluation
    $table->boolean('isRecommended')->default(false);
    $table->decimal('priceScore', 5, 2)->nullable();      // 0-100
    $table->decimal('deliveryScore', 5, 2)->nullable();   // 0-100
    $table->decimal('qualityScore', 5, 2)->nullable();    // 0-100 (from vendor rating)
    $table->decimal('totalScore', 5, 2)->nullable();      // Weighted average
    $table->integer('rank')->nullable();  // Ranking among all quotes
    $table->text('evaluationRemarks')->nullable();
    
    $table->foreignId('evaluatedBy')->nullable()->constrained('users');
    $table->timestamp('evaluatedAt')->nullable();
    $table->foreignId('selectedBy')->nullable()->constrained('users');
    $table->timestamp('selectedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->unique(['rfqId', 'vendorId']);
    $table->index(['rfqId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('vendor_quotations');
    }
};
