<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('companyId')->constrained('companies');
            $table->string('vehicleNo');
            $table->string('vehicleType')->nullable();
            $table->string('make')->nullable();
            $table->string('model')->nullable();
            $table->string('registrationNo')->nullable();
            $table->string('driverName')->nullable();
            $table->string('driverPhone')->nullable();
            $table->string('status', 20)->default('active');
            $table->foreignId('sectorId')->nullable()->constrained('sectors')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['companyId', 'vehicleNo']);
            $table->index(['companyId', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicles');
    }
};
