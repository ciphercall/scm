<?php

/**
 * UPDATE categoryId / subCategoryId / childCategoryId when the live product's
 * category name is not Excel Category Main Name (ignores Short/Old aliases,
 * except Excel Transport/Vehicle which maps to live category Transport).
 * Sub and child must also match Excel names under that main category.
 *
 * Dump-only products (no Excel match) are not updated. Does not create a
 * Transport/Vehicle category.
 *
 *   php /tmp/realign_legacy_excel_main_name.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
 *   php /tmp/realign_legacy_excel_main_name.php /tmp/ALL_UNIQUE_PRODUCTS.csv
 */

use App\Models\Category;
use App\Models\ChildCategory;
use App\Models\Product;
use App\Models\SubCategory;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$csvPath = null;
$dryRun = false;
$reportPath = '/tmp/realign-excel-main-name-report.json';
$companyId = 3;
const TRANSPORT_VEHICLE_FALLBACK = 'transport';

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

function norm(?string $value): string
{
    return mb_strtolower(trim((string) $value));
}

function col(array $row, string $key): string
{
    return trim((string) ($row[$key] ?? ''));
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
    $headers = array_map(static fn ($h) => trim((string) $h), str_getcsv($first));
    $rows = [];
    while (($data = fgetcsv($handle)) !== false) {
        if ($data === [null] || (count($data) === 1 && trim((string) $data[0]) === '')) {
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

function extractOldId(?string $description): string
{
    if ($description === null || $description === '') {
        return '';
    }
    if (preg_match('/Old Product ID:\s*([^\r\n;]+)/i', $description, $match)) {
        return trim($match[1]);
    }

    return '';
}

function resolveOldId(object $product): string
{
    $column = trim((string) ($product->oldProductId ?? ''));
    if ($column !== '') {
        return $column;
    }

    return extractOldId($product->description);
}

function extractSuggestedCode(?string $description): string
{
    if ($description === null || $description === '') {
        return '';
    }
    if (preg_match('/Suggested Product Code:\s*([^\r\n;]+)/i', $description, $match)) {
        return trim($match[1]);
    }

    return '';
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

$products = Product::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->orderBy('id')
    ->get(['id', 'productName', 'description', 'oldProductId', 'categoryId', 'subCategoryId', 'childCategoryId']);

$byOld = [];
$byName = [];
$byCode = [];
$productById = [];
foreach ($products as $product) {
    $id = (int) $product->id;
    $productById[$id] = $product;
    $old = resolveOldId($product);
    if ($old !== '' && ! isset($byOld[norm($old)])) {
        $byOld[norm($old)] = $id;
    }
    $nameKey = norm($product->productName);
    if ($nameKey !== '' && ! isset($byName[$nameKey])) {
        $byName[$nameKey] = $id;
    }
    $code = extractSuggestedCode($product->description);
    if ($code !== '' && ! isset($byCode[norm($code)])) {
        $byCode[norm($code)] = $id;
    }
}

$categoryNameById = Category::query()->whereNull('deleted_at')->pluck('name', 'id')->all();
$subNameById = SubCategory::query()->whereNull('deleted_at')->pluck('subCategoryName', 'id')->all();
$childNameById = ChildCategory::query()->whereNull('deleted_at')->pluck('childCategoryName', 'id')->all();

function excelMainMatchesDb(string $dbName, string $excelMain): bool
{
    $db = norm($dbName);
    $main = norm($excelMain);
    if ($db === '' || $main === '') {
        return false;
    }
    if ($db === $main) {
        return true;
    }

    return $main === 'transport/vehicle' && $db === TRANSPORT_VEHICLE_FALLBACK;
}

function resolveTargetCategoryId(array $row, array $categoryByName): int
{
    $main = col($row, 'Category Main Name');
    if ($main === '') {
        throw new RuntimeException('Missing Category Main Name for '.col($row, 'Product Full Name'));
    }
    $key = norm($main);
    if (isset($categoryByName[$key])) {
        return $categoryByName[$key];
    }
    if ($key === 'transport/vehicle' && isset($categoryByName[TRANSPORT_VEHICLE_FALLBACK])) {
        return $categoryByName[TRANSPORT_VEHICLE_FALLBACK];
    }
    throw new RuntimeException("Category not found for main name: {$main}");
}

function resolveOrCreateSubId(
    int $categoryId,
    string $name,
    array &$subByParentName,
    bool $dryRun,
    array &$created
): int {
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

function resolveOrCreateChildId(
    int $subId,
    string $name,
    array &$childByParentName,
    bool $dryRun,
    array &$created
): int {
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

$excelRows = readCsv($csvPath);
$created = ['sub_categories' => 0, 'child_categories' => 0];
$updates = [];
$alreadyOk = 0;
$unmatchedExcel = 0;

foreach ($excelRows as $row) {
    $fullName = col($row, 'Product Full Name');
    $oldId = col($row, 'Old Product ID');
    $finalCode = col($row, 'Final Product Code');
    $productId = null;
    if ($oldId !== '' && isset($byOld[norm($oldId)])) {
        $productId = $byOld[norm($oldId)];
    } elseif ($fullName !== '' && isset($byName[norm($fullName)])) {
        $productId = $byName[norm($fullName)];
    } elseif ($finalCode !== '' && isset($byCode[norm($finalCode)])) {
        $productId = $byCode[norm($finalCode)];
    }
    if ($productId === null) {
        $unmatchedExcel++;
        continue;
    }
    $product = $productById[$productId];
    $dbCat = (string) ($categoryNameById[(int) $product->categoryId] ?? '');
    $dbSub = (string) ($subNameById[(int) $product->subCategoryId] ?? '');
    $dbChild = (string) ($childNameById[(int) $product->childCategoryId] ?? '');
    $catOk = excelMainMatchesDb($dbCat, col($row, 'Category Main Name'));
    $subOk = norm($dbSub) === norm(col($row, 'Subcategory'));
    $childOk = norm($dbChild) === norm(col($row, 'Child Category'));
    if ($catOk && $subOk && $childOk) {
        $alreadyOk++;
        continue;
    }
    $targetCatId = resolveTargetCategoryId($row, $categoryByName);
    $targetSubId = resolveOrCreateSubId($targetCatId, col($row, 'Subcategory'), $subByParentName, $dryRun, $created);
    $targetChildId = resolveOrCreateChildId($targetSubId, col($row, 'Child Category'), $childByParentName, $dryRun, $created);
    $updates[] = [
        'id' => $productId,
        'name' => $product->productName,
        'excel_old_id' => $oldId,
        'excel_code' => $finalCode,
        'from' => [
            'categoryId' => (int) $product->categoryId,
            'category' => $dbCat,
            'subcategory' => $dbSub,
            'child' => $dbChild,
        ],
        'to' => [
            'categoryId' => $targetCatId,
            'category' => col($row, 'Category Main Name'),
            'subCategoryId' => $targetSubId,
            'subcategory' => col($row, 'Subcategory'),
            'childCategoryId' => $targetChildId,
            'child' => col($row, 'Child Category'),
        ],
    ];
}

echo ($dryRun ? "DRY-RUN " : "APPLY ")."excel_rows=".count($excelRows)
    ." updates=".count($updates)
    ." already_ok={$alreadyOk}"
    ." unmatched_excel={$unmatchedExcel}"
    ." new_subs={$created['sub_categories']} new_children={$created['child_categories']}\n";

foreach ($updates as $i => $u) {
    echo ($i + 1).". id={$u['id']} {$u['excel_code']} {$u['name']}\n";
    echo "   FROM {$u['from']['category']} > {$u['from']['subcategory']} > {$u['from']['child']}\n";
    echo "   TO   {$u['to']['category']} > {$u['to']['subcategory']} > {$u['to']['child']}\n";
}

if (! $dryRun) {
    try {
        DB::transaction(function () use ($updates) {
            foreach ($updates as $u) {
                if ($u['to']['categoryId'] < 1 || $u['to']['subCategoryId'] < 1 || $u['to']['childCategoryId'] < 1) {
                    throw new RuntimeException("Refusing fake ids for product {$u['id']}");
                }
                $affected = Product::query()->whereKey($u['id'])->whereNull('deleted_at')->update([
                    'categoryId' => $u['to']['categoryId'],
                    'subCategoryId' => $u['to']['subCategoryId'],
                    'childCategoryId' => $u['to']['childCategoryId'],
                ]);
                if ($affected !== 1) {
                    throw new RuntimeException("Expected 1 row updated for product {$u['id']}, got {$affected}");
                }
            }
        });
    } catch (Throwable $e) {
        fwrite(STDERR, 'FAILED: '.$e->getMessage()."\n");
        file_put_contents($reportPath, json_encode([
            'ok' => false,
            'error' => $e->getMessage(),
            'updates' => $updates,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        exit(1);
    }
}

file_put_contents($reportPath, json_encode([
    'ok' => true,
    'dryRun' => $dryRun,
    'updates' => count($updates),
    'alreadyOk' => $alreadyOk,
    'created' => $created,
    'items' => $updates,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo "report={$reportPath}\n";
exit(0);
