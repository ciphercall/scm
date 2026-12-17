<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Snapshot QcInspectionDetail-derived parameter results onto each chunk row.
 *
 * QcInspection.parameterResults represents the current/latest state; the
 * new column on qc_chunk_logs stores the result snapshot AT THE MOMENT
 * the chunk was recorded so the expanded-row UI can render
 * per-chunk Actual/Min/Max instead of repeatedly showing the latest snapshot.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('qc_chunk_logs', function (Blueprint $table) {
            if (!Schema::hasColumn('qc_chunk_logs', 'parameterResults')) {
                $table->json('parameterResults')->nullable()->after('failedQtyTotal');
            }
        });
    }

    public function down(): void
    {
        Schema::table('qc_chunk_logs', function (Blueprint $table) {
            if (Schema::hasColumn('qc_chunk_logs', 'parameterResults')) {
                $table->dropColumn('parameterResults');
            }
        });
    }
};
