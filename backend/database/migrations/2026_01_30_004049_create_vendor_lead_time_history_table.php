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
        Schema::create('vendor_lead_time_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vendorId')->constrained('dealers');
            $table->unsignedBigInteger('poId');
            $table->foreignId('productId')->nullable()->constrained('products');
            $table->date('orderDate');
            $table->date('expectedDate');
            $table->date('actualDeliveryDate')->nullable();
            $table->integer('expectedLeadDays');
            $table->integer('actualLeadDays')->nullable();
            $table->integer('varianceDays')->nullable();
            $table->text('remarks')->nullable();
            $table->foreignId('createdBy')->nullable()->constrained('users');
            $table->timestamps();

            $table->index(['vendorId', 'orderDate']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('vendor_lead_time_history');
    }
};
