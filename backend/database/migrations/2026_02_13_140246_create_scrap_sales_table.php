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
        Schema::create('scrap_sales', function (Blueprint $table) {
    $table->id();
    $table->string('saleNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('disposalId')->constrained('disposals');
    $table->foreignId('buyerId')->constrained('scrap_buyers');
    
    $table->date('saleDate');
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->decimal('receivedAmount', 15, 2)->default(0);
    $table->decimal('pendingAmount', 15, 2)->default(0);
    
    $table->enum('paymentStatus', ['pending', 'partial', 'paid'])->default('pending');
    $table->enum('status', ['draft', 'confirmed', 'delivered', 'paid', 'cancelled'])->default('draft');
    
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('scrap_sales');
    }
};
