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
        Schema::create('qc_plans', function (Blueprint $table) {
    $table->id();
    $table->string('planNo')->unique();
    $table->string('name');
    $table->foreignId('companyId')->constrained('companies');
    
    // Scope
    $table->enum('scope', ['product', 'category', 'vendor', 'global'])->default('product');
    $table->foreignId('productId')->nullable()->constrained('products');
    $table->foreignId('categoryId')->nullable()->constrained('categories');
    $table->foreignId('vendorId')->nullable()->constrained('dealers');
    
    // Sampling
    $table->enum('samplingMethod', [
        'all',              // Inspect all
        'percentage',       // % of received qty
        'fixed',            // Fixed sample size
        'aql',              // Acceptable Quality Level
        'skip_lot'          // Skip certain lots
    ])->default('all');
    $table->decimal('samplingValue', 8, 2)->nullable();  // % or fixed number
    $table->string('aqlLevel')->nullable();  // Level I, II, III
    
    // Parameters
    $table->json('parameters')->nullable();  // QC parameters from qc_parameters
    $table->json('checklist')->nullable();   // Additional checklist items
    
    // Acceptance Criteria
    $table->decimal('acceptanceRate', 5, 2)->default(100);  // Min % to pass
    $table->boolean('strictMode')->default(false);  // All params must pass
    
    $table->boolean('isActive')->default(true);
    $table->text('instructions')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['scope', 'isActive']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('qc_plans');
    }
};
