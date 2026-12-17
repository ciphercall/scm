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
        Schema::create('vendor_returns', function (Blueprint $table) {
    $table->id();
    $table->string('returnNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('vendorId')->constrained('dealers');
    
    // Reference
    $table->foreignId('poId')->nullable()->constrained('purchase_orders');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    $table->foreignId('qcInspectionId')->nullable()->constrained('qc_inspections');
    
    $table->date('returnDate');
    
    // Return Reason
    $table->enum('returnReason', [
        'defective',
        'damaged',
        'wrong_item',
        'excess_quantity',
        'quality_issue',
        'warranty_claim',
        'other'
    ]);
    
    $table->text('description')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'pending_pickup',
        'shipped',
        'received_by_vendor',
        'credit_received',
        'replacement_received',
        'closed',
        'cancelled'
    ])->default('draft');
    
    // Resolution
    $table->enum('expectedResolution', [
        'credit_note',
        'replacement',
        'refund',
        'repair'
    ])->nullable();
    
    $table->enum('actualResolution', [
        'credit_note',
        'replacement',
        'refund',
        'repair',
        'rejected_by_vendor'
    ])->nullable();
    
    // Credit Note Link
    $table->foreignId('creditNoteId')->nullable()->constrained('credit_notes');
    
    // Shipping
    $table->string('shipmentMethod')->nullable();
    $table->string('trackingNo')->nullable();
    $table->date('shipmentDate')->nullable();
    $table->date('vendorReceivedDate')->nullable();
    
    // Attachments
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    $table->text('vendorRemarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['vendorId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('vendor_returns');
    }
};
