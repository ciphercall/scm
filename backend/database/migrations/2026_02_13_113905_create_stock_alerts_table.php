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
        Schema::create('stock_alerts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->enum('alertType', [
        'low_stock',
        'out_of_stock',
        'overstock',
        'expiring_soon',
        'expired',
        'slow_moving',
        'dead_stock'
    ]);
    
    $table->decimal('currentQty', 15, 4);
    $table->decimal('thresholdQty', 15, 4)->nullable();  // Reorder point
    $table->decimal('reorderQty', 15, 4)->nullable();    // Suggested reorder qty
    $table->date('expiryDate')->nullable();
    $table->integer('daysToExpiry')->nullable();
    
    $table->text('message')->nullable();
    $table->enum('severity', ['low', 'medium', 'high', 'critical'])->default('medium');
    
    $table->enum('status', ['active', 'acknowledged', 'resolved', 'ignored'])->default('active');
    $table->foreignId('acknowledgedBy')->nullable()->constrained('users');
    $table->timestamp('acknowledgedAt')->nullable();
    $table->foreignId('resolvedBy')->nullable()->constrained('users');
    $table->timestamp('resolvedAt')->nullable();
    
    $table->foreignId('createdBy')->nullable()->constrained('users');
    $table->timestamps();
    
    $table->index(['alertType', 'status']);
    $table->index(['productId', 'sectorId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_alerts');
    }
};
