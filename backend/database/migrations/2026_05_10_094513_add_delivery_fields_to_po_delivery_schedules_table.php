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
        Schema::table('po_delivery_schedules', function (Blueprint $table) {
            $table->string('deliveryNoteNo')->nullable();
            $table->string('vehicleNo')->nullable();
            $table->string('driverName')->nullable();
            $table->string('driverPhone')->nullable();
            $table->foreignId('sectorId')->constrained('sectors');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('po_delivery_schedules', function (Blueprint $table) {
            $table->dropForeign(['sectorId']);
            $table->dropColumn([
                'deliveryNoteNo',
                'vehicleNo',
                'driverName',
                'driverPhone',
                'sectorId',
            ]);
        });
    }
};