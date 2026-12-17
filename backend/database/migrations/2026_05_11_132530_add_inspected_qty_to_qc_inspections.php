<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adds inspectedQty (decimal 15,4 NOT NULL, default 0) to qc_inspections.
 *
 * inspectedQty is a stored mirror of `passedQty + failedQty` — kept for fast filtering /
 * reporting in lists ("show me inspections >50% inspected"). Service-layer code is the
 * single source of truth: {@see \App\Services\QcService::recordResults} recomputes it on
 * every update via {@see \App\Models\QcInspection::recomputeCounters}.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('qc_inspections')) {
            return;
        }

        if (!Schema::hasColumn('qc_inspections', 'inspectedQty')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->decimal('inspectedQty', 15, 4)->default(0)->after('pendingQty');
            });
        }

        // Backfill from existing counters. COALESCE handles the legacy NULLs that some
        // restored dumps had on the optional qty fields.
        DB::statement('UPDATE qc_inspections SET "inspectedQty" = COALESCE("passedQty", 0) + COALESCE("failedQty", 0)');
    }

    public function down(): void
    {
        if (Schema::hasTable('qc_inspections') && Schema::hasColumn('qc_inspections', 'inspectedQty')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->dropColumn('inspectedQty');
            });
        }
    }
};
