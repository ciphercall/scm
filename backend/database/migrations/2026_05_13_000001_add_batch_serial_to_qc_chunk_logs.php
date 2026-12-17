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
            $table->string('batchNo', 100)->nullable()->after('challanNo');
            $table->text('serialNo')->nullable()->after('batchNo');
            $table->date('expiryDate')->nullable()->after('serialNo');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('qc_chunk_logs', function (Blueprint $table) {
            $table->dropColumn(['batchNo', 'serialNo', 'expiryDate']);
        });
    }
};