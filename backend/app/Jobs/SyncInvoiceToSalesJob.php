<?php

namespace App\Jobs;

use App\Models\SupplierInvoice;
use App\Services\SalesPurchaseInvoiceSyncService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Retry posting an SCM supplier invoice to the SCM Accounts (sales) table.
 *
 * Dispatched by SalesPurchaseInvoiceSyncService on transient sales-API
 * failures. The posting is idempotent (GET /api/sales/transactions by
 * voucherNo/voucherType is checked first), so retries and re-dispatch are safe.
 */
class SyncInvoiceToSalesJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 60;

    public const MAX_ATTEMPTS = 5;

    public const RETRY_DELAY_SECONDS = 600;

    public function __construct(
        public readonly int $invoiceId,
        public readonly int $attempt = 1,
    ) {
    }

    public function handle(SalesPurchaseInvoiceSyncService $sync): void
    {
        // Strict approval: legacy queued jobs must not post independently.
        Log::info('Independent invoice sync disabled by strict approval policy', [
            'invoice_id' => $this->invoiceId,
        ]);
    }

    public function failed(Throwable $exception): void
    {
        Log::warning('Sales invoice sync job threw', [
            'invoice_id' => $this->invoiceId,
            'error' => $exception->getMessage(),
        ]);
    }
}
