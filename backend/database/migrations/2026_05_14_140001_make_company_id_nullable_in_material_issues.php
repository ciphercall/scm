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
        // Make companyId nullable so it can be derived from sector
        Schema::table('material_issues', function (Blueprint $table) {
            $table->foreignId('companyId')->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Revert companyId to required
        // Note: This will fail if there are null values, so we need to set a default first
        DB::statement('UPDATE material_issues SET "companyId" = (SELECT "companyId" FROM sectors WHERE sectors.id = material_issues."sectorId") WHERE "companyId" IS NULL');
        
        Schema::table('material_issues', function (Blueprint $table) {
            $table->foreignId('companyId')->nullable(false)->change();
        });
    }
};