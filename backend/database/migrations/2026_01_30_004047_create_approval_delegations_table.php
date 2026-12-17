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
        Schema::create('approval_delegations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('fromUserId')->constrained('users');
            $table->foreignId('toUserId')->constrained('users');
            $table->date('startDate');
            $table->date('endDate');
            $table->text('reason')->nullable();
            $table->json('documentTypes')->nullable();
            $table->boolean('isActive')->default(true);
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();

            $table->index(['fromUserId', 'isActive']);
            $table->index(['startDate', 'endDate']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('approval_delegations');
    }
};
