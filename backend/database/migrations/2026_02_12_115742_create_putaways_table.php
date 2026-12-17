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
        Schema::create('putaways', function (Blueprint $table) {
    $table->id();
    $table->string('putawayNo')->unique();
    $table->foreignId('grnId')->constrained('goods_receive_notes');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    $table->date('putawayDate');
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    
    $table->enum('status', [
        'pending',
        'in_progress',
        'completed',
        'cancelled'
    ])->default('pending');
    
    $table->text('remarks')->nullable();
    
    $table->foreignId('assignedTo')->nullable()->constrained('users');
    $table->foreignId('completedBy')->nullable()->constrained('users');
    $table->timestamp('completedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'sectorId']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('putaways');
    }
};
