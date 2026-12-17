<?php

namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One-shot repair of "Recheck Source" stock transfers saved with the
 * quarantine sector mapping inverted (source = recheck sector, destination =
 * origin sector), dispatched by migration
 * 2026_10_08_190000_dispatch_repair_inverted_recheck_transfers during the
 * updater's `migrate --force` so the fix runs automatically on deploy.
 *
 * The repair is idempotent (already-corrected rows no longer match), so
 * re-runs are safe.
 */
class RepairInvertedRecheckTransfersJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 300;

    /**
     * Self-retry budget (same pattern as RepairVehicleIssueCustodySectorJob /
     * RepairTransportVehicleNamesJob): on failure the job re-dispatches itself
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
            Artisan::call('scm:repair-inverted-recheck-transfers', ['--apply' => true]);
        } catch (Throwable $exception) {
            if ($this->attempt < self::MAX_ATTEMPTS) {
                self::dispatch($this->attempt + 1)
                    ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

                Log::warning('Inverted recheck transfer repair failed; re-queued with delay', [
                    'attempt' => $this->attempt,
                    'error' => $exception->getMessage(),
                ]);

                return;
            }

            Log::warning('Inverted recheck transfer repair gave up', [
                'attempt' => $this->attempt,
                'error' => $exception->getMessage(),
            ]);

            return;
        }

        Log::info('Inverted recheck transfer repair finished', [
            'output' => trim((string) Artisan::output()),
        ]);
    }
}
