<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (! Schema::hasTable('vendor_info')) {
            return;
        }

        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE vendor_info ALTER COLUMN zone TYPE VARCHAR(255)');
            return;
        }

        // MySQL / MariaDB / SQLite-compatible widen
        DB::statement('ALTER TABLE vendor_info MODIFY zone VARCHAR(255) NULL');
    }

    public function down(): void
    {
        if (! Schema::hasTable('vendor_info')) {
            return;
        }

        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE vendor_info ALTER COLUMN zone TYPE VARCHAR(20)');
            return;
        }

        DB::statement('ALTER TABLE vendor_info MODIFY zone VARCHAR(20) NULL');
    }
};
