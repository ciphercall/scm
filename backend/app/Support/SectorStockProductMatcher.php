<?php

namespace App\Support;

use App\Models\Product;
use Illuminate\Support\Collection;

class SectorStockProductMatcher
{
    /**
     * @param  list<array<string, string>>  $rows  normalized rows
     * @param  array<string, int>  $oldIdMap  excel code => products.id
     * @return array{0: list<array{row: array<string, string>, product: Product, rule: string}>, 1: list<array{message: string}>, 2: list<string>}
     */
    public function resolve(array $rows, int $companyId, array $oldIdMap = []): array
    {
        [$rows, $qtyAdjustments] = SectorStockRowNormalizer::normalizeQuantities($rows);

        $nameKeys = array_values(array_unique(array_map(
            fn (array $r) => $this->normalizeNameKey($r['product_name']),
            $rows
        )));

        $oldIdKeys = array_values(array_unique(array_filter(array_map(
            fn (array $r) => $this->normalizeCodeKey($r['old_product_id'] ?? ''),
            $rows
        ))));

        $products = collect();
        if ($nameKeys !== []) {
            $placeholders = implode(',', array_fill(0, count($nameKeys), '?'));
            $products = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->whereRaw('LOWER(TRIM("productName")) IN ('.$placeholders.')', $nameKeys)
                ->get(['id', 'productId', 'productName', 'basePrice', 'unitId', 'oldProductId']);
        }

        $byName = [];
        $byId = [];
        foreach ($products as $product) {
            $byName[$this->normalizeNameKey($product->productName)][] = $product;
            $byId[$product->id] = $product;
        }

        $byOldId = [];
        if ($oldIdKeys !== []) {
            $placeholders = implode(',', array_fill(0, count($oldIdKeys), '?'));
            $oldIdProducts = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->whereNotNull('oldProductId')
                ->whereRaw('UPPER(TRIM("oldProductId")) IN ('.$placeholders.')', $oldIdKeys)
                ->get(['id', 'productId', 'productName', 'basePrice', 'unitId', 'oldProductId']);
            foreach ($oldIdProducts as $product) {
                $key = $this->normalizeCodeKey($product->oldProductId ?? '');
                if ($key !== '') {
                    $byOldId[$key][] = $product;
                    $byId[$product->id] = $product;
                }
            }
        }

        $mapProductIds = array_values(array_unique(array_filter(
            $oldIdMap,
            static fn (int $id) => $id > 0
        )));
        $mapProducts = collect();
        if ($mapProductIds !== []) {
            $mapProducts = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->whereIn('id', $mapProductIds)
                ->get(['id', 'productId', 'productName', 'basePrice', 'unitId', 'oldProductId'])
                ->keyBy('id');
            foreach ($mapProducts as $product) {
                $byId[$product->id] = $product;
            }
        }

        $assignedProductIds = [];
        $slot = array_fill(0, count($rows), null);

        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                continue;
            }
            $codeKey = $this->normalizeCodeKey($row['old_product_id'] ?? '');
            if ($codeKey === '') {
                continue;
            }
            foreach ($byOldId[$codeKey] ?? [] as $product) {
                if (isset($assignedProductIds[$product->id])) {
                    continue;
                }
                $slot[$i] = ['row' => $row, 'product' => $product, 'rule' => 'old_product_id'];
                $assignedProductIds[$product->id] = true;
                break;
            }
        }

        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                continue;
            }
            $mapKey = trim($row['old_product_id'] ?? '');
            if ($mapKey === '' || ! isset($oldIdMap[$mapKey])) {
                continue;
            }
            $product = $mapProducts->get($oldIdMap[$mapKey]);
            if ($product && ! isset($assignedProductIds[$product->id])) {
                $slot[$i] = ['row' => $row, 'product' => $product, 'rule' => 'old_id_map'];
                $assignedProductIds[$product->id] = true;
            }
        }

        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                continue;
            }
            $sku = trim($row['product_sku'] ?? '');
            if ($sku === '' || ! SectorStockRowNormalizer::looksLikeScmProductId($sku)) {
                continue;
            }
            $product = Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->where('productId', $sku)
                ->first(['id', 'productId', 'productName', 'basePrice', 'unitId', 'oldProductId']);
            if ($product && ! isset($assignedProductIds[$product->id])) {
                $slot[$i] = ['row' => $row, 'product' => $product, 'rule' => 'product_id_code'];
                $assignedProductIds[$product->id] = true;
                $byId[$product->id] = $product;
            }
        }

        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                continue;
            }
            $candidates = $byName[$this->normalizeNameKey($row['product_name'])] ?? [];
            if (count($candidates) === 1) {
                $product = $candidates[0];
                $slot[$i] = ['row' => $row, 'product' => $product, 'rule' => 'unique_name'];
                $assignedProductIds[$product->id] = true;
            }
        }

        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                continue;
            }
            $sku = trim($row['product_sku'] ?? $row['old_product_id'] ?? '');
            $sid = $this->skuTrailingId($sku);
            if ($sid === null) {
                continue;
            }
            $product = $byId[$sid] ?? Product::query()
                ->where('companyId', $companyId)
                ->whereNull('deleted_at')
                ->where('id', $sid)
                ->first(['id', 'productId', 'productName', 'basePrice', 'unitId', 'oldProductId']);
            if ($product && $this->normalizeNameKey($product->productName) === $this->normalizeNameKey($row['product_name'])) {
                if (isset($assignedProductIds[$product->id])) {
                    continue;
                }
                $slot[$i] = ['row' => $row, 'product' => $product, 'rule' => 'sku_suffix_id'];
                $assignedProductIds[$product->id] = true;
                $byId[$product->id] = $product;
            }
        }

        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                continue;
            }
            $candidates = $byName[$this->normalizeNameKey($row['product_name'])] ?? [];
            $free = array_values(array_filter(
                $candidates,
                static fn (Product $p) => ! isset($assignedProductIds[$p->id])
            ));
            if (count($free) === 1) {
                $product = $free[0];
                $slot[$i] = ['row' => $row, 'product' => $product, 'rule' => 'elimination'];
                $assignedProductIds[$product->id] = true;
            }
        }

        $resolved = [];
        $unresolved = [];
        foreach ($rows as $i => $row) {
            if ($slot[$i] !== null) {
                $resolved[] = $slot[$i];
                continue;
            }
            $code = $row['old_product_id'] !== '' ? $row['old_product_id'] : '-';
            $dbCount = count($byName[$this->normalizeNameKey($row['product_name'])] ?? []);
            $oldIdCount = count($byOldId[$this->normalizeCodeKey($row['old_product_id'] ?? '')] ?? []);
            $unresolved[] = [
                'message' => 'UNMATCHED row '.($i + 1)
                    .' name='.$row['product_name']
                    .' code='.$code
                    .' db_old_id_hits='.$oldIdCount
                    .' db_name_hits='.$dbCount,
            ];
        }

        return [$resolved, $unresolved, $qtyAdjustments];
    }

    private function normalizeNameKey(string $name): string
    {
        return mb_strtolower(trim($name));
    }

    private function normalizeCodeKey(string $code): string
    {
        return mb_strtoupper(trim($code));
    }

    private function skuTrailingId(string $sku): ?int
    {
        $sku = trim($sku);
        if ($sku === '') {
            return null;
        }
        if (! preg_match('/(\d+)$/', $sku, $m)) {
            return null;
        }

        return (int) $m[1];
    }
}
