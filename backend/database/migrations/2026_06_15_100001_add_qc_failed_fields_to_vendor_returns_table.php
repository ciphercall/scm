<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->foreignId('qcChunkLogId')->nullable()->after('qcInspectionId')->constrained('qc_chunk_logs');
            $table->string('replacementReceiveDestination', 30)->nullable()->after('actualResolution');
            $table->foreignId('replacementMainSectorId')->nullable()->after('replacementReceiveDestination')->constrained('sectors');
            $table->foreignId('replacementGrnId')->nullable()->after('replacementMainSectorId')->constrained('goods_receive_notes');
        });
    }

    public function down(): void
    {
        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->dropConstrainedForeignId('qcChunkLogId');
            $table->dropConstrainedForeignId('replacementMainSectorId');
            $table->dropConstrainedForeignId('replacementGrnId');
            $table->dropColumn('replacementReceiveDestination');
        });
    }
};
