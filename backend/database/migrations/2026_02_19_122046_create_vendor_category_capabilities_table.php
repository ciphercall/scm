<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('vendor_category_capabilities', function (Blueprint $table) {
            $table->bigIncrements('id');

            $table->unsignedBigInteger('vendor_id')->index();
            $table->unsignedBigInteger('category_id')->index(); // your product_categories id
            $table->unsignedBigInteger('product_id')->nullable()->index();
            $table->string('vendor_group', 20)->nullable()->index(); 
            $table->string('capability_level', 20)->default('standard'); // standard|premium|strategic
            $table->integer('default_lead_days')->default(0);
            $table->decimal('moq', 18, 2)->default(0); //Minimum Order Quantity

            $table->timestamps();

            $table->unique(['vendor_id', 'category_id'], 'uq_vendor_cap_vendor_category');

            $table->foreign('vendor_id')->references('id')->on('vendors')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_category_capabilities');
    }
};