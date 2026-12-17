<?php

namespace App\Jobs;

use App\Models\Vendor;
use App\Services\SalesVendorLedgerSyncService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Push a single vendor to the SCM Accounts (sales) vendor payable ledger.
 *
 * Dispatched in bulk by the sales-ledger backfill migration so the server
 * queue worker can sync every vendor without any .env change. The sync is
 * idempotent (sales update endpoint keys on partyId + partyType 'V', with
 * create fallback on 404), so retries and re-dispatch are safe.
 */
class SyncVendorToSalesLedgerJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 60;

    /**
     * Self-retry budget. The sync service never throws - a rejected call
     * returns ok=false, so worker-level retries never engage. Instead the
     * job re-dispatches itself with a delay, bounded by $attempt, so
     * transient sales-API failures self-heal without anyone needing to run
     * `queue:retry` on the server.
     */
    public const MAX_ATTEMPTS = 5;

    public const RETRY_DELAY_SECONDS = 600;

    public function __construct(
        public readonly int $vendorId,
        public readonly int $attempt = 1,
    ) {
    }

    public function handle(SalesVendorLedgerSyncService $sync): void
    {
        $vendor = Vendor::query()->find($this->vendorId);

        if (!$vendor) {
            Log::info('Sales vendor ledger sync skipped: vendor missing', [
                'vendor_id' => $this->vendorId,
            ]);

            return;
        }

        $result = $sync->synced($vendor);

        if (!($result['ok'] ?? false) && !($result['skipped'] ?? false)) {
            if ($this->attempt < self::MAX_ATTEMPTS) {
                self::dispatch($this->vendorId, $this->attempt + 1)
                    ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

                Log::warning('Sales vendor ledger sync failed; re-queued with delay', [
                    'vendor_id' => $this->vendorId,
                    'vendor_code' => $vendor->vendor_code,
                    'attempt' => $this->attempt,
                    'message' => $result['message'] ?? null,
                ]);

                return;
            }

            Log::warning('Sales vendor ledger sync job failed', [
                'vendor_id' => $this->vendorId,
                'vendor_code' => $vendor->vendor_code,
                'attempt' => $this->attempt,
                'message' => $result['message'] ?? null,
            ]);
        }
    }

    public function failed(Throwable $exception): void
    {
        Log::warning('Sales vendor ledger sync job threw', [
            'vendor_id' => $this->vendorId,
            'error' => $exception->getMessage(),
        ]);
    }
}
