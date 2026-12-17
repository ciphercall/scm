<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    
    public function up(): void
    {
        DB::statement(<<<'SQL'
            ALTER TABLE material_issues
            ALTER COLUMN "problemType" TYPE json
            USING CASE
                WHEN "problemType" IS NULL THEN NULL
                ELSE json_build_array("problemType")
            END
        SQL);
    }

    public function down(): void
    {
        DB::statement(<<<'SQL'
            ALTER TABLE material_issues
            ALTER COLUMN "problemType" TYPE varchar(255)
            USING CASE
                WHEN "problemType" IS NULL THEN NULL
                ELSE "problemType"->>0
            END
        SQL);
    }
};
