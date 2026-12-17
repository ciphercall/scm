<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Drop check constraints on material_returns table
        DB::statement('
            ALTER TABLE material_returns 
            DROP CONSTRAINT IF EXISTS "material_returns_returnType_check";
        ');

        DB::statement('
            ALTER TABLE material_returns 
            DROP CONSTRAINT IF EXISTS "material_returns_returnType_check";
        ');
    }

    public function down(): void
    {
        // Recreate the check constraint
        DB::statement('
            ALTER TABLE material_returns
            ADD CONSTRAINT "material_returns_returnType_check"
            CHECK (
                "returnType" IN (
                    \'excess_return\',
                    \'defective_return\',
                    \'project_completion\',                  
                    \'other\'
                )
            )
        ');
    }
};