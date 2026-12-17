<?php

use App\Jobs\SyncVendorToSalesLedgerJob;
use App\Models\Vendor;
use Illuminate\Database\Migrations\Migration;

/**
 * One-time fan-out: queue a sales-ledger sync for every vendor.
 *
 * The server updater runs `php artisan migrate --force` on every new main
 * SHA, so this migration is the zero-touch trigger that backfills all
 * vendors onto the SCM Accounts (sales) payable ledger — no .env change
 * and no scheduler required. The actual HTTP calls run on the `database`
 * queue (the queue container is always up), so a slow/down sales API can
 * never block or fail the deploy.
 */
return new class extends Migration {
    public function up(): void
    {
        // Explicit opt-out still honoured: SALES_SYNC_ENABLED=false skips
        // the fan-out (missing key = enabled, matching the service default).
        $enabled = config('services.sales.enabled');

        if ($enabled !== null && !(bool) $enabled) {
            return;
        }

        Vendor::query()
            ->select('id')
            ->orderBy('id')
            ->chunkById(500, function ($vendors) {
                foreach ($vendors as $vendor) {
                    // Delayed dispatch: the deploy runs migrate before
                    // queue:restart, so jobs must stay invisible until the
                    // queue container has restarted with the new code that
                    // contains this job class.
                    SyncVendorToSalesLedgerJob::dispatch((int) $vendor->id)
                        ->delay(now()->addMinutes(5));
                }
            });
    }

    public function down(): void
    {
        // One-time data fan-out — nothing to roll back.
    }
};
