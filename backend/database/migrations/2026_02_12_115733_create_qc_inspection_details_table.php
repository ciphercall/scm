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
        Schema::create('qc_inspection_details', function (Blueprint $table) {
    $table->id();
    $table->foreignId('inspectionId')->constrained('qc_inspections')->onDelete('cascade');
    $table->foreignId('parameterId')->constrained('qc_parameters');
    
    $table->string('parameterName');
    $table->string('unit')->nullable();
    $table->string('specification')->nullable();  // Expected value/range
    $table->string('actualValue')->nullable();    // Measured value
    $table->string('minValue')->nullable();
    $table->string('maxValue')->nullable();
    
    $table->boolean('isPassed')->nullable();
    $table->text('remarks')->nullable();
    
    $table->timestamps();
});

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('qc_inspection_details');
    }
};
