<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('material_issue_items', 'stockCondition')) {
            Schema::table('material_issue_items', function (Blueprint $table) {
                $table->string('stockCondition', 20)
                    ->default('good')
                    ->comment('good or used');

                $table->index(['issueId', 'stockCondition'], 'mii_issue_condition_idx');
            });
        }

        // Backfill existing issue lines from their source stock row where available.
        DB::statement(<<<'SQL'
            UPDATE material_issue_items mii
            SET "stockCondition" = COALESCE(s."stockCondition", 'good')
            FROM stocks s
            WHERE mii."stockId" IS NOT NULL AND mii."stockId" = s.id
        SQL);
    }

    public function down(): void
    {
        Schema::table('material_issue_items', function (Blueprint $table) {
            $table->dropIndex('mii_issue_condition_idx');
            $table->dropColumn('stockCondition');
        });
    }
};
