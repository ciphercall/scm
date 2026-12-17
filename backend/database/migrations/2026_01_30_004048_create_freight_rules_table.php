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
        Schema::create('freight_rules', function (Blueprint $table) {
            $table->id();
            $table->string('ruleCode')->unique();
            $table->string('ruleName');
            $table->enum('chargeType', ['flat', 'percentage', 'weight_based', 'volume_based', 'per_unit']);
            $table->decimal('chargeValue', 15, 2);
            $table->decimal('minOrderValue', 15, 2)->nullable();
            $table->decimal('maxWeight', 15, 2)->nullable();
            $table->foreignId('vendorId')->nullable()->constrained('dealers');
            $table->foreignId('zoneId')->nullable()->constrained('zones');
            $table->foreignId('companyId')->nullable()->constrained('companies');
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
        Schema::dropIfExists('freight_rules');
    }
};
