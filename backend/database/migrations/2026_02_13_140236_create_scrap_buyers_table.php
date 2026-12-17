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
        Schema::create('scrap_buyers', function (Blueprint $table) {
    $table->id();
    $table->string('buyerCode')->unique();
    $table->string('buyerName');
    $table->string('contactPerson')->nullable();
    $table->string('phone')->nullable();
    $table->string('email')->nullable();
    $table->text('address')->nullable();
    $table->string('tinNo')->nullable();
    $table->string('vatNo')->nullable();
    $table->json('bankDetails')->nullable();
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
        Schema::dropIfExists('scrap_buyers');
    }
};
