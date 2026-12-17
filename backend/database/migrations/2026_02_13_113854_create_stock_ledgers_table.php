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
        Schema::create('stock_ledgers', function (Blueprint $table) {
    $table->id();
    $table->string('referenceNo');  // Document number (GRN, Issue, Transfer, etc.)
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    
    // Transaction Info
    $table->date('transactionDate');
    $table->enum('transactionType', [
        'receive',          // GRN
        'issue',            // Material Issue
        'transfer_in',      // Stock Transfer In
        'transfer_out',     // Stock Transfer Out
        'return_in',        // Return from department
        'return_out',       // Return to vendor
        'adjustment_in',    // Positive adjustment
        'adjustment_out',   // Negative adjustment
        'production_in',    // Production output
        'production_out',   // Raw material consumption
        'wastage',          // Wastage/scrap
        'opening',          // Opening balance
        'disposal',         // Disposal
        'reserved',         // Reservation
        'unreserved'        // Release reservation
    ]);
    
    // Document Reference
    $table->string('documentType')->nullable();  // GRN, Issue, Transfer, etc.
    $table->unsignedBigInteger('documentId')->nullable();
    
    // Quantities
    $table->decimal('inQty', 15, 4)->default(0);
    $table->decimal('outQty', 15, 4)->default(0);
    $table->decimal('balanceQty', 15, 4);  // Running balance
    $table->string('uom')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    $table->decimal('balanceValue', 15, 2)->default(0);
    
    // Lot/Batch
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    
    // Related Entities
    $table->foreignId('vendorId')->nullable();
    $table->foreignId('customerId')->nullable();
    $table->foreignId('departmentId')->nullable()->constrained('sectors');
    $table->foreignId('projectId')->nullable();
    
    $table->text('remarks')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->index(['productId', 'transactionDate']);
    $table->index(['sectorId', 'transactionDate']);
    $table->index(['transactionType', 'transactionDate']);
    $table->index('referenceNo');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_ledgers');
    }
};
