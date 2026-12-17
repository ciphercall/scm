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
        Schema::create('boms', function (Blueprint $table) {
    $table->id();
    $table->string('bomNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    
    // Finished Product
    $table->foreignId('productId')->constrained('products');  // Output product
    $table->decimal('outputQty', 15, 4)->default(1);
    $table->string('outputUom')->nullable();
    
    $table->string('name');
    $table->text('description')->nullable();
    
    // Version Control
    $table->string('version')->default('1.0');
    $table->date('effectiveFrom');
    $table->date('effectiveTo')->nullable();
    $table->boolean('isCurrentVersion')->default(true);
    
    // Type
    $table->enum('bomType', [
        'manufacturing',
        'assembly',
        'kit',
        'phantom',  // Used only for planning
        'template'
    ])->default('manufacturing');
    
    // Routing/Process
    $table->json('routingSteps')->nullable();  // Production steps
    $table->decimal('standardHours', 8, 2)->nullable();  // Labor hours
    $table->decimal('overheadRate', 8, 2)->nullable();
    
    // Cost
    $table->decimal('materialCost', 15, 2)->default(0);  // Sum of components
    $table->decimal('laborCost', 15, 2)->default(0);
    $table->decimal('overheadCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Yield
    $table->decimal('expectedYield', 5, 2)->default(100);  // Expected % output
    $table->decimal('scrapRate', 5, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'active',
        'inactive',
        'obsolete'
    ])->default('draft');
    
    $table->text('remarks')->nullable();
    $table->json('attachments')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['productId', 'isCurrentVersion']);
    $table->index(['status', 'companyId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('boms');
    }
};
