<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('production_outputs', function (Blueprint $table) {
            if (!Schema::hasColumn('production_outputs', 'status')) {
                $table->string('status')->default('posted')->after('totalCost');
            }
        });
    }

    public function down(): void
    {
        Schema::table('production_outputs', function (Blueprint $table) {
            if (Schema::hasColumn('production_outputs', 'status')) {
                $table->dropColumn('status');
            }
        });
    }
};