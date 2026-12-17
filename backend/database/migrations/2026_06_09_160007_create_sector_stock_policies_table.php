<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sector_stock_policies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sectorId')->constrained('sectors');
            $table->foreignId('productId')->constrained('products');
            $table->decimal('minQty', 15, 4)->nullable();
            $table->decimal('maxQty', 15, 4)->nullable();
            $table->decimal('reorderLevel', 15, 4)->nullable();
            $table->decimal('safetyStock', 15, 4)->nullable();
            $table->boolean('isActive')->default(true);
            $table->text('remarks')->nullable();
            $table->foreignId('updatedBy')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['sectorId', 'productId'], 'sector_stock_policy_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sector_stock_policies');
    }
};
