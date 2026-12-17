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
        Schema::create('approval_history', function (Blueprint $table) {
            $table->id();
            $table->string('documentType');
            $table->unsignedBigInteger('documentId');
            $table->string('documentNo');
            $table->unsignedBigInteger('workflowApprovalId')->nullable();
            $table->enum('action', ['submitted', 'approved', 'rejected', 'returned', 'escalated', 'delegated', 'cancelled']);
            $table->foreignId('actionByUserId')->constrained('users');
            $table->text('comments')->nullable();
            $table->json('previousData')->nullable();
            $table->string('ipAddress')->nullable();
            $table->string('userAgent')->nullable();
            $table->timestamps();

            $table->index(['documentType', 'documentId']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('approval_history');
    }
};
