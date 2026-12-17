<?php

namespace App\Console\Commands;

use App\Models\Vendor;
use App\Services\SalesVendorLedgerSyncService;
use Illuminate\Console\Command;
use Throwable;

class SyncVendorsToSalesLedger extends Command
{
    protected $signature = 'scm:sync-vendors-to-sales
                            {--vendor= : Sync a single vendor id}
                            {--company= : Only sync vendors of this company_id}
                            {--dry-run : Print the payload that would be sent without calling the sales API}
                            {--chunk=200 : Vendors per chunk}';

    protected $description = 'Push SCM vendors to the sales (SCM Accounts) vendor payable ledger';

    public function handle(SalesVendorLedgerSyncService $sync): int
    {
        if (!$this->option('dry-run') && !$sync->isEnabled()) {
            $this->error('Sales ledger sync is disabled (SALES_SYNC_ENABLED=false).');

            return self::FAILURE;
        }

        $query = Vendor::query()->orderBy('id');

        if ($vendorId = $this->option('vendor')) {
            $query->where('id', (int) $vendorId);
        }

        if ($companyId = $this->option('company')) {
            $query->where('company_id', (int) $companyId);
        }

        $total = (clone $query)->count();
        $this->info("Vendors to sync: {$total}");

        if ($total === 0) {
            return self::SUCCESS;
        }

        $synced = 0;
        $failed = 0;
        $skipped = 0;
        $chunkSize = max(1, (int) $this->option('chunk'));

        $bar = $this->output->createProgressBar($total);
        $bar->start();

        $query->chunkById($chunkSize, function ($vendors) use ($sync, $bar, &$synced, &$failed, &$skipped) {
            foreach ($vendors as $vendor) {
                try {
                    if ($this->option('dry-run')) {
                        $this->newLine();
                        $this->line(
                            "vendor #{$vendor->id} {$vendor->vendor_code} → " .
                            json_encode($sync->payload($vendor, includeVendorId: true))
                        );
                        $skipped++;
                        $bar->advance();
                        continue;
                    }

                    $result = $sync->synced($vendor);

                    if ($result['ok'] ?? false) {
                        if ($result['skipped'] ?? false) {
                            $skipped++;
                        } else {
                            $synced++;
                        }
                    } else {
                        $failed++;
                        $this->newLine();
                        $this->warn("vendor #{$vendor->id} {$vendor->vendor_code}: {$result['message']}");
                    }
                } catch (Throwable $exception) {
                    $failed++;
                    $this->newLine();
                    $this->error("vendor #{$vendor->id}: {$exception->getMessage()}");
                }

                $bar->advance();
            }
        });

        $bar->finish();
        $this->newLine(2);
        $this->info("Done. synced={$synced} failed={$failed} skipped={$skipped}");

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }
}
