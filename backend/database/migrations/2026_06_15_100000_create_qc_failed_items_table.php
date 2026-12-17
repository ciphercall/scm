<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('qc_chunk_logs')) {
            return;
        }

        if (Schema::hasTable('qc_failed_items')) {
            return;
        }

        Schema::create('qc_failed_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('qcInspectionId')->constrained('qc_inspections');
            $table->foreignId('qcChunkLogId')->unique()->constrained('qc_chunk_logs');
            $table->foreignId('grnItemId')->nullable()->constrained('grn_items');
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sectorId')->constrained('sectors');
            $table->foreignId('vendorId')->constrained('vendors');
            $table->foreignId('poId')->constrained('purchase_orders');
            $table->foreignId('poItemId')->constrained('purchase_order_items');
            $table->foreignId('productId')->constrained('products');
            $table->decimal('failedQty', 15, 4);
            $table->decimal('returnedQty', 15, 4)->default(0);
            $table->enum('status', [
                'pending',
                'return_draft',
                'return_in_progress',
                'returned',
                'replacement_pending',
                'resolved',
            ])->default('pending');
            $table->foreignId('vendorReturnId')->nullable()->constrained('vendor_returns');
            $table->foreignId('stockId')->nullable()->constrained('stocks');
            $table->string('batchNo')->nullable();
            $table->string('lotNo')->nullable();
            $table->string('serialNo')->nullable();
            $table->date('expiryDate')->nullable();
            $table->string('uom')->nullable();
            $table->decimal('unitCost', 15, 4)->default(0);
            $table->timestamp('recordedAt')->nullable();
            $table->timestamps();

            $table->index(['status', 'companyId']);
            $table->index(['sectorId', 'status']);
            $table->index(['vendorId', 'status']);
            $table->index(['productId', 'status']);
            $table->index('recordedAt');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('qc_failed_items');
    }
};
