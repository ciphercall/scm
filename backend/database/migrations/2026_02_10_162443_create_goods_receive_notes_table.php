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
       Schema::create('goods_receive_notes', function (Blueprint $table) {
    $table->id();
    $table->string('grnNo')->unique();
    
    // References
    $table->foreignId('poId')->constrained('purchase_orders');
    $table->foreignId('vendorId')->constrained('dealers');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Dates
    $table->date('grnDate');
    $table->date('deliveryDate');
    
    // Delivery Details
    $table->string('deliveryNoteNo')->nullable();  // Vendor's delivery note
    $table->string('vehicleNo')->nullable();
    $table->string('driverName')->nullable();
    $table->string('driverPhone')->nullable();
    $table->text('receivingRemarks')->nullable();
    
    // Quantities Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalReceivedQty', 15, 4)->default(0);
    $table->decimal('totalAcceptedQty', 15, 4)->default(0);
    $table->decimal('totalRejectedQty', 15, 4)->default(0);
    $table->decimal('totalPendingQcQty', 15, 4)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'received',
        'pending_qc',
        'qc_in_progress',
        'qc_completed',
        'putaway_pending',
        'putaway_in_progress',
        'completed',
        'cancelled'
    ])->default('draft');
    
    // Configuration
    $table->boolean('requiresQc')->default(true);
    $table->boolean('directPutaway')->default(false);
    
    // Attachments
    $table->json('attachments')->nullable();
    $table->text('note')->nullable();
    
    // Personnel
    $table->foreignId('receivedBy')->constrained('users');
    $table->foreignId('verifiedBy')->nullable()->constrained('users');
    $table->timestamp('verifiedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['poId', 'status']);
    $table->index('grnDate');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('goods_receive_notes');
    }
};
