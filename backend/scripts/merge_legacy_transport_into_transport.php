<?php

/**
 * Fold live category Transport/Vehicle into existing Transport.
 *
 * Moves every live product on Transport/Vehicle onto the leftover Transport
 * sub/child of the same names, then physically deletes Transport/Vehicle and
 * its duplicate tree. Dump-only Transport nodes and products are not changed.
 *
 *   php /tmp/merge_legacy_transport_into_transport.php --dry-run
 *   php /tmp/merge_legacy_transport_into_transport.php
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

$dryRun = false;
$reportPath = '/tmp/merge-transport-vehicle-report.json';
$companyId = 3;
const KEEP_NAME = 'transport';
const DROP_NAME = 'transport/vehicle';

foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '--dry-run') {
        $dryRun = true;
        continue;
    }
    if (str_starts_with($arg, '--report=')) {
        $reportPath = substr($arg, 9);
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

$keep = Category::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->whereRaw('lower(trim(name)) = ?', [KEEP_NAME])
    ->orderBy('id')
    ->first();
$drop = Category::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->whereRaw('lower(trim(name)) = ?', [DROP_NAME])
    ->orderBy('id')
    ->first();

if ($keep === null) {
    fail('Live category Transport not found', $reportPath);
}
if ($drop === null) {
    fail('Live category Transport/Vehicle not found (already merged?)', $reportPath);
}

$keepId = (int) $keep->id;
$dropId = (int) $drop->id;
if ($keepId === $dropId) {
    fail('Transport and Transport/Vehicle resolved to the same category id', $reportPath);
}

$keepSubs = SubCategory::query()
    ->where('categoryId', $keepId)
    ->whereNull('deleted_at')
    ->orderBy('id')
    ->get();
$dropSubs = SubCategory::query()
    ->where('categoryId', $dropId)
    ->whereNull('deleted_at')
    ->orderBy('id')
    ->get();

$keepSubByName = [];
foreach ($keepSubs as $sub) {
    $key = norm($sub->subCategoryName);
    if ($key === '') {
        continue;
    }
    if (isset($keepSubByName[$key])) {
        fail("Duplicate leftover Transport sub name: {$sub->subCategoryName}", $reportPath);
    }
    $keepSubByName[$key] = $sub;
}

$subMap = [];
$childMap = [];
$dropSubIds = [];
$dropChildIds = [];
$missingPairs = [];

foreach ($dropSubs as $dropSub) {
    $subKey = norm($dropSub->subCategoryName);
    $dropSubId = (int) $dropSub->id;
    $dropSubIds[] = $dropSubId;
    if ($subKey === '' || ! isset($keepSubByName[$subKey])) {
        $missingPairs[] = ['sub' => $dropSub->subCategoryName, 'child' => null];
        continue;
    }
    $keepSub = $keepSubByName[$subKey];
    $keepSubId = (int) $keepSub->id;
    $subMap[$dropSubId] = $keepSubId;

    $dropChildren = ChildCategory::query()
        ->where('subCategoryId', $dropSubId)
        ->whereNull('deleted_at')
        ->orderBy('id')
        ->get();
    $keepChildren = ChildCategory::query()
        ->where('subCategoryId', $keepSubId)
        ->whereNull('deleted_at')
        ->orderBy('id')
        ->get();
    $keepChildByName = [];
    foreach ($keepChildren as $child) {
        $childKey = norm($child->childCategoryName);
        if ($childKey === '') {
            continue;
        }
        if (isset($keepChildByName[$childKey])) {
            fail("Duplicate leftover child under {$keepSub->subCategoryName}: {$child->childCategoryName}", $reportPath);
        }
        $keepChildByName[$childKey] = $child;
    }
    foreach ($dropChildren as $dropChild) {
        $childKey = norm($dropChild->childCategoryName);
        $dropChildId = (int) $dropChild->id;
        $dropChildIds[] = $dropChildId;
        if ($childKey === '' || ! isset($keepChildByName[$childKey])) {
            $missingPairs[] = [
                'sub' => $dropSub->subCategoryName,
                'child' => $dropChild->childCategoryName,
            ];
            continue;
        }
        $childMap[$dropChildId] = (int) $keepChildByName[$childKey]->id;
    }
}

if ($missingPairs !== []) {
    fail('Leftover Transport sub/child map is incomplete', $reportPath, ['missing' => $missingPairs]);
}
if (count($subMap) !== 9 || count($childMap) !== 9) {
    fail(
        'Expected 9 leftover sub maps and 9 leftover child maps, got '.count($subMap).'/'.count($childMap),
        $reportPath
    );
}

$tvProducts = Product::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->where('categoryId', $dropId)
    ->orderBy('id')
    ->get(['id', 'productName', 'categoryId', 'subCategoryId', 'childCategoryId']);

$unmapped = [];
$updates = [];
$alreadyOnTarget = 0;
foreach ($tvProducts as $product) {
    $fromSub = (int) $product->subCategoryId;
    $fromChild = (int) $product->childCategoryId;
    if (! isset($subMap[$fromSub], $childMap[$fromChild])) {
        $unmapped[] = [
            'id' => (int) $product->id,
            'name' => $product->productName,
            'subCategoryId' => $fromSub,
            'childCategoryId' => $fromChild,
        ];
        continue;
    }
    $toSub = $subMap[$fromSub];
    $toChild = $childMap[$fromChild];
    if ((int) $product->categoryId === $keepId && $fromSub === $toSub && $fromChild === $toChild) {
        $alreadyOnTarget++;
        continue;
    }
    $updates[] = [
        'id' => (int) $product->id,
        'name' => $product->productName,
        'from_category_id' => (int) $product->categoryId,
        'from_sub_id' => $fromSub,
        'from_child_id' => $fromChild,
        'to_category_id' => $keepId,
        'to_sub_id' => $toSub,
        'to_child_id' => $toChild,
    ];
}

if ($unmapped !== []) {
    fail('Transport/Vehicle products sit off the leftover name map', $reportPath, ['unmapped' => $unmapped]);
}

$dumpOnlyKeep = Product::query()
    ->where('companyId', $companyId)
    ->whereNull('deleted_at')
    ->where('categoryId', $keepId)
    ->count();

echo ($dryRun ? 'DRY-RUN ' : 'APPLY ')
    .'keep_id='.$keepId
    .' drop_id='.$dropId
    .' tv_products='.count($tvProducts)
    .' updates='.count($updates)
    .' already_on_target='.$alreadyOnTarget
    .' drop_subs='.count($dropSubIds)
    .' drop_children='.count($dropChildIds)
    .' dump_transport_left='.$dumpOnlyKeep
    ."\n";

foreach (array_slice($updates, 0, 12) as $i => $u) {
    echo ($i + 1).". id={$u['id']} {$u['name']}\n";
    echo "   FROM cat {$u['from_category_id']} sub {$u['from_sub_id']} child {$u['from_child_id']}\n";
    echo "   TO   cat {$u['to_category_id']} sub {$u['to_sub_id']} child {$u['to_child_id']}\n";
}

if (! $dryRun) {
    try {
        DB::transaction(function () use ($updates, $dropId, $dropSubIds, $dropChildIds, $keepId) {
            foreach ($updates as $u) {
                $affected = Product::query()->whereKey($u['id'])->whereNull('deleted_at')->update([
                    'categoryId' => $u['to_category_id'],
                    'subCategoryId' => $u['to_sub_id'],
                    'childCategoryId' => $u['to_child_id'],
                ]);
                if ($affected !== 1) {
                    throw new RuntimeException("Expected 1 row updated for product {$u['id']}, got {$affected}");
                }
            }

            $stillOnDrop = Product::query()
                ->where(function ($q) use ($dropId, $dropSubIds, $dropChildIds) {
                    $q->where('categoryId', $dropId)
                        ->orWhereIn('subCategoryId', $dropSubIds)
                        ->orWhereIn('childCategoryId', $dropChildIds);
                })
                ->count();
            if ($stillOnDrop !== 0) {
                throw new RuntimeException("Refusing delete: {$stillOnDrop} products still point at Transport/Vehicle ids");
            }

            $deletedChildren = ChildCategory::query()->whereIn('id', $dropChildIds)->forceDelete();
            if ($deletedChildren !== count($dropChildIds)) {
                throw new RuntimeException('Expected to force-delete '.count($dropChildIds)." children, got {$deletedChildren}");
            }
            $deletedSubs = SubCategory::query()->whereIn('id', $dropSubIds)->forceDelete();
            if ($deletedSubs !== count($dropSubIds)) {
                throw new RuntimeException('Expected to force-delete '.count($dropSubIds)." subs, got {$deletedSubs}");
            }
            $deletedCat = Category::query()->whereKey($dropId)->forceDelete();
            if ($deletedCat !== 1) {
                throw new RuntimeException("Expected to force-delete category {$dropId}, got {$deletedCat}");
            }

            $keepAfter = Product::query()
                ->where('companyId', 3)
                ->whereNull('deleted_at')
                ->where('categoryId', $keepId)
                ->count();
            if ($keepAfter !== 707) {
                throw new RuntimeException("Expected Transport live products 707, got {$keepAfter}");
            }
        });
    } catch (Throwable $e) {
        fail($e->getMessage(), $reportPath, ['updates' => count($updates)]);
    }
}

file_put_contents($reportPath, json_encode([
    'ok' => true,
    'dryRun' => $dryRun,
    'keepCategoryId' => $keepId,
    'dropCategoryId' => $dropId,
    'tvProducts' => count($tvProducts),
    'updates' => count($updates),
    'alreadyOnTarget' => $alreadyOnTarget,
    'dropSubIds' => $dropSubIds,
    'dropChildIds' => $dropChildIds,
    'subMap' => $subMap,
    'childMap' => $childMap,
    'dumpTransportLeftBefore' => $dumpOnlyKeep,
    'items' => $updates,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
echo "report={$reportPath}\n";
exit(0);
