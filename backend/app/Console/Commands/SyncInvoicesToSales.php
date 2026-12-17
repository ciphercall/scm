<?php

namespace App\Console\Commands;

use App\Models\SupplierInvoice;
use App\Services\SalesPurchaseInvoiceSyncService;
use Illuminate\Console\Command;
use Throwable;

class SyncInvoicesToSales extends Command
{
    protected $signature = 'scm:sync-invoices-to-sales
                            {--invoice= : Sync a single supplier invoice id}
                            {--vendor= : Only sync invoices for this vendor id}
                            {--status= : Comma-separated invoice statuses to sync (default: approved,scheduled_for_payment,partially_paid,fully_paid)}
                            {--dry-run : Print the payload that would be sent without calling the sales API}
                            {--resync : Clear any stored sales_transaction_id and re-check idempotency via the API}
                            {--chunk=200 : Invoices per chunk}';

    protected $description = 'Push approved SCM supplier invoices to the sales (SCM Accounts) transactions table';

    public function handle(SalesPurchaseInvoiceSyncService $sync): int
    {
        if (!$this->option('dry-run') && !$sync->isEnabled()) {
            $this->error('Sales purchase-invoice sync is disabled (SALES_SYNC_ENABLED=false).');

            return self::FAILURE;
        }

        $statuses = $this->resolveStatuses();

        $query = SupplierInvoice::query()
            ->whereIn('status', $statuses)
            ->orderBy('id');

        if ($invoiceId = $this->option('invoice')) {
            $query->where('id', (int) $invoiceId);
        }

        if ($vendorId = $this->option('vendor')) {
            $query->where('vendorId', (int) $vendorId);
        }

        if (!$this->option('resync') && !$this->option('invoice')) {
            $query->whereNull('sales_transaction_id');
        }

        $total = (clone $query)->count();
        $this->info("Invoices to sync: {$total}");

        if ($total === 0) {
            return self::SUCCESS;
        }

        $synced = 0;
        $failed = 0;
        $skipped = 0;
        $chunkSize = max(1, (int) $this->option('chunk'));

        $bar = $this->output->createProgressBar($total);
        $bar->start();

        $query->chunkById($chunkSize, function ($invoices) use ($sync, $bar, &$synced, &$failed, &$skipped) {
            foreach ($invoices as $invoice) {
                try {
                    if ($this->option('dry-run')) {
                        $this->newLine();
                        $this->line(
                            "invoice #{$invoice->id} {$invoice->invoiceNo} → " .
                            json_encode($sync->dryRunPayload($invoice))
                        );
                        $skipped++;
                        $bar->advance();
                        continue;
                    }

                    if ($this->option('resync')) {
                        $invoice->forceFill([
                            'sales_transaction_id' => null,
                            'sales_synced_at' => null,
                        ])->saveQuietly();
                    }

                    $result = $sync->synced($invoice);

                    if ($result['ok'] ?? false) {
                        if ($result['skipped'] ?? false) {
                            $skipped++;
                        } else {
                            $synced++;
                        }
                    } else {
                        $failed++;
                        $this->newLine();
                        $this->warn("invoice #{$invoice->id} {$invoice->invoiceNo}: {$result['message']}");
                    }
                } catch (Throwable $exception) {
                    $failed++;
                    $this->newLine();
                    $this->error("invoice #{$invoice->id}: {$exception->getMessage()}");
                }

                $bar->advance();
            }
        });

        $bar->finish();
        $this->newLine(2);
        $this->info("Done. synced={$synced} failed={$failed} skipped={$skipped}");

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }

    private function resolveStatuses(): array
    {
        $default = ['approved', 'scheduled_for_payment', 'partially_paid', 'fully_paid'];
        $status = $this->option('status');

        if ($status === null) {
            return $default;
        }

        return array_values(array_filter(array_map('trim', explode(',', $status))));
    }
}
