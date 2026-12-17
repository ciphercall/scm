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
        Schema::create('workflows', function (Blueprint $table) {
            $table->id();
            $table->string('workflowCode')->unique();
            $table->string('workflowName');
            $table->enum('documentType', [
                'product_request',
                'purchase_requisition',
                'rfq',
                'purchase_order',
                'grn',
                'qc',
                'payment',
                'transfer',
                'wastage',
                'disposal',
                'material_issue',
                'material_return',
                'stock_adjustment',
                'vendor_return',
            ]);
            $table->foreignId('companyId')->nullable()->constrained('companies');
            $table->text('description')->nullable();
            $table->boolean('isActive')->default(true);
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('workflows');
    }
};
