<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quarantine_entries', function (Blueprint $table) {
            $table->id();
            $table->string('entryNo')->unique();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sectorId')->constrained('sectors');

            $table->date('entryDate');

            $table->enum('source', [
                'production',
                'receiving',
                'stock_check',
                'customer_return',
                'qc_failed',
                'other',
            ]);

            $table->string('sourceReference')->nullable();
            $table->string('sourceType')->nullable();
            $table->unsignedBigInteger('sourceId')->nullable();

            $table->integer('totalItems')->default(0);
            $table->decimal('totalQty', 15, 4)->default(0);
            $table->decimal('totalValue', 15, 2)->default(0);

            $table->text('reason')->nullable();
            $table->text('description')->nullable();

            $table->enum('status', [
                'draft',
                'pending_review',
                'under_review',
                'decided',
                'closed',
                'cancelled',
            ])->default('draft');

            $table->json('photos')->nullable();
            $table->json('attachments')->nullable();
            $table->text('remarks')->nullable();

            $table->foreignId('reviewedBy')->nullable()->constrained('users');
            $table->timestamp('reviewedAt')->nullable();

            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'companyId']);
            $table->index(['source', 'entryDate']);
        });

        Schema::create('quarantine_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quarantineEntryId')->constrained('quarantine_entries')->onDelete('cascade');
            $table->foreignId('productId')->constrained('products');
            $table->foreignId('stockId')->nullable()->constrained('stocks');

            $table->decimal('quantity', 15, 4);
            $table->string('uom')->nullable();
            $table->decimal('unitCost', 15, 2)->default(0);
            $table->decimal('totalCost', 15, 2)->default(0);

            $table->string('batchNo')->nullable();
            $table->string('lotNo')->nullable();
            $table->string('serialNo')->nullable();
            $table->date('expiryDate')->nullable();

            $table->enum('condition', [
                'damaged',
                'defective',
                'expired',
                'contaminated',
                'suspected',
                'other',
            ])->nullable();

            $table->enum('decision', [
                'pending',
                'repair',
                'scrap',
                'wastage',
                'return_to_stock',
            ])->default('pending');

            $table->decimal('decisionQty', 15, 4)->default(0);
            $table->text('decisionRemarks')->nullable();
            $table->foreignId('decidedBy')->nullable()->constrained('users');
            $table->timestamp('decidedAt')->nullable();

            $table->text('remarks')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quarantine_items');
        Schema::dropIfExists('quarantine_entries');
    }
};
