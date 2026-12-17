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
        // For PostgreSQL, change column type from enum to varchar
        DB::statement('ALTER TABLE material_issues ALTER COLUMN "issueType" TYPE varchar(255) USING "issueType"::varchar');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Revert back to enum - need to recreate the enum type
        // First change to varchar, then add check constraint to simulate enum behavior
        DB::statement('ALTER TABLE material_issues ALTER COLUMN "issueType" TYPE varchar(255) USING "issueType"::varchar');
        
        // Add check constraint to maintain enum values
        DB::statement("ALTER TABLE material_issues ADD CONSTRAINT issue_type_check CHECK (\"issueType\" IN ('department_issue', 'project_issue', 'production_issue', 'maintenance_issue', 'other'))");
    }
};