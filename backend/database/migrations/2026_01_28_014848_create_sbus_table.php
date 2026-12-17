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
        Schema::create('sbus', function (Blueprint $table) {
            $table->id();
            $table->string('sbuCode')->unique();
            $table->string('sbuName');
            $table->string('sbuNameBn')->nullable();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('parentId')->nullable()->constrained('sbus');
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
        Schema::dropIfExists('sbus');
    }
};
