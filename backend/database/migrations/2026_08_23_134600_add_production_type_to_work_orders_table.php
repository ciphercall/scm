<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('work_orders')) {
            return;
        }

        Schema::table('work_orders', function (Blueprint $table) {
            if (! Schema::hasColumn('work_orders', 'productionType')) {
                $table->string('productionType')->nullable()->after('priority');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('work_orders') || ! Schema::hasColumn('work_orders', 'productionType')) {
            return;
        }

        Schema::table('work_orders', function (Blueprint $table) {
            $table->dropColumn('productionType');
        });
    }
};
