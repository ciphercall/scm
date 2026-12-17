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
        Schema::create('cycle_count_plans', function (Blueprint $table) {
    $table->id();
    $table->string('planNo')->unique();
    $table->string('name');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Scope
    $table->enum('countScope', [
        'full',              // All items
        'zone',              // Specific zone
        'category',          // Product category
        'abc_class',         // ABC classification
        'random_sample',     // Random selection
        'negative_stock',    // Items with issues
        'expiring'           // Expiring items
    ])->default('full');
    
    // Filters (based on scope)
    $table->foreignId('zoneId')->nullable()->constrained('zones');  // If zone-based
    $table->foreignId('categoryId')->nullable()->constrained('categories');
    $table->string('abcClass')->nullable();  // A, B, or C
    $table->integer('sampleSize')->nullable();  // For random
    $table->integer('expiryDays')->nullable();  // For expiring items
    
    // Schedule
    $table->enum('frequency', [
        'daily',
        'weekly',
        'monthly',
        'quarterly',
        'yearly',
        'one_time'
    ])->default('one_time');
    
    $table->date('scheduledDate');
    $table->date('startDate')->nullable();
    $table->date('endDate')->nullable();
    $table->time('preferredTime')->nullable();
    
    // Assignment
    $table->foreignId('assignedTo')->nullable()->constrained('users');
    $table->json('countTeam')->nullable();  // Multiple users
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->integer('countedItems')->default(0);
    $table->integer('varianceItems')->default(0);
    $table->decimal('varianceValue', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'scheduled',
        'in_progress',
        'completed',
        'approved',
        'cancelled'
    ])->default('draft');
    
    $table->text('instructions')->nullable();
    $table->text('remarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'sectorId']);
    $table->index('scheduledDate');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('cycle_count_plans');
    }
};
