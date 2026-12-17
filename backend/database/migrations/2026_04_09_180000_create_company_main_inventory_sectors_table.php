<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('company_main_inventory_sectors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('companyId')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('sectorId')->constrained('sectors')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['companyId', 'sectorId'], 'company_main_inventory_sector_unique');
            $table->index('companyId');
            $table->index('sectorId');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('company_main_inventory_sectors');
    }
};