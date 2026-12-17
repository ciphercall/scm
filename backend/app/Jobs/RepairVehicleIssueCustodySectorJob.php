<?php

namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One-shot repair of vehicle material issues whose `issue_used_in` custody
 * stock landed in a foreign sector (transport-id vs local vehicles.id PK
 * collision), dispatched by migration
 * 2026_09_28_120000_dispatch_vehicle_issue_custody_sector_repair during the
 * updater's `migrate --force` so the fix runs automatically on deploy.
 *
 * The repair is idempotent (already-corrected rows are skipped), so re-runs
 * are safe.
 */
class RepairVehicleIssueCustodySectorJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 600;

    /**
     * Self-retry budget (same pattern as RepairTransportVehicleNamesJob /
     * SyncVendorToSalesLedgerJob): on failure the job re-dispatches itself
     * with a delay instead of needing `queue:retry`.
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
            Artisan::call('scm:repair-vehicle-issue-custody-sector', ['--apply' => true]);
        } catch (Throwable $exception) {
            if ($this->attempt < self::MAX_ATTEMPTS) {
                self::dispatch($this->attempt + 1)
                    ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

                Log::warning('Vehicle issue custody sector repair failed; re-queued with delay', [
                    'attempt' => $this->attempt,
                    'error' => $exception->getMessage(),
                ]);

                return;
            }

            Log::warning('Vehicle issue custody sector repair gave up', [
                'attempt' => $this->attempt,
                'error' => $exception->getMessage(),
            ]);

            return;
        }

        Log::info('Vehicle issue custody sector repair finished', [
            'output' => trim((string) Artisan::output()),
        ]);
    }
}
