<?php

/**
 * UPDATE description only for live companyId=3 products whose Excel-kept
 * Old Product ID is not already stored. Upserts:
 *   Old Product ID: {excel kept id}
 *   Suggested Product Code: {Final Product Code}
 * Other description text is kept. Names, productId, FKs, units, prices unchanged.
 *
 *   php /tmp/rewrite_legacy_excel_old_ids.php /tmp/ALL_UNIQUE_PRODUCTS.csv --dry-run
 *   php /tmp/rewrite_legacy_excel_old_ids.php /tmp/ALL_UNIQUE_PRODUCTS.csv
 */

use App\Models\Product;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$csvPath = null;
$dryRun = false;
$reportPath = '/tmp/rewrite-excel-old-ids-report.json';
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

function upsertLabeledValue(string $description, string $label, string $value): string
{
    $line = $label.': '.$value;
    $quoted = preg_quote($label, '/');
    if (preg_match('/^'.$quoted.':\s*.*$/mi', $description)) {
        return preg_replace('/^'.$quoted.':\s*.*$/mi', $line, $description, 1);
    }
    if (preg_match('/;\s*'.$quoted.':\s*[^;\r\n]*/i', $description)) {
        return preg_replace('/;\s*'.$quoted.':\s*[^;\r\n]*/i', '; '.$line, $description, 1);
    }
    $desc = rtrim($description);

    return $desc === '' ? $line : $desc."\n".$line;
}

$products = Product::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->orderBy('id')
    ->get(['id', 'productName', 'description', 'oldProductId']);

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

$excelRows = readCsv($csvPath);
$updates = [];
$alreadyOk = 0;
$unmatched = 0;

foreach ($excelRows as $row) {
    $excelOld = col($row, 'Old Product ID');
    $finalCode = col($row, 'Final Product Code');
    $fullName = col($row, 'Product Full Name');
    if ($excelOld === '') {
        continue;
    }
    if (isset($byOld[norm($excelOld)])) {
        $alreadyOk++;
        continue;
    }

    $productId = null;
    if ($fullName !== '' && isset($byName[norm($fullName)])) {
        $productId = $byName[norm($fullName)];
    } elseif ($finalCode !== '' && isset($byCode[norm($finalCode)])) {
        $productId = $byCode[norm($finalCode)];
    }
    if ($productId === null) {
        $unmatched++;
        $updates[] = [
            'error' => 'no_product_match',
            'excel_old_id' => $excelOld,
            'excel_code' => $finalCode,
            'name' => $fullName,
        ];
        continue;
    }

    $product = $productById[$productId];
    $from = (string) $product->description;
    $to = upsertLabeledValue($from, 'Old Product ID', $excelOld);
    if ($finalCode !== '') {
        $to = upsertLabeledValue($to, 'Suggested Product Code', $finalCode);
    }
    $updates[] = [
        'id' => $productId,
        'name' => $product->productName,
        'excel_old_id' => $excelOld,
        'excel_code' => $finalCode,
        'from_old' => extractOldId($from),
        'from_code' => extractSuggestedCode($from),
        'from' => $from,
        'to' => $to,
    ];
}

$errors = array_values(array_filter($updates, static fn ($u) => isset($u['error'])));
$apply = array_values(array_filter($updates, static fn ($u) => ! isset($u['error'])));

echo ($dryRun ? "DRY-RUN " : "APPLY ")."excel_rows=".count($excelRows)
    ." already_have_excel_old={$alreadyOk}"
    ." rewrites=".count($apply)
    ." unmatched=".count($errors)."\n";

foreach ($apply as $i => $u) {
    $n = $i + 1;
    echo "{$n}. id={$u['id']} {$u['name']}\n";
    echo "   old {$u['from_old']} => {$u['excel_old_id']}; code {$u['from_code']} => {$u['excel_code']}\n";
}
foreach ($errors as $u) {
    echo "UNMATCHED {$u['excel_code']} {$u['excel_old_id']} {$u['name']}\n";
}

if (count($errors) > 0) {
    fwrite(STDERR, "Refusing to apply: unmatched Excel Old IDs\n");
    file_put_contents($reportPath, json_encode([
        'ok' => false,
        'dryRun' => $dryRun,
        'updates' => $apply,
        'errors' => $errors,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    exit(1);
}

if (! $dryRun) {
    try {
        DB::transaction(function () use ($apply) {
            foreach ($apply as $u) {
                $affected = Product::query()->whereKey($u['id'])->whereNull('deleted_at')->update([
                    'oldProductId' => $u['excel_old_id'],
                    'description' => $u['to'],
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
            'updates' => $apply,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        exit(1);
    }
}

file_put_contents($reportPath, json_encode([
    'ok' => true,
    'dryRun' => $dryRun,
    'alreadyOk' => $alreadyOk,
    'rewrites' => count($apply),
    'items' => $apply,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo "report={$reportPath}\n";
exit(0);
