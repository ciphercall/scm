<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {
            $table->bigInteger('driverId')
                ->nullable()
                ->after('vehicleId');

            $table->bigInteger('mechanicId')
                ->nullable()
                ->after('driverId');

            $table->bigInteger('oddoMeter')
                ->nullable()
                ->after('mechanicId');

            $table->string('problemType')
                ->nullable()
                ->after('oddoMeter');
        });
    }

    public function down(): void
    {
        Schema::table('material_issues', function (Blueprint $table) {
            $table->dropColumn([
                'driverId',
                'mechanicId',
                'oddoMeter',
                'problemType',
            ]);
        });
    }
};