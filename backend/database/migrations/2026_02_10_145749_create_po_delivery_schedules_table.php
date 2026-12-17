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
       Schema::create('po_delivery_schedules', function (Blueprint $table) {
    $table->id();
    $table->foreignId('poId')->constrained('purchase_orders')->onDelete('cascade');
    $table->foreignId('poItemId')->nullable()->constrained('purchase_order_items');
    
    $table->integer('scheduleNo');
    $table->date('scheduledDate');
    $table->decimal('scheduledQty', 15, 4);
    $table->decimal('deliveredQty', 15, 4)->default(0);
    $table->enum('status', ['pending', 'partial', 'delivered', 'overdue'])->default('pending');
    $table->text('remarks')->nullable();
    
    $table->timestamps();
    
    $table->index(['poId', 'scheduledDate']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('po_delivery_schedules');
    }
};
