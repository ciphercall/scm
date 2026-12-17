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
        Schema::create('qc_parameters', function (Blueprint $table) {
            $table->id();
            $table->string('parameterCode')->unique();
            $table->string('parameterName');
            $table->string('parameterNameBn')->nullable();
            $table->foreignId('categoryId')->nullable()->constrained('categories');
            $table->foreignId('productId')->nullable()->constrained('products');
            $table->enum('dataType', ['boolean', 'numeric', 'text', 'select', 'range']);
            $table->json('options')->nullable();
            $table->decimal('minValue', 15, 4)->nullable();
            $table->decimal('maxValue', 15, 4)->nullable();
            $table->string('unit')->nullable();
            $table->decimal('tolerance', 5, 2)->nullable();
            $table->boolean('isMandatory')->default(true);
            $table->boolean('failOnOutOfRange')->default(true);
            $table->integer('displayOrder')->default(0);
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
        Schema::dropIfExists('qc_parameters');
    }
};
