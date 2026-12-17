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
        Schema::create('workflow_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workflowId')->constrained('workflows');
            $table->foreignId('workflowStepId')->constrained('workflow_steps');
            $table->string('documentType');
            $table->unsignedBigInteger('documentId');
            $table->string('documentNo');
            $table->integer('stepOrder');
            $table->enum('status', ['pending', 'approved', 'rejected', 'skipped', 'escalated', 'delegated']);
            $table->foreignId('assignedToUserId')->constrained('users');
            $table->foreignId('actedByUserId')->nullable()->constrained('users');
            $table->text('comments')->nullable();
            $table->timestamp('assignedAt');
            $table->timestamp('actedAt')->nullable();
            $table->timestamp('dueAt')->nullable();
            $table->foreignId('delegatedFromUserId')->nullable()->constrained('users');
            $table->timestamps();

            $table->index(['documentType', 'documentId']);
            $table->index(['assignedToUserId', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('workflow_approvals');
    }
};
