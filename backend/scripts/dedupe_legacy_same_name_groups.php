<?php

/**
 * Soft-delete true dump copies in the 7 same-productName groups.
 *
 * Rule 1: same full name, different short names → keep all (ids 551/552/553).
 * Rule 2: same full + same short, unique Excel match → keep Excel SKU.
 * Rule 3: Bearing 32213 / Filter Oil 1R-0714 dump twins → keep Mechanical Excel rows.
 * No Excel row → keep Old Product ID, else stock/ledger activity, else lowest id.
 *
 *   php /tmp/dedupe_legacy_same_name_groups.php [--csv=/tmp/ALL_UNIQUE_PRODUCTS.csv] --dry-run
 *   php /tmp/dedupe_legacy_same_name_groups.php [--csv=/tmp/ALL_UNIQUE_PRODUCTS.csv]
 */

use App\Models\Product;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$dryRun = false;
$reportPath = '/tmp/dedupe-same-name-groups-report.json';
$csvPath = '/tmp/ALL_UNIQUE_PRODUCTS.csv';
$companyId = 3;

const KEEP_IDS = [551, 552, 553, 199, 558, 565, 582, 619, 656];
const DELETE_IDS = [616, 581, 564, 583, 623, 658];
const GROUPS = [
    [
        'ids' => [551, 552, 553],
        'keep' => [551, 552, 553],
        'delete' => [],
        'reason' => 'same full name, different short names',
    ],
    [
        'ids' => [199, 616],
        'keep' => [199],
        'delete' => [616],
        'reason' => 'same full+short, no Excel row, keep Old ID G1830',
    ],
    [
        'ids' => [558, 581],
        'keep' => [558],
        'delete' => [581],
        'reason' => 'same full+short, no Excel row, keep lowest id',
    ],
    [
        'ids' => [564, 565],
        'keep' => [565],
        'delete' => [564],
        'reason' => 'same full+short, no Excel row, keep stock/ledger row',
    ],
    [
        'ids' => [582, 583],
        'keep' => [582],
        'delete' => [583],
        'reason' => 'same full+short, keep unique Excel MEC-00045 / G1374',
    ],
    [
        'ids' => [619, 623],
        'keep' => [619],
        'delete' => [623],
        'reason' => 'same full+short, keep unique Excel MEC-00500 / GE1888',
    ],
    [
        'ids' => [656, 658],
        'keep' => [656],
        'delete' => [658],
        'reason' => 'same full+short, no Excel row, keep lowest id',
    ],
];

foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--dry-run') {
        $dryRun = true;
        continue;
    }
    if (str_starts_with($arg, '--report=')) {
        $reportPath = substr($arg, 9);
        continue;
    }
    if (str_starts_with($arg, '--csv=')) {
        $csvPath = substr($arg, 6);
        continue;
    }
}

function norm(?string $value): string
{
    return mb_strtolower(trim((string) $value));
}

function fail(string $message, string $reportPath, array $extra = []): never
{
    fwrite(STDERR, "FAILED: {$message}\n");
    file_put_contents($reportPath, json_encode(array_merge([
        'ok' => false,
        'error' => $message,
    ], $extra), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    exit(1);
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

$allIds = array_values(array_unique(array_merge(KEEP_IDS, DELETE_IDS)));
$products = Product::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->whereIn('id', $allIds)
    ->get(['id', 'productId', 'productName', 'shortName', 'description', 'oldProductId', 'categoryId', 'subCategoryId', 'childCategoryId'])
    ->keyBy('id');

$missing = [];
foreach ($allIds as $id) {
    if (! isset($products[$id])) {
        $missing[] = $id;
    }
}
if ($missing !== []) {
    fail('Expected live products missing: '.implode(', ', $missing), $reportPath);
}

$protectedIds = [];
if (is_readable($csvPath)) {
    $byOld = [];
    $byName = [];
    $byCode = [];
    $allLive = Product::query()
        ->where('companyId', $companyId)
        ->whereNull('deleted_at')
        ->orderBy('id')
        ->get(['id', 'productName', 'description', 'oldProductId']);
    foreach ($allLive as $product) {
        $old = resolveOldId($product);
        if ($old !== '' && ! isset($byOld[norm($old)])) {
            $byOld[norm($old)] = (int) $product->id;
        }
        $nameKey = norm($product->productName);
        if ($nameKey !== '' && ! isset($byName[$nameKey])) {
            $byName[$nameKey] = (int) $product->id;
        }
        $code = extractSuggestedCode($product->description);
        if ($code !== '' && ! isset($byCode[norm($code)])) {
            $byCode[norm($code)] = (int) $product->id;
        }
    }
    foreach (readCsv($csvPath) as $row) {
        $old = trim((string) ($row['Old Product ID'] ?? ''));
        $full = trim((string) ($row['Product Full Name'] ?? ''));
        $code = trim((string) ($row['Final Product Code'] ?? $row['Suggested Product Code'] ?? ''));
        $id = null;
        if ($old !== '' && isset($byOld[norm($old)])) {
            $id = $byOld[norm($old)];
        } elseif ($full !== '' && isset($byName[norm($full)])) {
            $id = $byName[norm($full)];
        } elseif ($code !== '' && isset($byCode[norm($code)])) {
            $id = $byCode[norm($code)];
        }
        if ($id !== null) {
            $protectedIds[$id] = true;
        }
    }
}

$blocked = array_values(array_intersect(DELETE_IDS, array_keys($protectedIds)));
if ($blocked !== []) {
    fail('Refusing to delete unique-Excel matched products: '.implode(', ', $blocked), $reportPath);
}

$keepBlocked = array_values(array_diff(KEEP_IDS, array_map('intval', $products->keys()->all())));
if ($keepBlocked !== []) {
    fail('Keep ids are not live: '.implode(', ', $keepBlocked), $reportPath);
}

$groupReports = [];
foreach (GROUPS as $group) {
    $rows = [];
    $shortNames = [];
    $fullNames = [];
    foreach ($group['ids'] as $id) {
        $product = $products[$id];
        $short = trim((string) $product->shortName);
        $full = trim((string) $product->productName);
        $shortNames[$id] = norm($short);
        $fullNames[$id] = norm($full);
        $rows[] = [
            'id' => $id,
            'sku' => $product->productId,
            'productName' => $full,
            'shortName' => $short,
            'oldId' => resolveOldId($product),
            'suggestedCode' => extractSuggestedCode($product->description),
        ];
    }
    $uniqueFulls = array_values(array_unique(array_values($fullNames)));
    if (count($uniqueFulls) !== 1) {
        fail('Group full names diverged: '.json_encode($fullNames), $reportPath);
    }
    $uniqueShorts = array_values(array_unique(array_values($shortNames)));
    if ($group['delete'] === []) {
        if (count($uniqueShorts) < 2) {
            fail('Expected different short names for keep-all group '.$uniqueFulls[0], $reportPath);
        }
    } elseif (count($uniqueShorts) !== 1) {
        fail('Expected identical short names before deleting extras for '.$uniqueFulls[0], $reportPath);
    }
    $groupReports[] = [
        'reason' => $group['reason'],
        'keep' => $group['keep'],
        'delete' => $group['delete'],
        'rows' => $rows,
    ];
}

echo ($dryRun ? 'DRY-RUN ' : 'APPLY ')
    .'keep='.count(KEEP_IDS)
    .' delete='.count(DELETE_IDS)
    .' protected_excel='.count($protectedIds)
    ."\n";
foreach ($groupReports as $i => $group) {
    echo ($i + 1).'. '.$group['reason']."\n";
    echo '   keep=['.implode(', ', $group['keep']).'] delete=['.implode(', ', $group['delete'])."]\n";
}

if (! $dryRun) {
    try {
        DB::transaction(function () use ($companyId) {
            foreach (DELETE_IDS as $id) {
                $affected = Product::query()
                    ->where('companyId', $companyId)
                    ->whereNull('deleted_at')
                    ->whereKey($id)
                    ->delete();
                if ($affected !== 1) {
                    throw new RuntimeException("Expected 1 soft-delete for product {$id}, got {$affected}");
                }
            }
            $stillLive = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->whereIn('id', DELETE_IDS)
                ->count();
            if ($stillLive !== 0) {
                throw new RuntimeException("Soft-delete failed; {$stillLive} extras still live");
            }
            $keptLive = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->whereIn('id', KEEP_IDS)
                ->count();
            if ($keptLive !== count(KEEP_IDS)) {
                throw new RuntimeException('Expected '.count(KEEP_IDS)." keep ids live, got {$keptLive}");
            }
            $liveTotal = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->count();
            if ($liveTotal !== 6248) {
                throw new RuntimeException("Expected live products 6248, got {$liveTotal}");
            }
        });
    } catch (Throwable $e) {
        fail($e->getMessage(), $reportPath);
    }
}

file_put_contents($reportPath, json_encode([
    'ok' => true,
    'dryRun' => $dryRun,
    'keepIds' => KEEP_IDS,
    'deleteIds' => DELETE_IDS,
    'protectedExcelCount' => count($protectedIds),
    'groups' => $groupReports,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo "report={$reportPath}\n";
exit(0);
