<?php

use App\Jobs\RepairInvertedRecheckTransfersJob;
use Illuminate\Database\Migrations\Migration;

/**
 * One-time repair: queue the inverted Recheck Source transfer fix once.
 *
 * The server updater runs `php artisan migrate --force` on every new main
 * SHA, so this migration is the zero-touch trigger that swaps
 * `fromSectorId`/`toSectorId` on stock transfers saved with the pre-2026-10-08
 * quarantine sector mapping (source = recheck sector, destination = origin
 * sector) — such transfers can never dispatch because quarantine stock always
 * sits in the entry's origin sector. The repair runs on the `database` queue
 * (the queue container is always up), so it can never block or fail the
 * deploy; the job re-dispatches itself on failure.
 */
return new class extends Migration {
    public function up(): void
    {
        // Delayed dispatch: the deploy runs migrate before queue:restart,
        // so the job must stay invisible until the queue container has
        // restarted with the new code that contains this job class.
        RepairInvertedRecheckTransfersJob::dispatch()
            ->delay(now()->addMinutes(5));
    }

    public function down(): void
    {
        // One-time data repair — nothing to roll back.
    }
};
