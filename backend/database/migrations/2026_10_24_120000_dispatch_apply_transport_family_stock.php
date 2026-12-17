<?php

use App\Jobs\ApplyTransportFamilyStockJob;
use Illuminate\Database\Migrations\Migration;

/**
 * One-time trigger for the central-office transport + Family Quarter stock
 * import.
 *
 * The server updater runs `php artisan migrate --force` on every new main SHA,
 * so this migration is the zero-touch trigger. The work itself runs on the
 * database queue because the deploy runs migrate before queue:restart; the
 * delay keeps the job invisible until the queue worker has restarted with the
 * new code. The importer is guarded and idempotent, so a re-run is a no-op.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (config('queue.default') === 'sync') {
            // Tests and local sync-queue runs must not execute the import as
            // part of `migrate`; the feature test calls the command directly.
            return;
        }

        ApplyTransportFamilyStockJob::dispatch()
            ->delay(now()->addMinutes(5));
    }

    public function down(): void
    {
        // One-time data import — nothing to roll back.
    }
};
