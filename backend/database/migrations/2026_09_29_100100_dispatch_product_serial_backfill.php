<?php

use App\Jobs\BackfillProductSerialsJob;
use Illuminate\Database\Migrations\Migration;

/**
 * One-time backfill trigger: explode every legacy comma-separated serialNo
 * column into per-serial `product_serials` rows.
 *
 * The server updater runs `php artisan migrate --force` on every new main
 * SHA, so this migration is the zero-touch trigger — no .env change and no
 * scheduler required. The backfill runs on the `database` queue (the queue
 * container is always up), so it can never block or fail the deploy; the
 * job re-dispatches itself on failure and the command is fully idempotent.
 *
 * Deploy order safety: the updater runs migrations BEFORE `queue:restart`,
 * so the delayed dispatch below stays invisible until the queue container
 * has restarted with the new code that contains BackfillProductSerialsJob.
 */
return new class extends Migration {
    public function up(): void
    {
        BackfillProductSerialsJob::dispatch()
            ->delay(now()->addMinutes(5));
    }

    public function down(): void
    {
        // One-time data backfill — nothing to roll back.
    }
};
