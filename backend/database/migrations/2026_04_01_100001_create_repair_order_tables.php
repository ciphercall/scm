<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('repair_orders', function (Blueprint $table) {
            $table->id();
            $table->string('repairNo')->unique();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('quarantineEntryId')->nullable()->constrained('quarantine_entries');

            $table->date('repairDate');

            $table->enum('repairType', ['internal', 'external'])->default('internal');
            $table->foreignId('repairVendorId')->nullable()->constrained('vendors');

            $table->text('description')->nullable();

            $table->integer('totalItems')->default(0);
            $table->decimal('totalQty', 15, 4)->default(0);
            $table->decimal('estimatedCost', 15, 2)->default(0);
            $table->decimal('actualCost', 15, 2)->default(0);

            $table->integer('estimatedDays')->nullable();
            $table->date('expectedCompletionDate')->nullable();
            $table->date('actualCompletionDate')->nullable();

            $table->enum('status', [
                'draft',
                'pending_approval',
                'approved',
                'in_repair',
                'completed',
                'returned_to_stock',
                'failed',
                'cancelled',
            ])->default('draft');

            $table->foreignId('returnSectorId')->nullable()->constrained('sectors');

            $table->json('attachments')->nullable();
            $table->text('remarks')->nullable();

            $table->foreignId('approvedBy')->nullable()->constrained('users');
            $table->timestamp('approvedAt')->nullable();

            $table->foreignId('completedBy')->nullable()->constrained('users');
            $table->timestamp('completedAt')->nullable();

            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'companyId']);
            $table->index('repairType');
        });

        Schema::create('repair_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('repairOrderId')->constrained('repair_orders')->onDelete('cascade');
            $table->foreignId('quarantineItemId')->nullable()->constrained('quarantine_items');
            $table->foreignId('productId')->constrained('products');

            $table->decimal('quantity', 15, 4);
            $table->string('uom')->nullable();
            $table->decimal('unitCost', 15, 2)->default(0);
            $table->decimal('estimatedRepairCost', 15, 2)->default(0);
            $table->decimal('actualRepairCost', 15, 2)->default(0);

            $table->string('batchNo')->nullable();
            $table->string('serialNo')->nullable();

            $table->enum('repairOutcome', [
                'pending',
                'repaired',
                'partially_repaired',
                'unrepairable',
            ])->default('pending');

            $table->decimal('repairedQty', 15, 4)->default(0);
            $table->decimal('failedQty', 15, 4)->default(0);

            $table->text('repairNotes')->nullable();
            $table->text('remarks')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('repair_order_items');
        Schema::dropIfExists('repair_orders');
    }
};
