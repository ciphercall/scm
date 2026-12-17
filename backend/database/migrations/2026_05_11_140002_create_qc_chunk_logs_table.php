<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Append-only audit log of each chunk recorded via QcService::recordResults().
 *
 * One row per (inspection, recordResults call where qtys changed). Deltas
 * capture how much the passed/failed counters moved this chunk; the *_Total
 * columns store the cumulative position right after this chunk so the FE can
 * render history without re-summing.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('qc_chunk_logs')) {
            return;
        }

        Schema::create('qc_chunk_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspectionId')->constrained('qc_inspections')->cascadeOnDelete();
            $table->string('challanNo', 100)->nullable();
            $table->decimal('passedQtyDelta', 15, 4)->default(0);
            $table->decimal('failedQtyDelta', 15, 4)->default(0);
            $table->decimal('passedQtyTotal', 15, 4)->default(0);
            $table->decimal('failedQtyTotal', 15, 4)->default(0);
            $table->foreignId('recordedBy')->nullable()->constrained('users');
            $table->timestamp('recordedAt');
            $table->text('remarks')->nullable();
            $table->timestamps();

            $table->index(['inspectionId', 'recordedAt']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('qc_chunk_logs');
    }
};
