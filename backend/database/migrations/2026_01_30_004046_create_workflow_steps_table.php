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
        Schema::create('workflow_steps', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('workflowId');
            $table->integer('stepOrder');
            $table->string('stepName');
            $table->enum('approverType', ['role', 'user', 'department_head', 'sector_head', 'manager', 'custom']);
            $table->unsignedBigInteger('roleId')->nullable();
            $table->unsignedBigInteger('userId')->nullable();
            $table->unsignedBigInteger('departmentId')->nullable();
            $table->unsignedBigInteger('sectorId')->nullable();
            $table->unsignedBigInteger('categoryId')->nullable();
            $table->decimal('amountThreshold', 15, 2)->nullable();
            $table->decimal('amountCeiling', 15, 2)->nullable();
            $table->boolean('canSkip')->default(false);
            $table->boolean('requiresComment')->default(false);
            $table->integer('timeoutHours')->nullable();
            $table->unsignedBigInteger('escalateToUserId')->nullable();
            $table->boolean('isActive')->default(true);
            $table->timestamps();

            $table->index(['workflowId', 'stepOrder']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('workflow_steps');
    }
};
