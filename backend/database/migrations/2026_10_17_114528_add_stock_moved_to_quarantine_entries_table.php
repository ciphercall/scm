<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quarantine_entries', function (Blueprint $table) {
            $table->boolean('stockMoved')->default(false);
        });

        DB::table('quarantine_entries')
            ->whereIn('status', [
                'pending_review',
                'under_review',
                'decided',
            ])
            ->update(['stockMoved' => true]);
    }

    public function down(): void
    {
        Schema::table('quarantine_entries', function (Blueprint $table) {
            $table->dropColumn('stockMoved');
        });
    }
};