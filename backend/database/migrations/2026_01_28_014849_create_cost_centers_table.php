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
        Schema::create('cost_centers', function (Blueprint $table) {
            $table->id();
            $table->string('costCenterCode')->unique();
            $table->string('costCenterName');
            $table->string('costCenterNameBn')->nullable();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sbuId')->nullable()->constrained('sbus');
            $table->foreignId('sectorId')->nullable()->constrained('sectors');
            $table->foreignId('departmentId')->nullable()->constrained('departments');
            $table->decimal('budget', 15, 2)->default(0);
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
        Schema::dropIfExists('cost_centers');
    }
};
