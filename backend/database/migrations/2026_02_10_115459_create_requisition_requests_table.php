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
        Schema::create('requisition_requests', function (Blueprint $table) {
    $table->id();
    $table->foreignId('prId')->constrained('purchase_requisitions')->onDelete('cascade');
    $table->foreignId('requestId')->constrained('product_requests');
    $table->timestamps();
    
    $table->unique(['prId', 'requestId']);
});
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('requisition_requests');
    }
};
