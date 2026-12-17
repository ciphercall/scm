<?php

namespace App\Console\Commands;

use App\Models\ScrapSale;
use App\Services\ScrapSaleSalesSyncService;
use Illuminate\Console\Command;
use Throwable;

class SyncScrapSalesToSales extends Command
{
    protected $signature = 'scm:sync-scrap-sales-to-sales
                            {--sale= : Sync a single scrap sale id}
                            {--all : Also re-check sales that were already synced}
                            {--chunk=100 : Sales per chunk}';

    protected $description = 'Post confirmed SCM scrap sales (not yet synced) to the sales (SCM Accounts) wastage dealer ledger';

    public function handle(ScrapSaleSalesSyncService $sync): int
    {
        $query = ScrapSale::query()
            ->whereIn('status', ['confirmed', 'delivered', 'paid'])
            ->whereNotNull('wastageDealerId')
            ->orderBy('id');

        if ($saleId = $this->option('sale')) {
            $query->where('id', (int) $saleId);
        } elseif (!$this->option('all')) {
            $query->whereNull('sales_synced_at');
        }

        $total = (clone $query)->count();
        $this->info("Scrap sales to sync: {$total}");

        $synced = $failed = $skipped = 0;

        $query->chunkById(max(1, (int) $this->option('chunk')), function ($sales) use ($sync, &$synced, &$failed, &$skipped) {
            foreach ($sales as $sale) {
                try {
                    $result = $sync->synced($sale);
                } catch (Throwable $exception) {
                    $failed++;
                    $this->error("sale #{$sale->id} {$sale->saleNo}: {$exception->getMessage()}");
                    continue;
                }

                if ($result['skipped'] ?? false) {
                    $skipped++;
                    $this->line("sale #{$sale->id} {$sale->saleNo}: skipped - {$result['message']}");
                } elseif ($result['ok'] ?? false) {
                    $synced++;
                    $this->line("sale #{$sale->id} {$sale->saleNo}: {$result['message']}");
                } else {
                    $failed++;
                    $this->warn("sale #{$sale->id} {$sale->saleNo}: {$result['message']}");
                }
            }
        });

        $this->info("Done. synced={$synced} failed={$failed} skipped={$skipped}");

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }
}