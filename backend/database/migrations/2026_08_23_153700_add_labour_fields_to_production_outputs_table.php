<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('production_outputs', function (Blueprint $table) {
            $table->boolean('isLabourBill')->default(false)->after('totalCost');
            $table->unsignedBigInteger('labourId')->nullable()->after('isLabourBill');
            $table->decimal('labourCost', 15, 2)->default(0)->after('labourId');
        });
    }

    public function down(): void
    {
        Schema::table('production_outputs', function (Blueprint $table) {
            $table->dropColumn(['isLabourBill', 'labourId', 'labourCost']);
        });
    }
};
