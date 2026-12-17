<?php

/**
 * DO NOT RE-RUN. Transport/Vehicle was merged back into Transport
 * (see scripts/merge_legacy_transport_into_transport.php). This script aborts
 * when category Transport/Vehicle is absent.
 *
 * Original: split Excel Transport/Vehicle SKUs off dump category Transport.
 *
 *   php /tmp/split_legacy_transport_vehicle.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
 *   php /tmp/split_legacy_transport_vehicle.php /tmp/ALL_UNIQUE_PRODUCTS.csv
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
$reportPath = '/tmp/split-transport-vehicle-report.json';
$companyId = 3;
const EXCEL_MAIN = 'Transport/Vehicle';
const DUMP_TRANSPORT = 'transport';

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

if (! isset($categoryByName[DUMP_TRANSPORT])) {
    fwrite(STDERR, "Dump category Transport not found\n");
    exit(1);
}
$dumpTransportId = $categoryByName[DUMP_TRANSPORT];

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

$categoryNameById = Category::query()->whereNull('deleted_at')->pluck('name', 'id')->all();
$subNameById = SubCategory::query()->whereNull('deleted_at')->pluck('subCategoryName', 'id')->all();
$childNameById = ChildCategory::query()->whereNull('deleted_at')->pluck('childCategoryName', 'id')->all();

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

$created = ['categories' => 0, 'sub_categories' => 0, 'child_categories' => 0];
$newCatId = $categoryByName[norm(EXCEL_MAIN)] ?? null;
if ($newCatId === null) {
    fwrite(STDERR, "Refusing: category Transport/Vehicle is absent (already merged into Transport). Do not re-run this split.\n");
    file_put_contents($reportPath, json_encode([
        'ok' => false,
        'error' => 'Transport/Vehicle already merged into Transport',
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    exit(1);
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
$updates = [];
$alreadyOnTarget = 0;
$unmatched = [];
$seenProductIds = [];

foreach ($excelRows as $row) {
    if (col($row, 'Category Main Name') !== EXCEL_MAIN) {
        continue;
    }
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
        $unmatched[] = ['excel_code' => $finalCode, 'old' => $oldId, 'name' => $fullName];
        continue;
    }
    if (isset($seenProductIds[$productId])) {
        throw new RuntimeException("Two Excel TRN rows mapped to product {$productId}");
    }
    $seenProductIds[$productId] = true;

    $product = $productById[$productId];
    $targetSubId = resolveOrCreateSubId($newCatId, col($row, 'Subcategory'), $subByParentName, $dryRun, $created);
    $targetChildId = resolveOrCreateChildId($targetSubId, col($row, 'Child Category'), $childByParentName, $dryRun, $created);

    $fromCatId = (int) $product->categoryId;
    $fromSubId = (int) $product->subCategoryId;
    $fromChildId = (int) $product->childCategoryId;
    if ($fromCatId === $newCatId && $fromSubId === $targetSubId && $fromChildId === $targetChildId) {
        $alreadyOnTarget++;
        continue;
    }

    $updates[] = [
        'id' => $productId,
        'name' => $product->productName,
        'excel_code' => $finalCode,
        'excel_old_id' => $oldId,
        'from_category_id' => $fromCatId,
        'from_category' => $categoryNameById[$fromCatId] ?? '',
        'from_sub' => $subNameById[$fromSubId] ?? '',
        'from_child' => $childNameById[$fromChildId] ?? '',
        'to_category_id' => $newCatId,
        'to_sub_id' => $targetSubId,
        'to_child_id' => $targetChildId,
        'to_sub' => col($row, 'Subcategory'),
        'to_child' => col($row, 'Child Category'),
    ];
}

$dumpOnlyOnDumpTransport = 0;
foreach ($productById as $id => $product) {
    if ((int) $product->categoryId === $dumpTransportId && ! isset($seenProductIds[$id])) {
        $dumpOnlyOnDumpTransport++;
    }
}

echo ($dryRun ? "DRY-RUN " : "APPLY ")."trn_excel=".(count($seenProductIds) + count($unmatched))
    ." updates=".count($updates)
    ." already_on_target={$alreadyOnTarget}"
    ." unmatched=".count($unmatched)
    ." dump_transport_left={$dumpOnlyOnDumpTransport}"
    ." new_cat_id={$newCatId}"
    ." new_cats={$created['categories']} new_subs={$created['sub_categories']} new_children={$created['child_categories']}\n";

foreach ($unmatched as $u) {
    echo "UNMATCHED {$u['excel_code']} {$u['old']} {$u['name']}\n";
}
$fromCats = [];
foreach ($updates as $i => $u) {
    $fromCats[$u['from_category']] = ($fromCats[$u['from_category']] ?? 0) + 1;
    if ($i < 12 || in_array($u['from_category'], ['Electrical', 'Hardware & Tools'], true)) {
        echo ($i + 1).". id={$u['id']} {$u['name']}\n";
        echo "   FROM {$u['from_category']} > {$u['from_sub']} > {$u['from_child']}\n";
        echo "   TO   ".EXCEL_MAIN." > {$u['to_sub']} > {$u['to_child']}\n";
    }
}
echo "from_categories=".json_encode($fromCats)."\n";

if (count($unmatched) > 0) {
    fwrite(STDERR, "Refusing: unmatched Excel TRN rows\n");
    file_put_contents($reportPath, json_encode(['ok' => false, 'unmatched' => $unmatched], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    exit(1);
}

if (! $dryRun) {
    try {
        DB::transaction(function () use ($updates) {
            foreach ($updates as $u) {
                if ($u['to_category_id'] < 1 || $u['to_sub_id'] < 1 || $u['to_child_id'] < 1) {
                    throw new RuntimeException("Refusing fake ids for product {$u['id']}");
                }
                $affected = Product::query()->whereKey($u['id'])->whereNull('deleted_at')->update([
                    'categoryId' => $u['to_category_id'],
                    'subCategoryId' => $u['to_sub_id'],
                    'childCategoryId' => $u['to_child_id'],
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
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        exit(1);
    }
}

file_put_contents($reportPath, json_encode([
    'ok' => true,
    'dryRun' => $dryRun,
    'newCategoryId' => $newCatId,
    'created' => $created,
    'updates' => count($updates),
    'alreadyOnTarget' => $alreadyOnTarget,
    'dumpTransportLeft' => $dumpOnlyOnDumpTransport,
    'fromCategories' => $fromCats,
    'items' => $updates,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo "report={$reportPath}\n";
exit(0);
