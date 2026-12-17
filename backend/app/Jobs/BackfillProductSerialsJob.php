<?php

namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One-shot backfill of `product_serials` from every legacy comma-separated
 * serialNo column, dispatched by migration
 * 2026_09_29_100100_dispatch_product_serial_backfill during the updater's
 * `migrate --force` so production data is normalized automatically on deploy.
 *
 * The backfill is idempotent (upsert on UNIQUE(productId, serialNo)), so a
 * timeout kill or failure part-way is safe — re-runs pick up where the last
 * chunk committed. Self-re-dispatch budget follows the
 * RepairVehicleIssueCustodySectorJob pattern (no `queue:retry` needed).
 */
class BackfillProductSerialsJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    /**
     * Under the production queue worker's 900s cap. If the run is longer,
     * the kill re-queues via failed() handling below.
     */
    public int $timeout = 890;

    public const MAX_ATTEMPTS = 5;

    public const RETRY_DELAY_SECONDS = 600;

    public function __construct(
        public readonly int $attempt = 1,
    ) {
    }

    public function handle(): void
    {
        try {
            Artisan::call('scm:backfill-product-serials', ['--apply' => true]);
        } catch (Throwable $exception) {
            $this->requeue($exception);
            return;
        }

        Log::info('Product serials backfill finished', [
            'attempt' => $this->attempt,
            'output' => trim((string) Artisan::output()),
        ]);
    }

    /**
     * Timeout / worker kill — re-queue so the idempotent backfill resumes.
     */
    public function failed(?Throwable $exception): void
    {
        $this->requeue($exception ?? new \RuntimeException('BackfillProductSerialsJob failed'));
    }

    private function requeue(Throwable $exception): void
    {
        if ($this->attempt < self::MAX_ATTEMPTS) {
            self::dispatch($this->attempt + 1)
                ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

            Log::warning('Product serials backfill failed; re-queued with delay', [
                'attempt' => $this->attempt,
                'error' => $exception->getMessage(),
            ]);

            return;
        }

        Log::warning('Product serials backfill gave up', [
            'attempt' => $this->attempt,
            'error' => $exception->getMessage(),
        ]);
    }
}
