<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Add serialNo tracking to material issue items, material return items and
 * stock ledgers so custodial movements keep serial traceability end to end.
 *
 * Backfill copies the serial from the linked stocks row where one exists.
 * Idempotent: every step is guarded by hasColumn / UPDATE ... WHERE IS NULL.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('material_issue_items') && !Schema::hasColumn('material_issue_items', 'serialNo')) {
            Schema::table('material_issue_items', function (Blueprint $table) {
                $table->string('serialNo')->nullable()->after('lotNo');
            });
        }

        if (Schema::hasTable('material_return_items') && !Schema::hasColumn('material_return_items', 'serialNo')) {
            Schema::table('material_return_items', function (Blueprint $table) {
                $table->string('serialNo')->nullable()->after('lotNo');
            });
        }

        if (Schema::hasTable('stock_ledgers') && !Schema::hasColumn('stock_ledgers', 'serialNo')) {
            Schema::table('stock_ledgers', function (Blueprint $table) {
                $table->string('serialNo')->nullable()->after('lotNo');
            });
        }

        // Backfill serials from the linked stock rows (issue items first try the
        // destination used/custody row, then fall back to the source row).
        if (Schema::hasColumn('material_issue_items', 'serialNo')) {
            DB::statement(<<<'SQL'
                UPDATE material_issue_items mii
                SET "serialNo" = s."serialNo"
                FROM stocks s
                WHERE mii."serialNo" IS NULL
                  AND mii."usedStockId" = s.id
                  AND s."serialNo" IS NOT NULL
            SQL);

            DB::statement(<<<'SQL'
                UPDATE material_issue_items mii
                SET "serialNo" = s."serialNo"
                FROM stocks s
                WHERE mii."serialNo" IS NULL
                  AND mii."stockId" = s.id
                  AND s."serialNo" IS NOT NULL
            SQL);
        }

        if (Schema::hasColumn('material_return_items', 'serialNo') && Schema::hasColumn('material_return_items', 'issueItemId')) {
            DB::statement(<<<'SQL'
                UPDATE material_return_items mri
                SET "serialNo" = mii."serialNo"
                FROM material_issue_items mii
                WHERE mri."serialNo" IS NULL
                  AND mri."issueItemId" = mii.id
                  AND mii."serialNo" IS NOT NULL
            SQL);
        }

        if (Schema::hasColumn('stock_ledgers', 'serialNo')) {
            DB::statement(<<<'SQL'
                UPDATE stock_ledgers sl
                SET "serialNo" = s."serialNo"
                FROM stocks s
                WHERE sl."serialNo" IS NULL
                  AND sl."stockId" = s.id
                  AND s."serialNo" IS NOT NULL
            SQL);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('material_issue_items') && Schema::hasColumn('material_issue_items', 'serialNo')) {
            Schema::table('material_issue_items', function (Blueprint $table) {
                $table->dropColumn('serialNo');
            });
        }

        if (Schema::hasTable('material_return_items') && Schema::hasColumn('material_return_items', 'serialNo')) {
            Schema::table('material_return_items', function (Blueprint $table) {
                $table->dropColumn('serialNo');
            });
        }

        if (Schema::hasTable('stock_ledgers') && Schema::hasColumn('stock_ledgers', 'serialNo')) {
            Schema::table('stock_ledgers', function (Blueprint $table) {
                $table->dropColumn('serialNo');
            });
        }
    }
};
