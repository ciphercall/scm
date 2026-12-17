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
        Schema::create('disposal_certificates', function (Blueprint $table) {
    $table->id();
    $table->string('certificateNo')->unique();
    $table->foreignId('disposalId')->constrained('disposals');
    
    $table->date('certificateDate');
    $table->text('certificateDetails');
    
    $table->enum('disposalMethod', ['sold', 'destroyed', 'donated', 'auctioned', 'recycled']);
    
    // Witnesses
    $table->string('witnessName')->nullable();
    $table->string('witnessDesignation')->nullable();
    $table->string('witnessSignature')->nullable();
    
    // Secondary Witness
    $table->string('witness2Name')->nullable();
    $table->string('witness2Designation')->nullable();
    $table->string('witness2Signature')->nullable();
    
    $table->json('signatures')->nullable();  // Digital signature details
    $table->json('attachments')->nullable();  // Photos, documents
    
    $table->foreignId('issuedBy')->constrained('users');
    $table->timestamps();
    
    $table->index('disposalId');
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('disposal_certificates');
    }
};
