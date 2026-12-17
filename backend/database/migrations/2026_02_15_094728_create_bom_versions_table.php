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
        Schema::create('bom_versions', function (Blueprint $table) {
    $table->id();
    $table->foreignId('bomId')->constrained('boms');
    $table->string('version');
    $table->date('effectiveFrom');
    $table->date('effectiveTo')->nullable();
    
    $table->json('snapshot');  // Complete BOM data at this version
    
    $table->string('changeReason')->nullable();
    $table->text('changeDescription')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->unique(['bomId', 'version']);
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('bom_versions');
    }
};
