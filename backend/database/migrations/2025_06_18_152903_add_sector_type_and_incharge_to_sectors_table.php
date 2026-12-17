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

        if (!Schema::hasColumn('sectors', 'sectorType')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->string('sectorType')->after('chicksDepotCost')->nullable();
            });
        }

        if (!Schema::hasColumn('sectors', 'inchargeName')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->string('inchargeName')->after('sectorType')->nullable();
            });
        }

        if (!Schema::hasColumn('sectors', 'inchargePhone')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->string('inchargePhone')->after('inchargeName')->nullable();
            });
        }

        if (!Schema::hasColumn('sectors', 'inchargeAddress')) {
            Schema::table('sectors', function (Blueprint $table) {
                $table->string('inchargeAddress')->after('inchargePhone')->nullable();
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

        foreach (['inchargeAddress', 'inchargePhone', 'inchargeName', 'sectorType'] as $column) {
            if (Schema::hasColumn('sectors', $column)) {
                Schema::table('sectors', function (Blueprint $table) use ($column) {
                    $table->dropColumn($column);
                });
            }
        }
    }
};