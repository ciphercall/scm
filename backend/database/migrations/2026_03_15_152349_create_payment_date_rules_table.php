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
        Schema::create('payment_date_rules', function (Blueprint $table) {
            $table->id();
            $table->string('ruleCode')->unique();
            $table->string('ruleName');
            $table->foreignId('companyId')->constrained('companies');

            // Rule scope
            $table->foreignId('vendorId')->nullable()->constrained('vendors');
            $table->foreignId('categoryId')->nullable()->constrained('categories');
            $table->foreignId('productId')->nullable()->constrained('products');
            $table->string('productType')->nullable();

            // Base date logic
            $table->enum('baseDateType', ['grn_date', 'invoice_date', 'approval_date'])->default('grn_date');
            $table->integer('termDays')->default(0);
            $table->integer('extraDays')->default(0);
            $table->boolean('skipHolidays')->default(true);
            $table->boolean('skipWeekends')->default(true);

            // Rule control
            $table->integer('priorityOrder')->default(1); // lower number = stronger rule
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
        Schema::dropIfExists('payment_date_rules');
    }
};
