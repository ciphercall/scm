<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds nullable challanNo (varchar 100) to qc_inspections.
 *
 * Stores the *latest* challan number recorded against this inspection so list
 * endpoints can render it without joining qc_chunk_logs. The full per-chunk
 * history lives in {@see App\Models\QcChunkLog}.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('qc_inspections')) {
            return;
        }

        if (!Schema::hasColumn('qc_inspections', 'challanNo')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->string('challanNo', 100)->nullable()->after('remarks');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('qc_inspections') && Schema::hasColumn('qc_inspections', 'challanNo')) {
            Schema::table('qc_inspections', function (Blueprint $table) {
                $table->dropColumn('challanNo');
            });
        }
    }
};
