<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Backfill: if multiple main-inventory sector mappings exist per company,
        // keep the lowest id (stable) and delete the rest.
        $companyIds = DB::table('company_main_inventory_sectors')
            ->select('companyId')
            ->groupBy('companyId')
            ->havingRaw('COUNT(*) > 1')
            ->pluck('companyId');

        foreach ($companyIds as $companyId) {
            $keepId = DB::table('company_main_inventory_sectors')
                ->where('companyId', $companyId)
                ->orderBy('id')
                ->value('id');

            if ($keepId) {
                DB::table('company_main_inventory_sectors')
                    ->where('companyId', $companyId)
                    ->where('id', '!=', $keepId)
                    ->delete();
            }
        }

        Schema::table('company_main_inventory_sectors', function (Blueprint $table) {
            // Enforce: at most one row per company
            $table->unique('companyId', 'company_main_inventory_single_per_company');
        });
    }

    public function down(): void
    {
        Schema::table('company_main_inventory_sectors', function (Blueprint $table) {
            $table->dropUnique('company_main_inventory_single_per_company');
        });
    }
};

