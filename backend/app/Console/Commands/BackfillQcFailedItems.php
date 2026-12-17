<?php

namespace App\Console\Commands;

use App\Services\QcFailedItemService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

class BackfillQcFailedItems extends Command
{
    protected $signature = 'qc:backfill-failed-items';

    protected $description = 'Materialize QC failed item records and isolated stock from existing chunk logs';

    public function handle(QcFailedItemService $service): int
    {
        if (! Schema::hasTable('qc_chunk_logs') || ! Schema::hasTable('qc_failed_items')) {
            $this->error('Required QC failed item tables are missing. Run migrations first.');

            return self::FAILURE;
        }

        $count = $service->backfillExistingChunks();
        $this->info("Backfilled {$count} QC failed item record(s).");

        return self::SUCCESS;
    }
}
