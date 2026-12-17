<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('warranty_claim_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('warrantyClaimId')->constrained('warranty_claims')->cascadeOnDelete();
            $table->foreignId('stockId')->nullable()->constrained('stocks')->nullOnDelete();
            $table->foreignId('productId')->constrained('products');
            $table->decimal('qty', 15, 4)->default(0);
            $table->string('batchNo')->nullable();
            $table->string('lotNo')->nullable();
            $table->string('serialNo')->nullable();
            $table->foreignId('holdStockId')->nullable()->constrained('stocks')->nullOnDelete();
            $table->timestamps();

            $table->index(['warrantyClaimId', 'productId']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('warranty_claim_items');
    }
};
