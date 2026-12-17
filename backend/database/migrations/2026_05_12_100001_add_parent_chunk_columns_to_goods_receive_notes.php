<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Add parent/chunk topology to goods_receive_notes.
 *
 * The QC chunk-log hook (GrnService::createOrAppendChunkFromQcChunk) writes
 * one child GRN per qc_chunk_logs row under a single auto-created parent GRN
 * keyed by (poId, sectorId, vendorId, companyId).
 *
 *   - parentGrnId: NULL on parents, non-null FK on children (self-FK).
 *   - qcChunkLogId: 1:1 link from chunk GRN to its originating qc_chunk_logs
 *     row, UNIQUE so the hook is naturally idempotent.
 *   - chunkSequence: 1-based ordering under the parent for FE display.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            if (!Schema::hasColumn('goods_receive_notes', 'parentGrnId')) {
                $table->foreignId('parentGrnId')
                    ->nullable()
                    ->after('id')
                    ->constrained('goods_receive_notes')
                    ->cascadeOnDelete();
            }
            if (!Schema::hasColumn('goods_receive_notes', 'qcChunkLogId')) {
                $table->foreignId('qcChunkLogId')
                    ->nullable()
                    ->after('parentGrnId')
                    ->unique()
                    ->constrained('qc_chunk_logs');
            }
            if (!Schema::hasColumn('goods_receive_notes', 'chunkSequence')) {
                $table->smallInteger('chunkSequence')->nullable()->after('qcChunkLogId');
            }
            $table->index(['parentGrnId', 'chunkSequence'], 'goods_receive_notes_parent_chunk_index');
        });
    }

    public function down(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            $table->dropIndex('goods_receive_notes_parent_chunk_index');
            if (Schema::hasColumn('goods_receive_notes', 'chunkSequence')) {
                $table->dropColumn('chunkSequence');
            }
            if (Schema::hasColumn('goods_receive_notes', 'qcChunkLogId')) {
                $table->dropConstrainedForeignId('qcChunkLogId');
            }
            if (Schema::hasColumn('goods_receive_notes', 'parentGrnId')) {
                $table->dropConstrainedForeignId('parentGrnId');
            }
        });
    }
};
