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
       Schema::create('repair_order_materials', function (Blueprint $table) {
            $table->id();

            // Repair order reference
            $table->foreignId('repairOrderId')
                ->constrained('repair_orders')
                ->cascadeOnDelete();

            // Optional: which repair item consumed this material
            $table->foreignId('repairOrderItemId')
                ->nullable()
                ->constrained('repair_order_items')
                ->nullOnDelete();

            // Material/product used during repair
            $table->foreignId('productId')
                ->constrained('products')
                ->restrictOnDelete();

            // Quantity information
            $table->decimal('quantity', 18, 4)->default(0);
            $table->foreignId('uomId')
                ->nullable()
                ->constrained('units')
                ->nullOnDelete();

            $table->decimal('baseQuantity', 18, 4)->default(0);
            $table->decimal('conversionFactor', 18, 6)->default(1);

            // Cost at the time of consumption
            $table->decimal('unitCost', 18, 4)->default(0);
            $table->decimal('totalCost', 18, 4)->default(0);

            // Stock traceability
            $table->string('batchNo')->nullable();
            $table->string('serialNo')->nullable();

            // Where the material came from
            $table->foreignId('sectorId')
                ->nullable()
                ->constrained('sectors')
                ->nullOnDelete();

            $table->unsignedBigInteger('stockId')->nullable()->index();

            // Purpose / audit information
            $table->string('purpose')->nullable();
            $table->text('remarks')->nullable();

            // Consumption lifecycle
            $table->string('status')->default('reserved');

            $table->unsignedBigInteger('createdBy')
                ->nullable()
                ->index();
                
            $table->timestamps();
            $table->softDeletes();

            $table->index(['repairOrderId', 'status']);
            $table->index(['repairOrderItemId']);
            $table->index(['productId']);
            $table->index(['batchNo']);
            $table->index(['serialNo']);
            $table->index(['sectorId']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('repair_order_materials');
    }
};
