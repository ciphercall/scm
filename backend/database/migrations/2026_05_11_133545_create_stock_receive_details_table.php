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
        Schema::create('stock_receive_details', function (Blueprint $table) {

            $table->id();

            // Relation
            $table->foreignId('receiveId')
                ->constrained('stock_receives')
                ->onDelete('cascade');

            $table->foreignId('productId')
                ->constrained('products');

            // Qty
            $table->decimal('transferQty', 15, 4)
                ->default(0);

            $table->decimal('deviationQty', 15, 4)
                ->default(0);

            $table->decimal('receiveQty', 15, 4)
                ->default(0);

            // Unit
            $table->foreignId('unitId')
                ->nullable()
                ->constrained('units');

            // Product Info
            $table->date('expiredDate')->nullable();

            $table->string('batchNo')->nullable();

            $table->string('lotNo')->nullable();

            $table->text('note')->nullable();

            // Cost
            $table->decimal('unitCost', 15, 2)
                ->default(0);

            $table->decimal('totalCost', 15, 2)
                ->default(0);

            // Status
            $table->enum('status', [
                'pending',
                'received',
                'damaged',
                'returned'
            ])->default('pending');

            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_receive_details');
    }
};