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
        Schema::create('production_plans', function (Blueprint $table) {
    $table->id();
    $table->string('planNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    
    $table->string('name');
    $table->text('description')->nullable();
    
    // Planning Period
    $table->date('startDate');
    $table->date('endDate');
    $table->enum('planType', ['weekly', 'monthly', 'quarterly', 'yearly', 'custom'])->default('monthly');
    
    // Summary
    $table->integer('totalProducts')->default(0);
    $table->decimal('totalPlannedQty', 15, 4)->default(0);
    $table->decimal('totalProducedQty', 15, 4)->default(0);
    $table->decimal('totalEstimatedCost', 15, 2)->default(0);
    
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'in_progress',
        'completed',
        'cancelled'
    ])->default('draft');
    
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
        Schema::dropIfExists('production_plans');
    }
};
