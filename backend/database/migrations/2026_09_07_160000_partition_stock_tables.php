<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;

return new class extends Migration
{
    /**
     * Run the stock and stock ledger partitioning conversion.
     *
     * The heavy lifting is done by the scm:partition-stock-tables Artisan
     * command, which is idempotent and can be re-run on future databases.
     */
    public function up(): void
    {
        Artisan::call('scm:partition-stock-tables', [
            '--table' => 'all',
            '--chunk-size' => '10000',
            '--ledger-partitions' => '16',
            '--drop-old' => true,
        ]);

        echo Artisan::output();
    }

    /**
     * Reverse the partitioning.
     *
     * This is a complex, destructive data-structure change. A dedicated
     * rollback command is not implemented in the first pass; if you need to
     * roll back, restore from the backup taken before the migration or use
     * the database/scripts/stock_partitioning/99_rollback.sql playbook.
     */
    public function down(): void
    {
        throw new \RuntimeException(
            'Rollback of the stock partitioning migration is not supported here. ' .
            'Restore from the pre-migration backup or run the rollback SQL playbook.'
        );
    }
};
