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
       Schema::create('warranty_replacements', function (Blueprint $table) {
    $table->id();
    $table->string('replacementNo')->unique();
    $table->foreignId('warrantyClaimId')->constrained('warranty_claims');
    $table->foreignId('warrantyId')->constrained('warranties');
    $table->foreignId('companyId')->constrained('companies');
    
    // Original Item
    $table->foreignId('originalProductId')->constrained('products');
    $table->string('originalSerialNo')->nullable();
    $table->string('originalBatchNo')->nullable();
    
    // Replacement Item
    $table->foreignId('replacementProductId')->constrained('products');
    $table->string('replacementSerialNo')->nullable();
    $table->string('replacementBatchNo')->nullable();
    
    $table->date('replacementDate');
    
    // New Warranty (if applicable)
    $table->boolean('hasNewWarranty')->default(false);
    $table->foreignId('newWarrantyId')->nullable()->constrained('warranties');
    
    $table->enum('status', [
        'pending',
        'shipped_to_vendor',
        'received_replacement',
        'completed'
    ])->default('pending');
    
    $table->text('remarks')->nullable();
    $table->foreignId('processedBy')->nullable()->constrained('users');
    $table->timestamps();
    
    $table->index('warrantyClaimId');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('warranty_replacements');
    }
};
