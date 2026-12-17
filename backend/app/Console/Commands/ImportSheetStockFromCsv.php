<?php

namespace App\Console\Commands;

use App\Models\Product;
use App\Models\Sector;
use App\Services\StockService;
use App\Support\SectorStockProductMatcher;
use App\Support\SectorStockRowNormalizer;
use App\Support\SectorStockSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class ImportSheetStockFromCsv extends Command
{
    protected $signature = 'scm:import-sheet-stock
                            {csv? : Absolute path to sheet1_stock_import.csv}
                            {--dry-run : Resolve and report without writing}
                            {--company-id=3 : Company id for product lookup and stock}
                            {--sector=Central Office(Farm) : Sector name for stock}';

    protected $description = 'Set good stock qty from Sheet1 CSV (oldProductId-first matcher; strict)';

    public function handle(
        StockService $stockService,
        SectorStockProductMatcher $matcher,
        SectorStockSyncService $syncService,
    ): int {
        $csv = $this->argument('csv') ?: base_path('storage/app/sheet1_stock_import.csv');
        if (! is_readable($csv)) {
            $this->error("CSV not readable: {$csv}");

            return self::FAILURE;
        }

        $companyId = (int) $this->option('company-id');
        $sectorName = (string) $this->option('sector');
        $dryRun = (bool) $this->option('dry-run');

        $sector = Sector::query()
            ->where('name', $sectorName)
            ->whereNull('deleted_at')
            ->first();

        if (! $sector) {
            $this->error("Sector not found: {$sectorName}");

            return self::FAILURE;
        }

        $rows = SectorStockRowNormalizer::readCsv($csv);
        foreach ($rows as &$row) {
            if ($row['sector_tab'] === '') {
                $row['sector_tab'] = $sectorName;
            }
        }
        unset($row);

        if ($rows === []) {
            $this->warn('No data rows found.');

            return self::SUCCESS;
        }

        $this->info('Parsed '.count($rows)." stock rows from {$csv}");
        $this->info("Target sector id={$sector->id} companyId={$companyId}");
        $this->info('Mode: good stock only (strict match; oldProductId first)');

        [$resolved, $unresolved] = $matcher->resolve($rows, $companyId);

        foreach ($unresolved as $item) {
            $this->error($item['message']);
        }

        if ($unresolved !== []) {
            $this->error(count($unresolved).' row(s) could not be matched.');

            return self::FAILURE;
        }

        $gt0 = 0;
        $beforeIds = [];
        foreach ($resolved as $item) {
            $product = $item['product'];
            $beforeIds[$product->id] = (string) $product->productId;
            if ((float) $item['row']['good_qty'] > 0) {
                $gt0++;
            }
            $this->line(
                ($dryRun ? 'WOULD ' : '')
                .'STOCK '.$product->productId.' '.$product->productName
                .' sku='.($item['row']['product_sku'] ?: '-')
                .' qty='.$item['row']['good_qty']
                .' ['.$item['rule'].']'
            );
        }

        if ($dryRun) {
            $this->table(
                ['metric', 'count'],
                [
                    ['would_sync_stock', count($resolved)],
                    ['would_sync_qty_gt_0', $gt0],
                    ['unmatched', 0],
                ]
            );

            return self::SUCCESS;
        }

        $synced = 0;
        DB::beginTransaction();
        try {
            foreach ($resolved as $item) {
                $syncService->syncGoodOnly(
                    $stockService,
                    $item['product'],
                    $sector,
                    $companyId,
                    (float) $item['row']['good_qty'],
                    'sheet_import_set',
                    $item['row']['batch_no'] ?? null,
                    $item['row']['lot_no'] ?? null,
                    $item['row']['serial_no'] ?? null,
                );
                $synced++;
            }
            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            $this->error('Sheet stock import failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $changedIds = 0;
        foreach ($beforeIds as $id => $oldPid) {
            $current = Product::query()->where('id', $id)->value('productId');
            if ((string) $current !== $oldPid) {
                $changedIds++;
                $this->error("productId changed for id={$id}: {$oldPid} -> {$current}");
            }
        }

        $this->table(
            ['metric', 'count'],
            [
                ['synced_stock', $synced],
                ['synced_qty_gt_0', $gt0],
                ['productId_changes', $changedIds],
            ]
        );

        return $changedIds > 0 ? self::FAILURE : self::SUCCESS;
    }
}
