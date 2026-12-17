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
        Schema::create('quotation_comparisons', function (Blueprint $table) {
    $table->id();
    $table->string('comparisonNo')->unique();
    $table->foreignId('rfqId')->constrained('rfqs');
    
    $table->date('comparisonDate');
    $table->json('comparisonData')->nullable();  // Snapshot of comparison
    $table->json('evaluationCriteria')->nullable();  // Weightages
    
    $table->foreignId('recommendedQuotationId')->nullable()->constrained('vendor_quotations');
    $table->text('recommendationReason')->nullable();
    
    $table->enum('status', ['draft', 'completed', 'approved'])->default('draft');
    
    $table->foreignId('preparedBy')->constrained('users');
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->timestamps();
    $table->softDeletes();
});
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('quotation_comparisons');
    }
};
