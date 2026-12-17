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
        if (!Schema::hasTable('sectors')) {
            return;
        }

        if (!Schema::hasColumn('sectors', 'feedDepotCost')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->decimal('feedDepotCost', 12, 2)->after('salesPointName')->nullable();
            });
        }

        if (!Schema::hasColumn('sectors', 'chicksDepotCost')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->decimal('chicksDepotCost', 12, 2)->after('feedDepotCost')->nullable();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('sectors')) {
            return;
        }

        if (Schema::hasColumn('sectors', 'chicksDepotCost')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->dropColumn('chicksDepotCost');
            });
        }

        if (Schema::hasColumn('sectors', 'feedDepotCost')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->dropColumn('feedDepotCost');
            });
        }
    }
};