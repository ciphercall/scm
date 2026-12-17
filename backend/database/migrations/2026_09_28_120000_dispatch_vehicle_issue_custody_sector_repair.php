<?php

use App\Jobs\RepairVehicleIssueCustodySectorJob;
use Illuminate\Database\Migrations\Migration;

/**
 * One-time repair: queue the vehicle-issue custody-sector fix once.
 *
 * The server updater runs `php artisan migrate --force` on every new main
 * SHA, so this migration is the zero-touch trigger that re-homes
 * `issue_used_in` stock/ledger/custody rows that vehicle issues parked in a
 * foreign sector (the transport-id ↔ vehicles.id PK collision repaired in
 * MaterialIssueService::resolveIssueDestinationSector) — no .env change and
 * no scheduler required. The repair runs on the `database` queue (the queue
 * container is always up), so it can never block or fail the deploy; the
 * job re-dispatches itself on failure.
 */
return new class extends Migration {
    public function up(): void
    {
        // Delayed dispatch: the deploy runs migrate before queue:restart,
        // so the job must stay invisible until the queue container has
        // restarted with the new code that contains this job class.
        RepairVehicleIssueCustodySectorJob::dispatch()
            ->delay(now()->addMinutes(5));
    }

    public function down(): void
    {
        // One-time data repair — nothing to roll back.
    }
};
