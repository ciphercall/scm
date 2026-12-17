<?php

namespace App\Console\Commands;

use App\Models\Category;
use App\Models\ChildCategory;
use App\Models\Product;
use App\Models\ProductAllowedUom;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\SubCategory;
use App\Models\Unit;
use App\Services\StockService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class ImportNewProductsFromSheet extends Command
{
    protected $signature = 'scm:import-new-products
                            {csv? : Absolute path to new_products_import.csv}
                            {--dry-run : Resolve and report without writing}
                            {--stock-only : Only set Central Office good stock from good_qty; never touch products/productId}
                            {--company-id=3 : Company id for masters and stock}
                            {--sector=Central Office(Farm) : Sector name for stock}';

    protected $description = 'Upsert New Products sheet CSV: create or update products, units, hierarchy, good stock';

    public function handle(StockService $stockService): int
    {
        $csv = $this->argument('csv') ?: base_path('storage/app/new_products_import.csv');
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

        $rows = $this->readCsv($csv);
        if ($rows === []) {
            $this->warn('No data rows found.');

            return self::SUCCESS;
        }

        $this->info('Parsed '.count($rows)." product rows from {$csv}");
        $this->info("Target sector id={$sector->id} companyId={$companyId}");

        if ($this->option('stock-only')) {
            return $this->handleStockOnly($rows, $companyId, $sector, $stockService, $dryRun);
        }

        $created = 0;
        $updated = 0;
        $unitsCreated = 0;
        $hierarchyCreated = 0;
        $remaps = 0;
        $errors = 0;

        if ($dryRun) {
            foreach ($rows as $index => $row) {
                try {
                    $plan = $this->planRow($row, $companyId);
                    if ($plan['unit_created']) {
                        $unitsCreated++;
                    }
                    if ($plan['hierarchy_created']) {
                        $hierarchyCreated++;
                    }
                    if ($plan['remapped']) {
                        $remaps++;
                        $this->line(
                            'REMAP '.$row['product_name']
                            .' excel_cat='.$row['category']
                            .' -> db_cat='.$plan['category_name']
                        );
                    }
                    $action = $plan['exists'] ? 'UPDATE' : 'CREATE';
                    if ($plan['exists']) {
                        $updated++;
                    } else {
                        $created++;
                    }
                    $this->line(
                        $action.' '.$row['product_name']
                        .($plan['exists'] ? ' ('.$plan['productId'].')' : '')
                        .' | '.$plan['category_name'].' / '.$plan['sub_name'].' / '.$plan['child_name']
                        .' | uom='.$plan['unit_name']
                        .' | price='.$row['base_price']
                        .' | good_qty='.$row['good_qty']
                    );
                } catch (Throwable $e) {
                    $errors++;
                    $this->error('Row '.($index + 2).': '.$e->getMessage());
                }
            }

            $this->table(
                ['metric', 'count'],
                [
                    ['would_create_products', $created],
                    ['would_update_products', $updated],
                    ['would_create_units', $unitsCreated],
                    ['would_create_hierarchy', $hierarchyCreated],
                    ['category_remaps', $remaps],
                    ['errors', $errors],
                ]
            );

            return $errors > 0 ? self::FAILURE : self::SUCCESS;
        }

        DB::beginTransaction();
        try {
            foreach ($rows as $index => $row) {
                try {
                    $result = $this->importRow($row, $companyId, $sector, $stockService);
                    if ($result['unit_created']) {
                        $unitsCreated++;
                    }
                    if ($result['hierarchy_created']) {
                        $hierarchyCreated++;
                    }
                    if ($result['remapped']) {
                        $remaps++;
                        $this->line(
                            'REMAP '.$row['product_name']
                            .' excel_cat='.$row['category']
                            .' -> db_cat='.$result['category_name']
                        );
                    }
                    if ($result['updated']) {
                        $updated++;
                        $this->line(
                            'UPDATED '.$result['productId'].' '.$row['product_name']
                            .' qty='.$row['good_qty']
                        );
                    } else {
                        $created++;
                        $this->line(
                            'CREATED '.$result['productId'].' '.$row['product_name']
                            .' qty='.$row['good_qty']
                        );
                    }
                } catch (Throwable $e) {
                    $errors++;
                    $this->error('Row '.($index + 2).' ('.$row['product_name'].'): '.$e->getMessage());
                    throw $e;
                }
            }

            if ($errors > 0) {
                DB::rollBack();
                $this->error("Rolled back due to {$errors} error(s).");

                return self::FAILURE;
            }

            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            $this->error('Import failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->table(
            ['metric', 'count'],
            [
                ['created_products', $created],
                ['updated_products', $updated],
                ['created_units', $unitsCreated],
                ['created_hierarchy', $hierarchyCreated],
                ['category_remaps', $remaps],
            ]
        );

        return self::SUCCESS;
    }

    /**
     * Restore good stock from CSV only — never create/update product masters or productId.
     *
     * @param  list<array<string, string>>  $rows
     */
    private function handleStockOnly(
        array $rows,
        int $companyId,
        Sector $sector,
        StockService $stockService,
        bool $dryRun,
    ): int {
        $this->info('Mode: --stock-only (no productId / master field changes)');

        $synced = 0;
        $missing = 0;
        $errors = 0;
        $gt0 = 0;

        $beforeIds = [];
        foreach ($rows as $row) {
            $p = Product::query()
                ->where('companyId', $companyId)
                ->whereRaw('LOWER("productName") = ?', [mb_strtolower($row['product_name'])])
                ->whereNull('deleted_at')
                ->first(['id', 'productId', 'productName', 'basePrice', 'unitId']);
            if ($p) {
                $beforeIds[$p->id] = (string) $p->productId;
            }
        }

        $runner = function () use (
            $rows,
            $companyId,
            $sector,
            $stockService,
            $dryRun,
            &$synced,
            &$missing,
            &$errors,
            &$gt0
        ) {
            foreach ($rows as $index => $row) {
                try {
                    $product = Product::query()
                        ->where('companyId', $companyId)
                        ->whereRaw('LOWER("productName") = ?', [mb_strtolower($row['product_name'])])
                        ->whereNull('deleted_at')
                        ->first();

                    if (! $product) {
                        $missing++;
                        $this->warn('MISSING product (skipped): '.$row['product_name']);
                        continue;
                    }

                    $qty = (float) $row['good_qty'];
                    if ($qty > 0) {
                        $gt0++;
                    }

                    $unit = $product->unitId
                        ? Unit::query()->find($product->unitId)
                        : null;
                    if (! $unit) {
                        $errors++;
                        $this->error(
                            'Row '.($index + 2).' ('.$row['product_name']
                            .'): product has no unitId; cannot set stock uom'
                        );
                        continue;
                    }

                    $unitCost = (float) ($product->basePrice ?? 0);

                    if ($dryRun) {
                        $this->line(
                            'STOCK '.$product->productId.' '.$product->productName
                            .' -> good_qty='.$row['good_qty']
                        );
                        $synced++;
                        continue;
                    }

                    $this->syncGoodStock(
                        $stockService,
                        $product,
                        $sector,
                        $companyId,
                        $unit,
                        $qty,
                        $unitCost
                    );

                    // Ensure product row was not dirtied
                    $product->refresh();
                    $this->line(
                        'STOCK '.$product->productId.' '.$product->productName
                        .' qty='.$row['good_qty']
                    );
                    $synced++;
                } catch (Throwable $e) {
                    $errors++;
                    $this->error('Row '.($index + 2).' ('.$row['product_name'].'): '.$e->getMessage());
                    if (! $dryRun) {
                        throw $e;
                    }
                }
            }
        };

        if ($dryRun) {
            $runner();
            $this->table(
                ['metric', 'count'],
                [
                    ['would_sync_stock', $synced],
                    ['would_sync_qty_gt_0', $gt0],
                    ['missing_products', $missing],
                    ['errors', $errors],
                ]
            );

            return $errors > 0 ? self::FAILURE : self::SUCCESS;
        }

        DB::beginTransaction();
        try {
            $runner();
            if ($errors > 0) {
                DB::rollBack();
                $this->error("Rolled back due to {$errors} error(s).");

                return self::FAILURE;
            }
            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            $this->error('Stock-only import failed: '.$e->getMessage());

            return self::FAILURE;
        }

        // Verify productIds unchanged for matched rows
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
                ['missing_products', $missing],
                ['productId_changes', $changedIds],
            ]
        );

        return ($errors > 0 || $changedIds > 0) ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @return list<array<string, string>>
     */
    private function readCsv(string $path): array
    {
        $handle = fopen($path, 'r');
        if ($handle === false) {
            throw new \RuntimeException("Cannot open {$path}");
        }

        $header = fgetcsv($handle);
        if ($header === false) {
            fclose($handle);

            return [];
        }
        $header = array_map(static fn ($h) => trim((string) $h), $header);

        $rows = [];
        while (($data = fgetcsv($handle)) !== false) {
            if (count(array_filter($data, static fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $row = [];
            foreach ($header as $i => $key) {
                $row[$key] = trim((string) ($data[$i] ?? ''));
            }
            if (($row['product_name'] ?? '') === '') {
                continue;
            }
            if (($row['good_qty'] ?? '') === '') {
                $row['good_qty'] = '0';
            }
            if (($row['base_price'] ?? '') === '') {
                $row['base_price'] = '0';
            }
            $rows[] = $row;
        }
        fclose($handle);

        return $rows;
    }

    /**
     * @param  array<string, string>  $row
     * @return array<string, mixed>
     */
    private function planRow(array $row, int $companyId): array
    {
        $existing = Product::query()
            ->where('companyId', $companyId)
            ->whereRaw('LOWER("productName") = ?', [mb_strtolower($row['product_name'])])
            ->whereNull('deleted_at')
            ->first();

        [$unit, $unitCreated] = $this->resolveUnit($row['uom'], $companyId, false);
        [$category, $sub, $child, $hierarchyCreated, $remapped] = $this->resolveHierarchy($row, $companyId, false);

        return [
            'exists' => (bool) $existing,
            'productId' => $existing?->productId,
            'unit_created' => $unitCreated,
            'hierarchy_created' => $hierarchyCreated,
            'remapped' => $remapped,
            'unit_name' => $unit?->name ?? $row['uom'],
            'category_name' => $category?->name ?? $row['category'],
            'sub_name' => $sub?->subCategoryName ?? $row['sub_category'],
            'child_name' => $child?->childCategoryName ?? $row['child_category'],
        ];
    }

    /**
     * @param  array<string, string>  $row
     * @return array<string, mixed>
     */
    private function importRow(array $row, int $companyId, Sector $sector, StockService $stockService): array
    {
        $existing = Product::query()
            ->where('companyId', $companyId)
            ->whereRaw('LOWER("productName") = ?', [mb_strtolower($row['product_name'])])
            ->whereNull('deleted_at')
            ->first();

        [$unit, $unitCreated] = $this->resolveUnit($row['uom'], $companyId, true);
        [$category, $sub, $child, $hierarchyCreated, $remapped] = $this->resolveHierarchy($row, $companyId, true);

        $qty = (float) $row['good_qty'];
        $unitCost = (float) $row['base_price'];

        if ($existing) {
            $existing->basePrice = $unitCost;
            $existing->categoryId = $category->id;
            $existing->subCategoryId = $sub->id;
            $existing->childCategoryId = $child->id;
            $existing->unitId = $unit->id;
            $existing->defaultPurchaseUomId = $unit->id;
            $existing->defaultIssueUomId = $unit->id;
            $existing->defaultTransferUomId = $unit->id;
            $existing->defaultSaleUomId = $unit->id;
            if ($existing->status !== 'approved') {
                $existing->status = 'approved';
            }
            $existing->save();

            ProductAllowedUom::query()->firstOrCreate([
                'productId' => $existing->id,
                'unitId' => $unit->id,
            ]);

            $this->syncGoodStock($stockService, $existing, $sector, $companyId, $unit, $qty, $unitCost);

            return [
                'updated' => true,
                'unit_created' => $unitCreated,
                'hierarchy_created' => $hierarchyCreated,
                'remapped' => $remapped,
                'productId' => $existing->productId,
                'category_name' => $category->name,
            ];
        }

        $product = Product::create([
            'productName' => $row['product_name'],
            'productType' => 'material',
            'basePrice' => $unitCost,
            'companyId' => $companyId,
            'categoryId' => $category->id,
            'subCategoryId' => $sub->id,
            'childCategoryId' => $child->id,
            'unitId' => $unit->id,
            'defaultPurchaseUomId' => $unit->id,
            'defaultIssueUomId' => $unit->id,
            'defaultTransferUomId' => $unit->id,
            'defaultSaleUomId' => $unit->id,
            'status' => 'approved',
        ]);

        ProductAllowedUom::query()->firstOrCreate([
            'productId' => $product->id,
            'unitId' => $unit->id,
        ]);

        $this->syncGoodStock($stockService, $product, $sector, $companyId, $unit, $qty, $unitCost);

        return [
            'updated' => false,
            'unit_created' => $unitCreated,
            'hierarchy_created' => $hierarchyCreated,
            'remapped' => $remapped,
            'productId' => $product->productId,
            'category_name' => $category->name,
        ];
    }

    private function syncGoodStock(
        StockService $stockService,
        Product $product,
        Sector $sector,
        int $companyId,
        Unit $unit,
        float $qty,
        float $unitCost,
    ): void {
        $stock = $stockService->getOrCreateStock([
            'productId' => $product->id,
            'sectorId' => $sector->id,
            'companyId' => $companyId,
            'uomId' => $unit->id,
            'unitCost' => $unitCost,
            'stockCondition' => Stock::CONDITION_GOOD,
            'stockPool' => Stock::POOL_AVAILABLE,
            'status' => 'available',
            'batchNo' => null,
            'lotNo' => null,
        ]);

        // Set (replace) quantities to sheet values — do not add.
        $stock->quantity = $qty;
        $stock->reservedQty = min((float) ($stock->reservedQty ?? 0), $qty);
        $stock->availableQty = max(0, $qty - (float) $stock->reservedQty);
        $stock->unitCost = $unitCost;
        $stock->totalValue = $qty * $unitCost;
        $stock->bookValue = $qty * $unitCost;
        $stock->uomId = $unit->id;
        $stock->stockCondition = Stock::CONDITION_GOOD;
        $stock->stockPool = Stock::POOL_AVAILABLE;
        $stock->status = 'available';
        if ($qty > 0) {
            $stock->acquiredAt = $stock->acquiredAt ?? now()->toDateString();
            $stock->originalUnitCost = $stock->originalUnitCost ?? $unitCost;
        }
        $stock->lastMovementType = 'sheet_import_set';
        $stock->lastMovementAt = now();
        $stock->save();
    }

    /**
     * @return array{0: Unit, 1: bool}
     */
    private function resolveUnit(string $name, int $companyId, bool $persist): array
    {
        $name = trim($name);
        if ($name === '') {
            throw new \InvalidArgumentException('Missing uom');
        }

        $unit = Unit::query()
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->first();

        if ($unit) {
            return [$unit, false];
        }

        if (! $persist) {
            $stub = new Unit(['name' => $name]);

            return [$stub, true];
        }

        $unit = Unit::create([
            'name' => $name,
            'companyId' => $companyId,
            'status' => 'active',
            'qty' => 1,
        ]);

        return [$unit, true];
    }

    /**
     * Prefer exact sub+child match (may remap excel category). Create path if missing.
     *
     * @param  array<string, string>  $row
     * @return array{0: Category, 1: SubCategory, 2: ChildCategory, 3: bool, 4: bool}
     */
    private function resolveHierarchy(array $row, int $companyId, bool $persist): array
    {
        $excelCategory = trim($row['category']);
        $subName = trim($row['sub_category']);
        $childName = trim($row['child_category']);

        if ($subName === '' || $childName === '') {
            throw new \InvalidArgumentException('Missing sub_category or child_category');
        }

        $child = ChildCategory::query()
            ->where('childCategoryName', $childName)
            ->whereNull('deleted_at')
            ->whereHas('subCategory', function ($q) use ($subName) {
                $q->where('subCategoryName', $subName)->whereNull('deleted_at');
            })
            ->with(['subCategory.category'])
            ->first();

        if ($child && $child->subCategory && $child->subCategory->category) {
            $remapped = strcasecmp($child->subCategory->category->name, $excelCategory) !== 0;

            return [$child->subCategory->category, $child->subCategory, $child, false, $remapped];
        }

        if (! $persist) {
            $cat = new Category(['name' => $excelCategory]);
            $sub = new SubCategory(['subCategoryName' => $subName]);
            $ch = new ChildCategory(['childCategoryName' => $childName]);

            return [$cat, $sub, $ch, true, false];
        }

        $category = Category::query()
            ->where('name', $excelCategory)
            ->where('companyId', $companyId)
            ->whereNull('deleted_at')
            ->first();

        if (! $category) {
            $category = Category::create([
                'name' => $excelCategory,
                'companyId' => $companyId,
                'status' => 'active',
            ]);
        }

        $sub = SubCategory::query()
            ->where('subCategoryName', $subName)
            ->where('categoryId', $category->id)
            ->whereNull('deleted_at')
            ->first();

        if (! $sub) {
            $sub = SubCategory::create([
                'subCategoryName' => $subName,
                'categoryId' => $category->id,
                'status' => 'active',
            ]);
        }

        $child = ChildCategory::query()
            ->where('childCategoryName', $childName)
            ->where('subCategoryId', $sub->id)
            ->whereNull('deleted_at')
            ->first();

        if (! $child) {
            $child = ChildCategory::create([
                'childCategoryName' => $childName,
                'subCategoryId' => $sub->id,
                'status' => 'active',
            ]);
        }

        return [$category, $sub, $child, true, false];
    }
}
