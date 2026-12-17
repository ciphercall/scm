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
        Schema::create('write_offs', function (Blueprint $table) {
    $table->id();
    $table->string('writeOffNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    
    $table->enum('writeOffType', ['product', 'asset', 'inventory_adjustment']);
    
    // Link to source
    $table->foreignId('disposalId')->nullable()->constrained('disposals');
    $table->foreignId('wastageId')->nullable()->constrained('wastages');
    $table->foreignId('productId')->nullable()->constrained('products');
    
    $table->date('writeOffDate');
    
    // Values
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('bookValue', 15, 2)->default(0);
    $table->decimal('recoveredValue', 15, 2)->default(0);
    $table->decimal('writeOffAmount', 15, 2)->default(0);
    
    $table->text('reason');
    
    // Accounting
    $table->foreignId('journalEntryId')->nullable();  // Link to accounting entry
    $table->boolean('isPosted')->default(false);
    
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'posted', 'cancelled'])->default('draft');
    
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->text('remarks')->nullable();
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
        Schema::dropIfExists('write_offs');
    }
};
