<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('qc_chunk_logs') || ! Schema::hasTable('qc_failed_items')) {
            return;
        }

        // Data backfill runs via: php artisan qc:backfill-failed-items
    }

    public function down(): void
    {
        // Backfill is not reversed automatically.
    }
};
