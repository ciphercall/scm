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
        Schema::create('service_centers', function (Blueprint $table) {
    $table->id();
    $table->string('centerCode')->unique();
    $table->string('centerName');
    $table->foreignId('vendorId')->nullable()->constrained('dealers');  // If vendor-specific
    
    $table->string('contactPerson')->nullable();
    $table->string('phone')->nullable();
    $table->string('email')->nullable();
    $table->text('address')->nullable();
    $table->string('city')->nullable();
    $table->string('country')->nullable();
    
    // Service Types
    $table->json('serviceTypes')->nullable();  // ['repair', 'replacement', etc.]
    $table->json('productCategories')->nullable();  // Categories they service
    
    $table->decimal('averageTurnaround', 5, 2)->nullable();  // Days
    $table->decimal('rating', 3, 2)->default(0);  // 0-5 rating
    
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
        Schema::dropIfExists('service_centers');
    }
};
