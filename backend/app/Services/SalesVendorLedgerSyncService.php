<?php

namespace App\Services;

use App\Models\Vendor;
use App\Services\Integration\SalesVendorLedgerClient;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Best-effort sync of SCM vendors to the SCM Accounts (sales) vendor
 * payable ledger (account_ledger_name, partyType 'V').
 *
 * Neither method ever throws — the SCM vendor save is never rolled back
 * because of a sales-side failure. The returned array is also embedded in
 * the vendor API responses as `sales_sync` so the frontend can warn.
 *
 * Result shape: {ok: bool, message: string, ledger_id: int|null,
 *                skipped: bool}
 */
class SalesVendorLedgerSyncService
{
    public function __construct(
        private readonly SalesVendorLedgerClient $client,
    ) {
    }

    /**
     * Push a newly created vendor to the sales ledger.
     */
    public function syncOnCreate(Vendor $vendor): array
    {
        if (!$this->client->isConfigured()) {
            return $this->skipped('Sales ledger sync is disabled (SALES_SYNC_ENABLED=false).');
        }

        try {
            $result = $this->client->createVendorLedger(
                $this->payload($vendor, includeVendorId: true)
            );

            return $this->finalize($vendor, $result, 'created');
        } catch (Throwable $exception) {
            return $this->failed($vendor, 'created', $exception);
        }
    }

    /**
     * Push vendor changes to the sales ledger. Falls back to create when the
     * sales side has no ledger for this vendor yet (404) so pre-integration
     * vendors and earlier failures self-heal on the next edit.
     */
    public function syncOnUpdate(Vendor $vendor): array
    {
        if (!$this->client->isConfigured()) {
            return $this->skipped('Sales ledger sync is disabled (SALES_SYNC_ENABLED=false).');
        }

        try {
            $result = $this->client->updateVendorLedger(
                (int) $vendor->id,
                $this->payload($vendor)
            );

            if (!($result['ok'] ?? false) && ($result['not_found'] ?? false)) {
                $result = $this->client->createVendorLedger(
                    $this->payload($vendor, includeVendorId: true)
                );
            }

            return $this->finalize($vendor, $result, 'updated');
        } catch (Throwable $exception) {
            return $this->failed($vendor, 'updated', $exception);
        }
    }

    /**
     * Sync whatever state the vendor is in — used by the backfill command.
     * The update endpoint keys on partyId and 404s cleanly, so the
     * update→create fallback inside syncOnUpdate covers every case.
     */
    public function synced(Vendor $vendor): array
    {
        return $this->syncOnUpdate($vendor);
    }

    /**
     * True when the sales sync may call out — used by the backfill command.
     */
    public function isEnabled(): bool
    {
        return $this->client->isConfigured();
    }

    /**
     * @return array<string, mixed>
     */
    public function payload(Vendor $vendor, bool $includeVendorId = false): array
    {
        // Always reload so a changed company_id doesn't use a stale relation.
        $vendor->unsetRelation('company')->load('company');

        $name  = trim((string) ($vendor->display_name ?: $vendor->legal_name));
        $code  = trim((string) $vendor->vendor_code);
        $comEx = trim((string) ($vendor->company?->comEx ?? ''));

        // "NM Solution-FF(VN-26090063)"; falls back gracefully if comEx / code is empty.
        $label      = $comEx !== '' ? "{$name}-{$comEx}" : $name;
        $vendorName = $code !== '' ? "{$label}({$code})" : $label;

        $payload = [
            'vendorCode'     => (string) $vendor->vendor_code,
            'vendorName'     => $vendorName,
            'openingBalance' => (float) ($vendor->opening_balance ?? 0),
            'companyId'      => $vendor->company_id ? (int) $vendor->company_id : null,
        ];

        if ($includeVendorId) {
            $payload = ['vendorId' => (int) $vendor->id] + $payload;
        }

        return $payload;
    }

    private function finalize(Vendor $vendor, array $result, string $action): array
    {
        if ($result['ok'] ?? false) {
            $ledgerId = data_get($result, 'data.id');

            $vendor->forceFill([
                'sales_ledger_id' => is_numeric($ledgerId) ? (int) $ledgerId : $vendor->sales_ledger_id,
                'sales_synced_at' => now(),
            ])->saveQuietly();

            return [
                'ok' => true,
                'skipped' => false,
                'message' => $result['message'] ?? "Vendor payable ledger {$action} on sales.",
                'ledger_id' => $vendor->sales_ledger_id,
            ];
        }

        return [
            'ok' => false,
            'skipped' => (bool) ($result['skipped'] ?? false),
            'message' => $result['message'] ?? "Vendor payable ledger could not be {$action} on sales.",
            'ledger_id' => $vendor->sales_ledger_id,
        ];
    }

    private function failed(Vendor $vendor, string $action, Throwable $exception): array
    {
        Log::warning('Sales vendor ledger sync threw an exception', [
            'vendor_id' => $vendor->id,
            'vendor_code' => $vendor->vendor_code,
            'action' => $action,
            'error' => $exception->getMessage(),
        ]);

        return [
            'ok' => false,
            'skipped' => false,
            'message' => "Sales ledger sync failed: {$exception->getMessage()}",
            'ledger_id' => $vendor->sales_ledger_id,
        ];
    }

    private function skipped(string $message): array
    {
        return [
            'ok' => true,
            'skipped' => true,
            'message' => $message,
            'ledger_id' => null,
        ];
    }



    /**
 * Delete the vendor's payable ledger on sales before the vendor is deleted.
 * Unlike create/update this FAILS CLOSED: ok=false means the vendor delete
 * must be stopped. Sales refuses when the ledger has transactions.
 *
 * Result: {ok, skipped, blocked, message, ledger_id}
 */
public function syncOnDelete(Vendor $vendor): array
{
    if (!$this->client->isConfigured()) {
        return $this->skipped('Sales ledger sync is disabled (SALES_SYNC_ENABLED=false).') + ['blocked' => false];
    }

    if (!$vendor->sales_ledger_id) {
        return $this->skipped('Vendor has no sales ledger.') + ['blocked' => false];
    }

    try {
        $result = $this->client->deleteVendorLedger((int) $vendor->sales_ledger_id);

        if (($result['ok'] ?? false) || ($result['not_found'] ?? false)) {
            return [
                'ok' => true,
                'skipped' => false,
                'blocked' => false,
                'message' => 'Vendor payable ledger deleted on sales.',
                'ledger_id' => $vendor->sales_ledger_id,
            ];
        }

        if ($result['blocked'] ?? false) {
            return [
                'ok' => false,
                'skipped' => false,
                'blocked' => true,
                'message' => $result['message']
                    ?? 'This vendor ledger has transactions, so the vendor cannot be deleted.',
                'ledger_id' => $vendor->sales_ledger_id,
            ];
        }

        return [
            'ok' => false,
            'skipped' => false,
            'blocked' => false,
            'message' => 'Accounts system returned an error. Vendor was not deleted.',
            'ledger_id' => $vendor->sales_ledger_id,
        ];
    } catch (Throwable $exception) {
        Log::warning('Sales vendor ledger delete threw an exception', [
            'vendor_id' => $vendor->id,
            'ledger_id' => $vendor->sales_ledger_id,
            'error' => $exception->getMessage(),
        ]);

        return [
            'ok' => false,
            'skipped' => false,
            'blocked' => false,
            'message' => 'Could not reach the accounts system. Vendor was not deleted.',
            'ledger_id' => $vendor->sales_ledger_id,
        ];
    }
}
}
