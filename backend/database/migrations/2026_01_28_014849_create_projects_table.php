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
        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->string('projectCode')->unique();
            $table->string('projectName');
            $table->string('projectNameBn')->nullable();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sbuId')->nullable()->constrained('sbus');
            $table->foreignId('sectorId')->nullable()->constrained('sectors');
            $table->foreignId('costCenterId')->nullable()->constrained('cost_centers');
            $table->date('startDate')->nullable();
            $table->date('endDate')->nullable();
            $table->decimal('budget', 15, 2)->default(0);
            $table->decimal('spent', 15, 2)->default(0);
            $table->text('description')->nullable();
            $table->enum('status', ['planning', 'active', 'on_hold', 'completed', 'cancelled'])->default('planning');
            $table->foreignId('managerId')->nullable()->constrained('employees');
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
        Schema::dropIfExists('projects');
    }
};
