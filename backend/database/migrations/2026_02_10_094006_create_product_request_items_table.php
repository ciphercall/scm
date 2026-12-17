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
        Schema::create('product_request_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('requestId')->constrained('product_requests')->onDelete('cascade');
            $table->foreignId('productId')->constrained('products');
            $table->decimal('requestedQty', 15, 4);
            $table->decimal('approvedQty', 15, 4)->nullable();
            $table->decimal('issuedQty', 15, 4)->default(0);
            $table->decimal('pendingQty', 15, 4)->default(0);  // Calculated: approvedQty - issuedQty
            $table->string('unit')->nullable();  // UOM
            $table->decimal('estimatedUnitPrice', 15, 2)->nullable();
            $table->decimal('estimatedAmount', 15, 2)->default(0);
            $table->text('specifications')->nullable();  // Special specs/requirements
            $table->text('remarks')->nullable();
            $table->enum('status', [
                'pending', 
                'approved', 
                'partially_issued', 
                'issued', 
                'rejected',
                'cancelled'
            ])->default('pending');
            $table->text('rejectionReason')->nullable();
            
            // Source tracking
            $table->enum('fulfillmentSource', ['stock', 'purchase', 'pending'])->default('pending');
            $table->foreignId('issueId')->nullable();  // Link to material_issues when issued
            $table->foreignId('prItemId')->nullable();  // Link to PR item when converted
            
            $table->timestamps();
            
            $table->index(['requestId', 'status']);
        });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('product_request_items');
    }
};
