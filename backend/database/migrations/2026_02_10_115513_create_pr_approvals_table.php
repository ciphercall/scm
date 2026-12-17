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
        Schema::create('pr_approvals', function (Blueprint $table) {
    $table->id();
    $table->foreignId('prId')->constrained('purchase_requisitions')->onDelete('cascade');
    $table->integer('stepOrder');
    $table->string('stepName');
    $table->foreignId('assignedToUserId')->constrained('users');
    $table->foreignId('actedByUserId')->nullable()->constrained('users');
    $table->enum('status', ['pending', 'approved', 'rejected', 'skipped'])->default('pending');
    $table->text('comments')->nullable();
    $table->timestamp('assignedAt');
    $table->timestamp('actedAt')->nullable();
    $table->timestamps();
    
    $table->index(['prId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('pr_approvals');
    }
};
