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
        Schema::create('compliance_reports', function (Blueprint $table) {
    $table->id();
    $table->string('reportNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    
    $table->enum('reportType', [
        'inventory_accuracy',
        'cycle_count_summary',
        'variance_analysis',
        'adjustment_summary',
        'audit_trail',
        'stock_aging',
        'slow_moving',
        'dead_stock'
    ]);
    
    $table->string('title');
    $table->date('reportDate');
    $table->date('periodStart');
    $table->date('periodEnd');
    
    // Scope
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->foreignId('categoryId')->nullable()->constrained('categories');
    
    // Report Data
    $table->json('reportData');  // Actual report content
    $table->json('summary');     // Summary statistics
    $table->json('parameters');  // Report parameters used
    
    // Status
    $table->enum('status', ['draft', 'generated', 'finalized'])->default('draft');
    
    $table->foreignId('generatedBy')->constrained('users');
    $table->timestamp('generatedAt');
    $table->foreignId('finalizedBy')->nullable()->constrained('users');
    $table->timestamp('finalizedAt')->nullable();
    
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['reportType', 'reportDate']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('compliance_reports');
    }
};
