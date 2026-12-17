<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Phase H perf: additional GIN trigram indexes + b-tree composites for ILIKE
 * filters and where+orderBy hot paths the prior phases (B2 / G4) didn't cover.
 *
 *   - quarantine_entries: ILIKE on entryNo / reason / source
 *   - repair_orders     : ILIKE on repairNo / description
 *   - warranty_claims   : ILIKE on claimNo / issueTitle
 *   - bom_versions      : where(bomId).orderBy(created_at desc)
 *   - districts         : where(division_id).orderBy(name)
 *   - upazilas          : where(district_id).orderBy(name)
 *
 * pg_trgm is already created by Phase B2.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        // GIN trigram indexes
        DB::statement('CREATE INDEX IF NOT EXISTS idx_quarantine_entryNo_gin ON quarantine_entries USING gin ("entryNo" gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_quarantine_reason_gin ON quarantine_entries USING gin (reason gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_quarantine_source_gin ON quarantine_entries USING gin (source gin_trgm_ops)');

        DB::statement('CREATE INDEX IF NOT EXISTS idx_repair_orders_repairNo_gin ON repair_orders USING gin ("repairNo" gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_repair_orders_description_gin ON repair_orders USING gin (description gin_trgm_ops)');

        DB::statement('CREATE INDEX IF NOT EXISTS idx_warranty_claims_claimNo_gin ON warranty_claims USING gin ("claimNo" gin_trgm_ops)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_warranty_claims_issueTitle_gin ON warranty_claims USING gin ("issueTitle" gin_trgm_ops)');

        // B-tree composites for where+orderBy
        DB::statement('CREATE INDEX IF NOT EXISTS idx_bom_versions_bomId_created ON bom_versions ("bomId", created_at DESC)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_districts_division_name ON districts (division_id, name)');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_upazilas_district_name ON upazilas (district_id, name)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS idx_upazilas_district_name');
        DB::statement('DROP INDEX IF EXISTS idx_districts_division_name');
        DB::statement('DROP INDEX IF EXISTS idx_bom_versions_bomId_created');
        DB::statement('DROP INDEX IF EXISTS idx_warranty_claims_issueTitle_gin');
        DB::statement('DROP INDEX IF EXISTS idx_warranty_claims_claimNo_gin');
        DB::statement('DROP INDEX IF EXISTS idx_repair_orders_description_gin');
        DB::statement('DROP INDEX IF EXISTS idx_repair_orders_repairNo_gin');
        DB::statement('DROP INDEX IF EXISTS idx_quarantine_source_gin');
        DB::statement('DROP INDEX IF EXISTS idx_quarantine_reason_gin');
        DB::statement('DROP INDEX IF EXISTS idx_quarantine_entryNo_gin');
    }
};
