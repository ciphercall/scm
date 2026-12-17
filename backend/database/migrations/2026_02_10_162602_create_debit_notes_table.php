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
        Schema::create('debit_notes', function (Blueprint $table) {
    $table->id();
    $table->string('debitNoteNo')->unique();
    $table->foreignId('vendorId')->constrained('dealers');
    $table->foreignId('invoiceId')->nullable()->constrained('supplier_invoices');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->date('debitNoteDate');
    
    $table->enum('reason', [
        'additional_charges',
        'price_increase',
        'freight_charges',
        'penalty',
        'other'
    ]);
    
    $table->decimal('amount', 15, 2);
    $table->decimal('taxAmount', 15, 2)->default(0);
    $table->decimal('totalAmount', 15, 2);
    $table->decimal('paidAmount', 15, 2)->default(0);
    $table->decimal('balanceAmount', 15, 2);
    
    $table->text('description')->nullable();
    $table->json('attachments')->nullable();
    
    $table->enum('status', ['draft', 'confirmed', 'invoiced', 'cancelled'])->default('draft');
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('debit_notes');
    }
};
