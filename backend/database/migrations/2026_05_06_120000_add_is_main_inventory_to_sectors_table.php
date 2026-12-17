<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sectors', function (Blueprint $table) {
            $table->boolean('isMainInventory')->default(false)->after('isSalesPoint');
            $table->index('isMainInventory');
        });

        $sectorIds = DB::table('company_main_inventory_sectors')
            ->distinct()
            ->pluck('sectorId');

        foreach ($sectorIds as $sectorId) {
            DB::table('sectors')
                ->where('id', $sectorId)
                ->update(['isMainInventory' => true]);
        }
    }

    public function down(): void
    {
        Schema::table('sectors', function (Blueprint $table) {
            $table->dropIndex(['isMainInventory']);
            $table->dropColumn('isMainInventory');
        });
    }
};
