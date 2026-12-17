<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE material_returns ALTER COLUMN "returnType" DROP NOT NULL');
        DB::statement('ALTER TABLE material_returns ALTER COLUMN "returnType" SET DEFAULT \'excess_return\'');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE material_returns ALTER COLUMN "returnType" SET NOT NULL');
        DB::statement('ALTER TABLE material_returns ALTER COLUMN "returnType" SET DEFAULT \'excess_return\'');
    }
};
