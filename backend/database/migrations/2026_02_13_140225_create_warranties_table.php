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
        Schema::create('warranties', function (Blueprint $table) {
    $table->id();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('vendorId')->constrained('dealers');
    
    // Reference
    $table->foreignId('poId')->nullable()->constrained('purchase_orders');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    
    // Item Identification
    $table->string('serialNo')->nullable();
    $table->string('batchNo')->nullable();
    $table->string('assetTag')->nullable();  // If it's a fixed asset
    
    // Warranty Period
    $table->date('purchaseDate');
    $table->date('warrantyStartDate');
    $table->date('warrantyEndDate');
    $table->integer('warrantyMonths');
    
    // Coverage
    $table->enum('warrantyType', [
        'manufacturer',
        'vendor',
        'extended',
        'service_contract'
    ])->default('manufacturer');
    
    $table->json('coverageDetails')->nullable();  // What's covered
    $table->json('exclusions')->nullable();  // What's not covered
    $table->text('terms')->nullable();
    
    // Contact
    $table->string('vendorContact')->nullable();
    $table->string('serviceCenter')->nullable();
    $table->string('serviceCenterPhone')->nullable();
    
    // Status
    $table->enum('status', [
        'active',
        'expired',
        'voided',
        'transferred'
    ])->default('active');
    
    // Documents
    $table->json('warrantyDocuments')->nullable();
    $table->text('remarks')->nullable();
    
    // Tracking
    $table->integer('totalClaims')->default(0);
    $table->decimal('totalClaimValue', 15, 2)->default(0);
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['productId', 'status']);
    $table->index(['vendorId', 'warrantyEndDate']);
    $table->index('warrantyEndDate');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('warranties');
    }
};
