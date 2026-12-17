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
       Schema::create('supplier_invoices', function (Blueprint $table) {
    $table->id();
    $table->string('invoiceNo')->unique();
    $table->string('vendorInvoiceNo');  // Vendor's original invoice number
    
    // References
    $table->foreignId('vendorId')->constrained('dealers');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('poId')->nullable()->constrained('purchase_orders');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    
    // Dates
    $table->date('invoiceDate');
    $table->date('dueDate');
    $table->date('receivedDate')->nullable();
    
    // Amounts
    $table->decimal('subtotal', 15, 2)->default(0);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('vatAmount', 15, 2)->default(0);
    $table->decimal('aitAmount', 15, 2)->default(0);  // Advance Income Tax
    $table->decimal('discountAmount', 15, 2)->default(0);
    $table->decimal('freightCharges', 15, 2)->default(0);
    $table->decimal('otherCharges', 15, 2)->default(0);
    $table->decimal('grandTotal', 15, 2)->default(0);
    $table->string('currency')->default('BDT');
    $table->decimal('exchangeRate', 10, 4)->default(1);
    
    // Payment Tracking
    $table->decimal('paidAmount', 15, 2)->default(0);
    $table->decimal('balanceAmount', 15, 2)->default(0);
    $table->decimal('advanceAdjusted', 15, 2)->default(0);
    $table->decimal('creditNoteAdjusted', 15, 2)->default(0);
    $table->decimal('debitNoteAmount', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_verification',
        'verified',
        'three_way_match_pending',
        'matched',
        'mismatch',
        'pending_approval',
        'approved',
        'scheduled_for_payment',
        'partially_paid',
        'fully_paid',
        'disputed',
        'cancelled'
    ])->default('draft');
    
    // Three-Way Match Status
    $table->boolean('isPoMatched')->default(false);
    $table->boolean('isGrnMatched')->default(false);
    $table->boolean('isQtyMatched')->default(false);
    $table->boolean('isPriceMatched')->default(false);
    $table->text('matchDiscrepancies')->nullable();
    
    // Attachments
    $table->json('attachments')->nullable();
    $table->text('note')->nullable();
    
    // Accounting
    $table->string('accountCode')->nullable();
    $table->foreignId('accountId')->nullable()->constrained('accounts');
    $table->string('costCenter')->nullable();
    $table->boolean('isPosted')->default(false);
    $table->timestamp('postedAt')->nullable();
    $table->foreignId('postedBy')->nullable()->constrained('users');
    
    // Personnel
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('verifiedBy')->nullable()->constrained('users');
    $table->timestamp('verifiedAt')->nullable();
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['vendorId', 'status']);
    $table->index('dueDate');
    $table->unique(['vendorId', 'vendorInvoiceNo']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('supplier_invoices');
    }
};
