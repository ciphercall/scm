<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_custody_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('companyId')->constrained('companies');
            $table->string('custodyType', 20);
            $table->unsignedBigInteger('custodyHolderId');
            $table->foreignId('productId')->constrained('products');
            $table->foreignId('sectorId')->constrained('sectors');
            $table->foreignId('stockId')->nullable()->constrained('stocks')->nullOnDelete();
            $table->string('batchNo')->nullable();
            $table->string('lotNo')->nullable();
            $table->string('serialNo')->nullable();
            $table->decimal('assignedQty', 15, 4)->default(0);
            $table->decimal('returnedQty', 15, 4)->default(0);
            $table->decimal('unitCost', 15, 2)->default(0);
            $table->decimal('bookValue', 15, 2)->nullable();
            $table->string('stockCondition', 20)->default('good');
            $table->string('status', 30)->default('active');
            $table->timestamp('assignedAt');
            $table->timestamp('expectedReturnAt')->nullable();
            $table->timestamp('returnedAt')->nullable();
            $table->string('sourceDocumentType')->nullable();
            $table->unsignedBigInteger('sourceDocumentId')->nullable();
            $table->foreignId('assignedBy')->constrained('users');
            $table->text('remarks')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['companyId', 'custodyType', 'custodyHolderId']);
            $table->index(['productId', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_custody_assignments');
    }
};
