<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        
        DB::statement('
            ALTER TABLE material_issues 
            DROP CONSTRAINT IF EXISTS "material_issues_issuetype_check";
        ');

         DB::statement('
            ALTER TABLE material_issues 
            DROP CONSTRAINT IF EXISTS "material_issues_issueType_check";
        ');
    }

    public function down(): void
    {
        DB::statement('
            ALTER TABLE material_issues
            ADD CONSTRAINT "material_issues_issuetype_check"
            CHECK (
                "issueType" IN (
                    \'department_issue\',
                    \'project_issue\',
                    \'production_issue\',
                    \'maintenance_issue\',
                    \'other\'
                )
            )
        ');
    }
};