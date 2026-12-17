<?php

namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One-shot repair of vehicles rows holding generated TRANSPORT-{id} or
 * "{id} — {plate}" names, dispatched by migration
 * 2026_09_15_130000_dispatch_transport_vehicle_name_repair during the
 * updater's `migrate --force` so the fix runs automatically on deploy.
 *
 * The repair is idempotent (healthy rows are skipped), so re-runs are safe.
 */
class RepairTransportVehicleNamesJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 300;

    /**
     * Self-retry budget: when the transport API is unreachable the command
     * throws, so the job re-dispatches itself with a delay (same pattern as
     * SyncVendorToSalesLedgerJob) instead of needing `queue:retry`.
     */
    public const MAX_ATTEMPTS = 5;

    public const RETRY_DELAY_SECONDS = 600;

    public function __construct(
        public readonly int $attempt = 1,
    ) {
    }

    public function handle(): void
    {
        try {
            Artisan::call('scm:repair-transport-vehicle-names');
        } catch (Throwable $exception) {
            if ($this->attempt < self::MAX_ATTEMPTS) {
                self::dispatch($this->attempt + 1)
                    ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

                Log::warning('Transport vehicle name repair failed; re-queued with delay', [
                    'attempt' => $this->attempt,
                    'error' => $exception->getMessage(),
                ]);

                return;
            }

            Log::warning('Transport vehicle name repair gave up', [
                'attempt' => $this->attempt,
                'error' => $exception->getMessage(),
            ]);

            return;
        }

        Log::info('Transport vehicle name repair finished', [
            'output' => trim((string) Artisan::output()),
        ]);
    }
}
