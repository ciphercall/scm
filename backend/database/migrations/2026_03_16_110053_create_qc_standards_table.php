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
        if (Schema::hasTable('qc_standards')) {
            return;
        }

        Schema::create('qc_standards', function (Blueprint $table) {
            $table->id();
            $table->string('standardCode')->unique();
            $table->string('standardName');
            $table->foreignId('companyId')->constrained('companies');

            $table->foreignId('productId')->nullable()->constrained('products');
            $table->foreignId('categoryId')->nullable()->constrained('categories');
            $table->foreignId('vendorId')->nullable()->constrained('vendors');
            $table->foreignId('qcPlanId')->nullable()->constrained('qc_plans');

            $table->boolean('isActive')->default(true);
            $table->text('description')->nullable();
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
        Schema::dropIfExists('qc_standards');
    }
};
