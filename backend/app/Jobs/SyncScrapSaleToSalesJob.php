<?php

namespace App\Jobs;

use App\Models\ScrapSale;
use App\Services\ScrapSaleSalesSyncService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Post a confirmed SCM scrap sale to the SCM Accounts (sales) wastage dealer
 * ledger. The sync is idempotent (dealer ledger update->create, transaction
 * looked up by voucherNo/voucherType first), so retries are safe. Like the
 * invoice/vendor jobs, it re-dispatches itself with a delay because the sync
 * service never throws.
 */
class SyncScrapSaleToSalesJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 60;

    public const MAX_ATTEMPTS = 5;

    public const RETRY_DELAY_SECONDS = 600;

    public function __construct(
        public readonly int $scrapSaleId,
        public readonly int $attempt = 1,
    ) {
    }

    public function handle(ScrapSaleSalesSyncService $sync): void
    {
        $sale = ScrapSale::query()->find($this->scrapSaleId);

        if (!$sale) {
            Log::info('Sales scrap sale sync skipped: sale missing', ['scrap_sale_id' => $this->scrapSaleId]);

            return;
        }

        $result = $sync->synced($sale);

        if (!($result['ok'] ?? false) && !($result['skipped'] ?? false)) {
            if ($this->attempt < self::MAX_ATTEMPTS) {
                self::dispatch($this->scrapSaleId, $this->attempt + 1)
                    ->delay(now()->addSeconds(self::RETRY_DELAY_SECONDS));

                Log::warning('Sales scrap sale sync failed; re-queued with delay', [
                    'scrap_sale_id' => $this->scrapSaleId,
                    'sale_no' => $sale->saleNo,
                    'attempt' => $this->attempt,
                    'message' => $result['message'] ?? null,
                ]);

                return;
            }

            Log::warning('Sales scrap sale sync job failed', [
                'scrap_sale_id' => $this->scrapSaleId,
                'sale_no' => $sale->saleNo,
                'attempt' => $this->attempt,
                'message' => $result['message'] ?? null,
            ]);
        }
    }

    public function failed(Throwable $exception): void
    {
        Log::warning('Sales scrap sale sync job threw', [
            'scrap_sale_id' => $this->scrapSaleId,
            'error' => $exception->getMessage(),
        ]);
    }
}
