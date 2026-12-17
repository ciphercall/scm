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
        Schema::create('sales_endpoints', function (Blueprint $table) {
            $table->id();
            $table->string('endpointCode')->nullable();
            $table->string('endpointName');
            $table->foreignId('companyId')->nullable()->constrained('companies')->onDelete('set null');
            $table->string('address')->nullable();
            $table->enum('status', ['active', 'inactive'])->default('active');
            $table->softDeletes();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales_endpoints');
    }
};
