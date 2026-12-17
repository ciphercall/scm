<?php

namespace App\Console\Commands;

use App\Models\Sector;
use App\Services\StockService;
use App\Support\SectorNameResolver;
use App\Support\SectorStockProductMatcher;
use App\Support\SectorStockRowNormalizer;
use App\Support\SectorStockSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class ImportSectorStockFromCsv extends Command
{
    protected $signature = 'scm:import-sector-stock
                            {csv? : Absolute path to sector_stock_import.csv}
                            {--dry-run : Resolve and report without writing}
                            {--company-id= : Company id (defaults to resolved sector company)}
                            {--sector-map= : Manual tab=id pairs e.g. "1-4 Shade=29;Central Office(Farm)=3"}
                            {--old-id-map= : Excel code=products.id pairs e.g. "G1044=1910"}
                            {--strict : Abort when any product row cannot be matched}';

    protected $description = 'Set good available + used in-custody stock from per-sector CSV (oldProductId match first)';

    public function handle(
        StockService $stockService,
        SectorNameResolver $sectorResolver,
        SectorStockProductMatcher $matcher,
        SectorStockSyncService $syncService,
    ): int {
        $csv = $this->argument('csv') ?: base_path('storage/app/sector_stock_import.csv');
        if (! is_readable($csv)) {
            $this->error("CSV not readable: {$csv}");

            return self::FAILURE;
        }

        $dryRun = (bool) $this->option('dry-run');
        $strict = (bool) $this->option('strict');
        $manualMap = $sectorResolver->parseSectorMapOption((string) $this->option('sector-map'));
        $oldIdMap = SectorStockRowNormalizer::parseOldIdMapOption((string) $this->option('old-id-map'));
        $rows = SectorStockRowNormalizer::readCsv($csv);

        if ($rows === []) {
            $this->warn('No data rows found.');

            return self::SUCCESS;
        }

        $tabNames = array_values(array_unique(array_map(
            static fn (array $row) => $row['sector_tab'],
            $rows
        )));

        if ($tabNames === [0 => ''] || (count($tabNames) === 1 && $tabNames[0] === '')) {
            $this->error('CSV rows missing sector_tab / sector column.');

            return self::FAILURE;
        }

        $sectorResult = $sectorResolver->resolveTabs($tabNames, $manualMap);
        foreach ($sectorResult['errors'] as $error) {
            $this->error($error);
        }

        if ($sectorResult['errors'] !== []) {
            $this->error('Sector resolution failed. Fix mapping or use --sector-map.');

            return self::FAILURE;
        }

        /** @var array<string, Sector> $tabSectors */
        $tabSectors = $sectorResult['resolved'];
        foreach ($tabNames as $tab) {
            if ($tab === '') {
                continue;
            }
            if (! isset($tabSectors[$tab])) {
                $this->error("Sector not resolved for tab \"{$tab}\"");

                return self::FAILURE;
            }
            $sector = $tabSectors[$tab];
            $pick = $sectorResolver->pickSectorForTab($tab, collect([$sector]));
            $this->info($pick['message']);
        }

        $companyOption = $this->option('company-id');
        $defaultCompanyId = (int) (collect($tabSectors)->first()->companyId ?? 3);
        $companyId = $companyOption !== null && $companyOption !== ''
            ? (int) $companyOption
            : $defaultCompanyId;

        $this->info('Parsed '.count($rows)." stock rows from {$csv}");
        $this->info("companyId={$companyId}");
        $this->info('Mode: set good available + used in-custody stock (replace, not add)');

        $totalSkipped = 0;
        $totalWouldSync = 0;
        $totalSynced = 0;
        $totalQtyAdjusted = 0;

        foreach ($tabNames as $tab) {
            if ($tab === '') {
                continue;
            }
            $sector = $tabSectors[$tab];
            $tabRows = array_values(array_filter(
                $rows,
                static fn (array $row) => $row['sector_tab'] === $tab
            ));

            $this->info("--- Tab \"{$tab}\" sector id={$sector->id} name=\"{$sector->name}\" rows=".count($tabRows));

            [$resolved, $unresolved, $qtyAdjustments] = $matcher->resolve($tabRows, $companyId, $oldIdMap);
            $totalQtyAdjusted += count($qtyAdjustments);

            foreach ($qtyAdjustments as $message) {
                $this->warn($message);
            }

            foreach ($unresolved as $item) {
                $this->warn($item['message']);
                $totalSkipped++;
            }

            if ($strict && $unresolved !== []) {
                $this->error('Strict mode: aborting on unmatched rows.');

                return self::FAILURE;
            }

            foreach ($resolved as $item) {
                $product = $item['product'];
                $row = $item['row'];
                $code = $row['old_product_id'] ?: ($row['product_sku'] ?: '-');
                $totalWouldSync++;
                $this->line(
                    ($dryRun ? 'WOULD ' : '')
                    .'STOCK '.$product->productId.' '.$product->productName
                    .' code='.$code
                    .' good='.$row['good_qty'].' used='.$row['used_qty']
                    .' ['.$item['rule'].']'
                );
            }

            if ($dryRun) {
                continue;
            }

            DB::beginTransaction();
            try {
                foreach ($resolved as $item) {
                    $syncService->syncStockRow(
                        $stockService,
                        $item['product'],
                        $sector,
                        $companyId,
                        (float) $item['row']['good_qty'],
                        (float) $item['row']['used_qty'],
                        'sector_stock_import_set',
                        $item['row']['batch_no'] ?? null,
                        $item['row']['lot_no'] ?? null,
                        $item['row']['serial_no'] ?? null,
                    );
                    $totalSynced++;
                }
                DB::commit();
            } catch (Throwable $e) {
                DB::rollBack();
                $this->error("Import failed for tab \"{$tab}\": ".$e->getMessage());

                return self::FAILURE;
            }
        }

        $this->table(
            ['metric', 'count'],
            [
                ['tabs', count(array_filter($tabNames, static fn ($t) => $t !== ''))],
                ['synced_or_would_sync', $dryRun ? $totalWouldSync : $totalSynced],
                ['skipped_unmatched', $totalSkipped],
                ['total_qty_adjusted', $totalQtyAdjusted],
                ['errors', 0],
            ]
        );

        return self::SUCCESS;
    }
}
