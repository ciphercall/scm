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
        Schema::create('rfq_vendors', function (Blueprint $table) {
    $table->id();
    $table->foreignId('rfqId')->constrained('rfqs')->onDelete('cascade');
    $table->foreignId('vendorId')->constrained('dealers');
    
    $table->enum('status', [
        'invited',
        'sent',
        'viewed',
        'quotation_submitted',
        'declined',
        'no_response'
    ])->default('invited');
    
    $table->timestamp('invitedAt')->nullable();
    $table->timestamp('sentAt')->nullable();
    $table->timestamp('viewedAt')->nullable();
    $table->timestamp('respondedAt')->nullable();
    $table->text('declineReason')->nullable();
    
    $table->foreignId('invitedBy')->constrained('users');
    $table->timestamps();
    
    $table->unique(['rfqId', 'vendorId']);
    });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('rfq_vendors');
    }
};
