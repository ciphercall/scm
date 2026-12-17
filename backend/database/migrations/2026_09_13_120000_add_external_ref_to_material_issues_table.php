<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('material_issues', 'externalRef')) {
            Schema::table('material_issues', function (Blueprint $table) {
                // Idempotency key for API-created issues (external systems).
                // Postgres unique indexes allow multiple NULLs, so issues
                // without a reference are unaffected.
                $table->string('externalRef', 150)->nullable()->after('remarks');
                $table->unique('externalRef', 'material_issues_external_ref_unique');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('material_issues', 'externalRef')) {
            Schema::table('material_issues', function (Blueprint $table) {
                $table->dropUnique('material_issues_external_ref_unique');
                $table->dropColumn('externalRef');
            });
        }
    }
};
