<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // public function up(): void
    // {
    //     Schema::create('customers', function (Blueprint $table) {
    //         $table->id();
           
    //         $table->foreignId('company_id')->nullable();
            
    //         $table->string('name');
    //         $table->string('code')->nullable()->unique();
    //         $table->string('email')->nullable();
    //         $table->string('phone')->nullable();
    //         $table->text('address')->nullable();
    //         $table->string('city')->nullable();
    //         $table->string('state')->nullable();
    //         $table->string('country')->nullable();
    //         $table->string('postal_code')->nullable();
    //         $table->text('notes')->nullable();
            
    //         $table->boolean('is_active')->default(true);
            
    //         $table->timestamps();
    //         $table->softDeletes(); 
    //     });
    // }

    // public function down(): void
    // {
    //     Schema::dropIfExists('customers');
    // }
};