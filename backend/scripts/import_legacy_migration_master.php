<?php

/**
 * Insert-only catalog import from SCM_ERP_Product_Migration_Master.csv.
 * Never UPDATE or DELETE existing categories, subcategories, child categories,
 * units, or products.
 *
 * Skip a CSV row only when companyId=3 already has a live product whose
 * productName matches Product Full Name, or whose description contains
 * "Old Product ID: {csv old id}". Do not skip on Main/Short/Old Product Name
 * (those strings are reused across SKUs). After each create, register only
 * Full Name + Old Product ID for later rows in the same run.
 *
 * Run inside scm-staging-api-1:
 *
 *   php /tmp/import_legacy_migration_master.php /tmp/SCM_ERP_Product_Migration_Master.csv --dry-run
 *   php /tmp/import_legacy_migration_master.php /tmp/SCM_ERP_Product_Migration_Master.csv
 */

use App\Models\Category;
use App\Models\ChildCategory;
use App\Models\Product;
use App\Models\ProductAllowedUom;
use App\Models\SubCategory;
use App\Models\Unit;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$csvPath = null;
$dryRun = false;
$reportPath = '/tmp/migration-master-import-report.json';
$companyId = 3;

foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--dry-run') {
        $dryRun = true;
        continue;
    }
    if (str_starts_with($arg, '--report=')) {
        $reportPath = substr($arg, 9);
        continue;
    }
    if ($csvPath === null && ! str_starts_with($arg, '--')) {
        $csvPath = $arg;
    }
}

if ($csvPath === '' || ! is_readable($csvPath)) {
    fwrite(STDERR, "CSV not readable: {$csvPath}\n");
    exit(1);
}

const UNIT_ALIASES = [
    'kg' => 'kg',
    'bottol' => 'bottle',
    'yeard' => 'yard',
    'douse' => 'dose',
    'pac' => 'pack',
    'gm' => 'gram',
];

function norm(?string $value): string
{
    return mb_strtolower(trim((string) $value));
}

function col(array $row, string $key): string
{
    return trim((string) ($row[$key] ?? ''));
}

function colAny(array $row, array $keys): string
{
    foreach ($keys as $key) {
        $value = col($row, $key);
        if ($value !== '') {
            return $value;
        }
    }

    return '';
}

function readCsv(string $path): array
{
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        throw new RuntimeException("Cannot open CSV: {$path}");
    }

    $first = fgets($handle);
    if ($first === false) {
        fclose($handle);

        return [];
    }
    $first = preg_replace('/^\xEF\xBB\xBF/', '', $first);
    $headers = str_getcsv($first);
    $headers = array_map(static fn ($h) => trim((string) $h), $headers);

    $rows = [];
    while (($data = fgetcsv($handle)) !== false) {
        if ($data === [null] || $data === false) {
            continue;
        }
        if (count($data) === 1 && trim((string) $data[0]) === '') {
            continue;
        }
        $row = [];
        foreach ($headers as $i => $header) {
            $row[$header] = $data[$i] ?? '';
        }
        $rows[] = $row;
    }
    fclose($handle);

    return $rows;
}

$categoryByName = [];
foreach (Category::query()->where('companyId', $companyId)->whereNull('deleted_at')->orderBy('id')->get() as $cat) {
    $key = norm($cat->name);
    if ($key !== '' && ! isset($categoryByName[$key])) {
        $categoryByName[$key] = (int) $cat->id;
    }
}

$subByParentName = [];
foreach (SubCategory::query()->whereNull('deleted_at')->orderBy('id')->get() as $sub) {
    $key = ((int) $sub->categoryId).'|'.norm($sub->subCategoryName);
    if (! isset($subByParentName[$key])) {
        $subByParentName[$key] = (int) $sub->id;
    }
}

$childByParentName = [];
foreach (ChildCategory::query()->whereNull('deleted_at')->orderBy('id')->get() as $child) {
    $key = ((int) $child->subCategoryId).'|'.norm($child->childCategoryName);
    if (! isset($childByParentName[$key])) {
        $childByParentName[$key] = (int) $child->id;
    }
}

$unitByName = [];
$units = Unit::query()
    ->whereNull('deleted_at')
    ->orderByRaw('CASE WHEN "companyId" = ? THEN 0 WHEN "companyId" IS NULL THEN 1 ELSE 2 END', [$companyId])
    ->orderBy('id')
    ->get();
foreach ($units as $unit) {
    $key = norm($unit->name);
    if ($key !== '' && ! isset($unitByName[$key])) {
        $unitByName[$key] = (int) $unit->id;
    }
}

$productNames = [];
$oldIds = [];
foreach (
    Product::query()
        ->where('companyId', $companyId)
        ->whereNull('deleted_at')
        ->get(['productName', 'description', 'oldProductId']) as $product
) {
    $key = norm($product->productName);
    if ($key !== '') {
        $productNames[$key] = true;
    }
    $oldFromColumn = trim((string) ($product->oldProductId ?? ''));
    if ($oldFromColumn !== '') {
        $oldIds[norm($oldFromColumn)] = true;
    }
    if (preg_match('/Old Product ID:\s*([^\r\n;]+)/i', (string) $product->description, $match)) {
        $oldKey = norm($match[1]);
        if ($oldKey !== '') {
            $oldIds[$oldKey] = true;
        }
    }
}

function resolveUnitId(string $csvUnit, array &$unitByName, bool $dryRun, int $companyId, array &$created): ?int
{
    $raw = trim($csvUnit);
    if ($raw === '' || $raw === '0') {
        return null;
    }
    $key = norm($raw);
    if (isset($unitByName[$key])) {
        return $unitByName[$key];
    }
    $aliasTarget = UNIT_ALIASES[$key] ?? null;
    if ($aliasTarget && isset($unitByName[$aliasTarget])) {
        return $unitByName[$aliasTarget];
    }
    $created['units']++;
    if ($dryRun) {
        $fakeId = -1000 - $created['units'];
        $unitByName[$key] = $fakeId;

        return $fakeId;
    }
    $unit = Unit::query()->create([
        'name' => $raw,
        'qty' => '1',
        'companyId' => $companyId,
        'status' => 'active',
    ]);
    $unitByName[$key] = (int) $unit->id;

    return (int) $unit->id;
}

function resolveCategoryId(array $row, array &$categoryByName, bool $dryRun, int $companyId, array &$created): int
{
    $mainKey = norm(col($row, 'Category Main Name'));
    if ($mainKey === 'transport/vehicle' && isset($categoryByName['transport'])) {
        return $categoryByName['transport'];
    }
    $candidates = array_filter([
        col($row, 'Category Main Name'),
        col($row, 'Category Full Name'),
        col($row, 'Old Category'),
        col($row, 'Category Short Name'),
    ]);
    foreach ($candidates as $name) {
        $key = norm($name);
        if ($key !== '' && isset($categoryByName[$key])) {
            return $categoryByName[$key];
        }
    }
    $insertName = col($row, 'Category Main Name') ?: col($row, 'Category Full Name');
    if (norm($insertName) === 'transport/vehicle' && isset($categoryByName['transport'])) {
        return $categoryByName['transport'];
    }
    if ($insertName === '') {
        throw new RuntimeException('Missing category name');
    }
    $created['categories']++;
    $key = norm($insertName);
    if ($dryRun) {
        $fakeId = -2000 - $created['categories'];
        $categoryByName[$key] = $fakeId;

        return $fakeId;
    }
    $cat = Category::query()->create([
        'name' => $insertName,
        'companyId' => $companyId,
        'status' => 'active',
    ]);
    $categoryByName[$key] = (int) $cat->id;

    return (int) $cat->id;
}

function resolveSubId(int $categoryId, string $name, array &$subByParentName, bool $dryRun, array &$created): int
{
    $name = trim($name);
    if ($name === '') {
        throw new RuntimeException('Missing subcategory name');
    }
    $key = $categoryId.'|'.norm($name);
    if (isset($subByParentName[$key])) {
        return $subByParentName[$key];
    }
    $created['sub_categories']++;
    if ($dryRun) {
        $fakeId = -3000 - $created['sub_categories'];
        $subByParentName[$key] = $fakeId;

        return $fakeId;
    }
    $sub = SubCategory::query()->create([
        'subCategoryName' => $name,
        'categoryId' => $categoryId,
        'status' => 'active',
    ]);
    $subByParentName[$key] = (int) $sub->id;

    return (int) $sub->id;
}

function resolveChildId(int $subId, string $name, array &$childByParentName, bool $dryRun, array &$created): int
{
    $name = trim($name);
    if ($name === '') {
        throw new RuntimeException('Missing child category name');
    }
    $key = $subId.'|'.norm($name);
    if (isset($childByParentName[$key])) {
        return $childByParentName[$key];
    }
    $created['child_categories']++;
    if ($dryRun) {
        $fakeId = -4000 - $created['child_categories'];
        $childByParentName[$key] = $fakeId;

        return $fakeId;
    }
    $child = ChildCategory::query()->create([
        'childCategoryName' => $name,
        'subCategoryId' => $subId,
        'status' => 'active',
    ]);
    $childByParentName[$key] = (int) $child->id;

    return (int) $child->id;
}

function productAlreadyExists(array $row, array $productNames, array $oldIds): ?string
{
    $fullName = col($row, 'Product Full Name');
    if ($fullName !== '' && isset($productNames[norm($fullName)])) {
        return 'full_name';
    }
    $oldId = col($row, 'Old Product ID');
    if ($oldId !== '' && isset($oldIds[norm($oldId)])) {
        return 'old_id';
    }

    return null;
}

$rows = readCsv($csvPath);
$created = [
    'categories' => 0,
    'sub_categories' => 0,
    'child_categories' => 0,
    'units' => 0,
    'products' => 0,
];
$skipped = [
    'existing_product' => 0,
    'duplicate_csv_name' => 0,
    'missing_product_name' => 0,
    'unit_zero' => 0,
];
$errors = [];
$createdSamples = [];
$skippedSamples = [];
$unitZeroRows = [];

echo ($dryRun ? "DRY-RUN " : "APPLY ")."rows=".count($rows)." companyId={$companyId}\n";

$runner = function () use (
    $rows,
    &$created,
    &$skipped,
    &$errors,
    &$createdSamples,
    &$skippedSamples,
    &$unitZeroRows,
    &$categoryByName,
    &$subByParentName,
    &$childByParentName,
    &$unitByName,
    &$productNames,
    &$oldIds,
    $dryRun,
    $companyId
) {
    foreach ($rows as $index => $row) {
        $line = $index + 2;
        try {
            $fullName = col($row, 'Product Full Name');
            if ($fullName === '') {
                $skipped['missing_product_name']++;
                continue;
            }

            $skipReason = productAlreadyExists($row, $productNames, $oldIds);
            if ($skipReason !== null) {
                $skipped['existing_product']++;
                if (count($skippedSamples) < 15) {
                    $skippedSamples[] = [
                        'line' => $line,
                        'reason' => $skipReason,
                        'name' => $fullName,
                        'oldId' => col($row, 'Old Product ID'),
                    ];
                }
                continue;
            }

            $csvUnit = col($row, 'Unit');
            if (trim($csvUnit) === '0') {
                $skipped['unit_zero']++;
                $unitZeroRows[] = [
                    'line' => $line,
                    'name' => $fullName,
                    'oldId' => col($row, 'Old Product ID'),
                ];
            }

            $categoryId = resolveCategoryId($row, $categoryByName, $dryRun, $companyId, $created);
            $subId = resolveSubId($categoryId, col($row, 'Subcategory'), $subByParentName, $dryRun, $created);
            $childId = resolveChildId($subId, col($row, 'Child Category'), $childByParentName, $dryRun, $created);
            $unitId = resolveUnitId($csvUnit, $unitByName, $dryRun, $companyId, $created);

            $itemNature = col($row, 'Item Nature');
            $details = colAny($row, ['Product Details', 'Classification Note']);
            $oldId = col($row, 'Old Product ID');
            $suggested = colAny($row, ['Suggested Product Code', 'Proposed Final Product Code']);
            $research = col($row, 'Research Reference');
            $descParts = [];
            if ($details !== '') {
                $descParts[] = $details;
            }
            if ($research !== '') {
                $descParts[] = 'Research Reference: '.$research;
            }
            if ($oldId !== '') {
                $descParts[] = 'Old Product ID: '.$oldId;
            }
            if ($suggested !== '') {
                $descParts[] = 'Suggested Product Code: '.$suggested;
            }
            $price = colAny($row, ['Avg Price', 'Old Rate']);
            $basePrice = is_numeric($price) ? round((float) $price, 2) : 0;
            $isAsset = strtoupper(col($row, 'Legacy Item Asset')) === 'Y';
            $isRaw = stripos($itemNature, 'raw') !== false;

            if (! $dryRun) {
                $product = Product::query()->create([
                    'productName' => $fullName,
                    'shortName' => col($row, 'Product Short Name') ?: $fullName,
                    'oldProductId' => $oldId !== '' ? $oldId : null,
                    'description' => implode("\n", $descParts) ?: null,
                    'companyId' => $companyId,
                    'categoryId' => $categoryId,
                    'subCategoryId' => $subId,
                    'childCategoryId' => $childId,
                    'unitId' => $unitId,
                    'defaultPurchaseUomId' => $unitId,
                    'defaultIssueUomId' => $unitId,
                    'defaultTransferUomId' => $unitId,
                    'defaultSaleUomId' => $unitId,
                    'basePrice' => $basePrice,
                    'lastPurchasePrice' => $basePrice,
                    'averagePurchasePrice' => $basePrice,
                    'productType' => $itemNature !== '' ? $itemNature : null,
                    'isAsset' => $isAsset,
                    'isRawMaterial' => $isRaw,
                    'status' => 'approved',
                ]);
                if ($unitId !== null) {
                    ProductAllowedUom::query()->firstOrCreate([
                        'productId' => $product->id,
                        'unitId' => $unitId,
                    ]);
                }
                if (count($createdSamples) < 15) {
                    $createdSamples[] = [
                        'id' => $product->id,
                        'productId' => $product->productId,
                        'name' => $fullName,
                        'oldId' => $oldId,
                    ];
                }
            } elseif (count($createdSamples) < 15) {
                $createdSamples[] = [
                    'name' => $fullName,
                    'oldId' => $oldId,
                    'category' => col($row, 'Category Main Name'),
                    'unit' => $csvUnit,
                ];
            }

            $created['products']++;
            $productNames[norm($fullName)] = true;
            if ($oldId !== '') {
                $oldIds[norm($oldId)] = true;
            }
        } catch (Throwable $e) {
            $errors[] = ['line' => $line, 'message' => $e->getMessage(), 'name' => col($row, 'Product Full Name')];
            throw $e;
        }
    }
};

try {
    if ($dryRun) {
        $runner();
    } else {
        DB::transaction(function () use ($runner) {
            $runner();
        });
    }
} catch (Throwable $e) {
    fwrite(STDERR, 'FAILED: '.$e->getMessage()."\n");
    $report = [
        'ok' => false,
        'dryRun' => $dryRun,
        'error' => $e->getMessage(),
        'created' => $created,
        'skipped' => $skipped,
        'errors' => $errors,
    ];
    file_put_contents($reportPath, json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    exit(1);
}

$report = [
    'ok' => true,
    'dryRun' => $dryRun,
    'csvRows' => count($rows),
    'created' => $created,
    'skipped' => $skipped,
    'unitZeroRows' => $unitZeroRows,
    'createdSamples' => $createdSamples,
    'skippedSamples' => $skippedSamples,
    'errors' => $errors,
];
file_put_contents($reportPath, json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

echo "created categories={$created['categories']} subs={$created['sub_categories']} children={$created['child_categories']} units={$created['units']} products={$created['products']}\n";
echo "skipped existing={$skipped['existing_product']} missing_name={$skipped['missing_product_name']} unit_zero={$skipped['unit_zero']}\n";
echo "report={$reportPath}\n";
exit(0);
