<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('qc_chunk_logs', function (Blueprint $table) {
            $table->decimal('challanQty', 15, 4)
                ->default(0)
                ->after('sampleQty');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('qc_chunk_logs', function (Blueprint $table) {
            $table->dropColumn('challanQty');
        });
    }
};
