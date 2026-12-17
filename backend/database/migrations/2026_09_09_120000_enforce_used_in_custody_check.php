<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Enforce the two-condition invariant at the database level:
 *
 *   stockCondition = 'used'   <=>   stockPool = 'in_custody'
 *
 * `used` stock is always custodied; `in_custody` rows are always `used`.
 * Soft-deleted rows are exempt (they keep their historical state).
 *
 * The constraint is added NOT VALID first (no table scan / no long lock on
 * the partitioned table) and then validated. If legacy rows still violate the
 * rule the validation fails — run the `used` convergence migration
 * (2026_09_09_110000) first.
 */
return new class extends Migration
{
    private const CONSTRAINT = 'stocks_used_requires_in_custody_chk';

    public function up(): void
    {
        if (!Schema::hasTable('stocks')
            || !Schema::hasColumn('stocks', 'stockCondition')
            || !Schema::hasColumn('stocks', 'stockPool')) {
            return;
        }

        $exists = DB::selectOne(
            "SELECT 1 FROM pg_constraint WHERE conname = ?",
            [self::CONSTRAINT]
        );

        if (!$exists) {
            DB::statement(sprintf(
                'ALTER TABLE stocks ADD CONSTRAINT %s CHECK (
                    "deleted_at" IS NOT NULL
                    OR (
                        (COALESCE("stockCondition", \'good\') <> \'used\'
                            OR COALESCE("stockPool", \'available\') = \'in_custody\')
                        AND
                        (COALESCE("stockPool", \'available\') <> \'in_custody\'
                            OR COALESCE("stockCondition", \'good\') = \'used\')
                    )
                ) NOT VALID',
                self::CONSTRAINT
            ));
        }

        DB::statement(sprintf(
            'ALTER TABLE stocks VALIDATE CONSTRAINT %s',
            self::CONSTRAINT
        ));
    }

    public function down(): void
    {
        DB::statement(sprintf(
            'ALTER TABLE stocks DROP CONSTRAINT IF EXISTS %s',
            self::CONSTRAINT
        ));
    }
};
