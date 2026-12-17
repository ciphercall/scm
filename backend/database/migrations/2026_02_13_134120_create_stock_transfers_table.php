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
        Schema::create('stock_transfers', function (Blueprint $table) {
    $table->id();
    $table->string('transferNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    
    // From/To Locations
    $table->foreignId('fromSectorId')->constrained('sectors');
    $table->foreignId('toSectorId')->constrained('sectors');
    
    // Dates
    $table->date('transferDate');
    $table->date('expectedArrivalDate')->nullable();
    $table->date('actualArrivalDate')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Type
    $table->enum('transferType', [
        'sector_to_sector',
        // 'bin_to_bin',
        'branch_transfer'
    ])->default('sector_to_sector');
    
    $table->string('transferReason')->nullable();
    $table->text('remarks')->nullable();
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'in_transit',
        'partially_received',
        'received',
        'completed',
        'cancelled'
    ])->default('draft');
    
    // Approval
    $table->foreignId('requestedBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    // Dispatch
    $table->foreignId('dispatchedBy')->nullable()->constrained('users');
    $table->timestamp('dispatchedAt')->nullable();
    $table->string('vehicleNo')->nullable();
    $table->string('driverName')->nullable();
    
    // Receipt
    $table->foreignId('receivedBy')->nullable()->constrained('users');
    $table->timestamp('receivedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['fromSectorId', 'status']);
    $table->index(['toSectorId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_transfers');
    }
};
