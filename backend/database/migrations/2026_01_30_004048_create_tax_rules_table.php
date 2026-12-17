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
        Schema::create('tax_rules', function (Blueprint $table) {
            $table->id();
            $table->string('taxCode')->unique();
            $table->string('taxName');
            $table->string('taxNameBn')->nullable();
            $table->enum('taxType', ['vat', 'income_tax', 'customs', 'ait', 'excise', 'other']);
            $table->decimal('rate', 5, 2);
            $table->boolean('isInclusive')->default(false);
            $table->foreignId('categoryId')->nullable()->constrained('categories');
            $table->foreignId('companyId')->nullable()->constrained('companies');
            $table->date('effectiveFrom');
            $table->date('effectiveTo')->nullable();
            $table->text('description')->nullable();
            $table->enum('status', ['active', 'inactive'])->default('active');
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
        Schema::dropIfExists('tax_rules');
    }
};
