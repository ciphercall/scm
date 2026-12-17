<?php

namespace App\Jobs;

use App\Support\TransportFamilyStockGuardException;
use App\Support\TransportFamilyStockImporter;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Queued run of the committed Transport / Family Quarter stock import.
 *
 * Calls TransportFamilyStockImporter directly (no Artisan::call) with the
 * production defaults: company auto-resolved from the "Central Office(Farm)"
 * sector, default sheet CSVs, default attribution user.
 *
 * Failure handling:
 * - TransportFamilyStockGuardException means the sheets or the database shape
 *   no longer match what the import expects; retrying cannot fix that, so the
 *   run is logged as critical and stops (terminal, no self-retry).
 * - Any other Throwable is transient (DB/deadlock/timeout), so the job
 *   re-dispatches itself with a delay up to MAX_ATTEMPTS, then gives up by
 *   logging critical and re-throwing.
 */
class ApplyTransportFamilyStockJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 900;

    /**
     * Self-retry budget (same pattern as RepairInvertedRecheckTransfersJob /
     * RepairVehicleIssueCustodySectorJob): on failure the job re-dispatches
     * itself with a delay instead of needing `queue:retry`.
     */
    public const MAX_ATTEMPTS = 3;

    public const RETRY_DELAY_SECONDS = 600;

    public function __construct(
        public readonly int $attempt = 1,
    ) {}

    public function handle(TransportFamilyStockImporter $importer): void
    {
        // Production runs with LOG_LEVEL=warning, so the human-readable import
        // summary gets its own persistent channel in the storage volume.
        $audit = Log::build([
            'driver' => 'single',
            'path' => storage_path('logs/scm-transport-family-import.log'),
            'level' => 'debug',
        ]);

        try {
            $report = $importer->apply([
                'company_id' => null,
                'central_sector' => 'Central Office(Farm)',
                'user_id' => null,
                'force' => false,
                'strict' => false,
            ]);

            $payload = [
                'attempt' => $this->attempt,
                'run_hash' => $report['run_hash'] ?? null,
                'company_id' => $report['company_id'] ?? null,
                'family_sector_created' => $report['family_sector']['created'] ?? null,
                'sheets' => [
                    'transport_rows' => $report['sheets']['transport']['rows'] ?? 0,
                    'family_rows' => $report['sheets']['family']['rows'] ?? 0,
                ],
                'products' => $report['products'] ?? [],
                'stock' => $report['stock'] ?? [],
                'warnings' => $report['warnings'] ?? [],
            ];

            Log::info('Transport/Family stock import finished', $payload);
            $audit->info('Transport/Family stock import finished', $payload);
        } catch (TransportFamilyStockGuardException $exception) {
            // Do not retry a shape mismatch: the same sheets and the same
            // database will fail again.
            Log::critical('Transport/Family stock import blocked by guard', [
                'attempt' => $this->attempt,
                'blockers' => $exception->blockers(),
            ]);
            $audit->critical('Transport/Family stock import blocked by guard', [
                'attempt' => $this->attempt,
                'blockers' => $exception->blockers(),
            ]);

            return;
        } catch (Throwable $exception) {
            if ($this->attempt < self::MAX_ATTEMPTS) {
                self::dispatch($this->attempt + 1)
                    ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

                Log::warning('Transport/Family stock import failed; re-queued', [
                    'attempt' => $this->attempt,
                    'error' => $exception->getMessage(),
                ]);
                $audit->warning('Transport/Family stock import failed; re-queued', [
                    'attempt' => $this->attempt,
                    'error' => $exception->getMessage(),
                ]);

                return;
            }

            Log::critical('Transport/Family stock import gave up', [
                'attempt' => $this->attempt,
                'error' => $exception->getMessage(),
            ]);
            $audit->critical('Transport/Family stock import gave up', [
                'attempt' => $this->attempt,
                'error' => $exception->getMessage(),
            ]);

            throw $exception;
        }
    }
}
