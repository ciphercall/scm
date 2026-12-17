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
        Schema::create('po_approvals', function (Blueprint $table) {
    $table->id();
    $table->foreignId('poId')->constrained('purchase_orders')->onDelete('cascade');
    $table->integer('stepOrder');
    $table->string('stepName');
    $table->foreignId('assignedToUserId')->constrained('users');
    $table->foreignId('actedByUserId')->nullable()->constrained('users');
    $table->enum('status', ['pending', 'approved', 'rejected', 'skipped'])->default('pending');
    $table->text('comments')->nullable();
    $table->timestamp('assignedAt');
    $table->timestamp('actedAt')->nullable();
    $table->timestamps();
    
    $table->index(['poId', 'status']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('po_approvals');
    }
};
