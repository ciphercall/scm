<?php

namespace App\Console\Commands;

use App\Services\StockLedgerService;
use Illuminate\Console\Command;

class RecalculateStockLedgerBalances extends Command
{
    protected $signature = 'stock-ledger:recalculate-balances
                            {--product-id= : Limit to a single product id}
                            {--sector-id= : Limit to a single sector id (requires --product-id)}';

    protected $description = 'Recalculate live-stock in/out quantities and running balances in stock_ledgers';

    public function handle(StockLedgerService $ledgerService): int
    {
        $productId = $this->option('product-id');
        $sectorId = $this->option('sector-id');

        if ($sectorId !== null && $productId === null) {
            $this->error('--sector-id requires --product-id.');

            return self::FAILURE;
        }

        if ($productId !== null) {
            if ($sectorId !== null) {
                $ledgerService->recalculateBalances((int) $productId, (int) $sectorId);
                $this->info(sprintf(
                    'Recalculated ledger balances for product %d, sector %d.',
                    $productId,
                    $sectorId
                ));
            } else {
                $pairs = \App\Models\StockLedger::query()
                    ->where('productId', (int) $productId)
                    ->select('sectorId')
                    ->distinct()
                    ->pluck('sectorId');

                foreach ($pairs as $pairSectorId) {
                    $ledgerService->recalculateBalances((int) $productId, (int) $pairSectorId);
                }

                $this->info(sprintf(
                    'Recalculated ledger balances for product %d across %d sector(s).',
                    $productId,
                    $pairs->count()
                ));
            }

            return self::SUCCESS;
        }

        $count = $ledgerService->recalculateAllBalances();
        $this->info("Recalculated ledger balances for {$count} product/sector pair(s).");

        return self::SUCCESS;
    }
}
