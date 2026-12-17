<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Phase G4 perf: GIN trigram indexes on search columns the Phase B2 migration
 * did not yet cover. Targets ILIKE '%foo%' filters in WorkOrderController and
 * WastageController so the queries seek instead of seq-scan.
 *
 * pg_trgm extension is already created by the Phase B2 migration; the
 * IF NOT EXISTS clauses below keep the migration safe on fresh databases.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        // work_orders: searched by workOrderNo (ILIKE) in WorkOrderController::index
        DB::statement('CREATE INDEX IF NOT EXISTS idx_work_orders_workOrderNo_gin ON work_orders USING gin ("workOrderNo" gin_trgm_ops)');

        // wastages: searched by wastageNo / reason / description / remarks in WastageController::index
        DB::statement('CREATE INDEX IF NOT EXISTS idx_wastages_wastageNo_gin ON wastages USING gin ("wastageNo" gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_wastages_reason_gin ON wastages USING gin (reason gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_wastages_description_gin ON wastages USING gin (description gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_wastages_remarks_gin ON wastages USING gin (remarks gin_trgm_ops)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS idx_wastages_remarks_gin');
        DB::statement('DROP INDEX IF EXISTS idx_wastages_description_gin');
        DB::statement('DROP INDEX IF EXISTS idx_wastages_reason_gin');
        DB::statement('DROP INDEX IF EXISTS idx_wastages_wastageNo_gin');
        DB::statement('DROP INDEX IF EXISTS idx_work_orders_workOrderNo_gin');
    }
};
