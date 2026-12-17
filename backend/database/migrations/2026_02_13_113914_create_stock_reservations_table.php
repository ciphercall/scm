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
        Schema::create('stock_reservations', function (Blueprint $table) {
    $table->id();
    $table->foreignId('stockId')->constrained('stocks');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Document Reference
    $table->string('documentType');  // SalesOrder, WorkOrder, MaterialIssue
    $table->unsignedBigInteger('documentId');
    $table->string('documentNo');
    
    $table->decimal('reservedQty', 15, 4);
    $table->decimal('issuedQty', 15, 4)->default(0);
    $table->decimal('pendingQty', 15, 4);  // reservedQty - issuedQty
    
    $table->enum('status', ['active', 'partially_issued', 'fulfilled', 'cancelled'])->default('active');
    
    $table->date('requiredDate')->nullable();
    $table->text('remarks')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamp('expiresAt')->nullable();
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['documentType', 'documentId']);
    $table->index(['productId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_reservations');
    }
};
