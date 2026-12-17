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
        Schema::create('credit_notes', function (Blueprint $table) {
    $table->id();
    $table->string('creditNoteNo')->unique();
    $table->foreignId('vendorId')->constrained('dealers');
    $table->foreignId('invoiceId')->nullable()->constrained('supplier_invoices');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->date('creditNoteDate');
    
    $table->enum('reason', [
        'goods_returned',
        'price_adjustment',
        'quality_issue',
        'quantity_discrepancy',
        'damaged_goods',
        'other'
    ]);
    
    $table->decimal('amount', 15, 2);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('totalAmount', 15, 2);
    $table->decimal('usedAmount', 15, 2)->default(0);
    $table->decimal('balanceAmount', 15, 2);
    
    $table->text('description')->nullable();
    $table->json('items')->nullable();  // Items for credit
    $table->json('attachments')->nullable();
    
    $table->enum('status', ['draft', 'confirmed', 'applied', 'cancelled'])->default('draft');
    
    $table->foreignId('createdBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['vendorId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('credit_notes');
    }
};
