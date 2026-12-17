<?php

use App\Jobs\SyncVendorToSalesLedgerJob;
use App\Models\Vendor;
use Illuminate\Database\Migrations\Migration;

/**
 * Catch-up sweep for the vendor → sales ledger backfill.
 *
 * Re-dispatches the queued sync only for vendors that still have no
 * `sales_synced_at` stamp — covering any job lost to a queue restart,
 * a sales-API outage, or a failed attempt chain. Runs during the updater's
 * `migrate --force`, so it needs no server-side command. Idempotent: when
 * every vendor is already synced it dispatches nothing.
 */
return new class extends Migration {
    public function up(): void
    {
        $enabled = config('services.sales.enabled');

        if ($enabled !== null && !(bool) $enabled) {
            return;
        }

        Vendor::query()
            ->select('id')
            ->whereNull('sales_synced_at')
            ->orderBy('id')
            ->chunkById(500, function ($vendors) {
                foreach ($vendors as $vendor) {
                    // Keep jobs invisible until the queue container has
                    // restarted with the new code (deploy runs migrate
                    // before queue:restart).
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
