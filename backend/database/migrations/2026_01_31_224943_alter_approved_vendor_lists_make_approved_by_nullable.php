<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE approved_vendor_lists ALTER COLUMN "approvedBy" DROP NOT NULL');
        }

        if ($driver === 'mysql') {
            DB::statement('ALTER TABLE approved_vendor_lists MODIFY approvedBy BIGINT UNSIGNED NULL');
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE approved_vendor_lists ALTER COLUMN "approvedBy" SET NOT NULL');
        }

        if ($driver === 'mysql') {
            DB::statement('ALTER TABLE approved_vendor_lists MODIFY approvedBy BIGINT UNSIGNED NOT NULL');
        }
    }
};
