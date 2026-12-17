<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class ProductCountReportService
{
    private const ALLOWED_GROUPINGS = ['category', 'brand', 'uomGroup', 'sector'];

    /**
     * ASSUMPTION: stocks.status enum values. Only "quarantine" has been
     * confirmed from real data — the rest are inferred from the Current
     * Stock screen's filter pills. Fix these if the real strings differ.
     */
    private const STATUS_KEYS = [
        'availableQty' => 'available',
        'quarantineQty' => 'quarantine',
        'inRepairQty' => 'in_repair',
        'warrantyHoldQty' => 'warranty_hold',
    ];

    /** ASSUMPTION: stocks.stockCondition enum values ("good" confirmed). */
    private const CONDITION_KEYS = [
        'goodQty' => 'good',
        'usedQty' => 'used',
    ];

    /**
     * Pool breakdown columns. Custody-backed stock (stockPool = 'in_custody')
     * is still physical on-hand stock, so it stays inside the main qty/value
     * totals but also gets its own bucket so it is not mistaken for issuable
     * stock. The 'availableQty' status bucket is additionally restricted to
     * the 'available' pool so in_custody rows never count as issuable.
     */
    private const POOL_KEYS = [
        'inCustodyQty' => 'in_custody',
    ];

    /**
     * Expiring/expired are NOT stored status values — they're derived from
     * `expiryDate` vs today, same as StockController::currentSnapshot()
     * (hasExpired / hasExpiringSoon). "expiring" = expiryDate falls within
     * the next N days (inclusive) and hasn't passed yet.
     */
    private const EXPIRY_SOON_DAYS = 30;

    private const EXPIRY_KEYS = ['expiringQty', 'expiredQty'];

    public function generate(array $filters): array
    {
        $groupBy = in_array($filters['groupBy'] ?? '', self::ALLOWED_GROUPINGS, true)
            ? $filters['groupBy']
            : 'category';

        $companyId = $filters['companyId'] ?? null;
        $sectorId = $filters['sectorId'] ?? null;
        $search = $filters['search'] ?? null;
        $requestedStatus = $filters['status'] ?? '';
        $status = (in_array($requestedStatus, self::STATUS_KEYS, true) || in_array($requestedStatus, ['expiring', 'expired'], true))
            ? $requestedStatus
            : null;

        $categoryId = $filters['categoryId'] ?? null;
        $brandId = $filters['brandId'] ?? null;
        $uomGroupId = $filters['uomGroupId'] ?? null;

        $products = $this->fetchProducts($companyId, $search, $categoryId, $brandId, $uomGroupId);

        if ($products->isEmpty()) {
            return ['groupBy' => $groupBy, 'tree' => [], 'grandTotal' => $this->emptyTotals()];
        }

        $productIds = $products->pluck('productId')->all();

        // Live balance, straight from `stocks` — the only table that
        // actually has status/sector/quantity/value together. When a
        // status filter is active, Count/Base Value/Stock Value narrow
        // to that status too, not just the breakdown columns.
        // NOTE: these are physical on-hand totals, so in_custody
        // (custody-backed) stock is included on purpose.
        $stockRows = $this->currentStockAggregates($productIds, $sectorId, $companyId, $status);
        $productTotals = $this->rollUpProductTotals($stockRows);
        $sectorGroups = $this->groupBySector($stockRows);

        // Breakdown columns always show the full picture across all
        // statuses/conditions regardless of the status filter above.
        $statusBreakdown = $this->stockStatusBreakdown($productIds, $sectorId, $companyId);

        $tree = match ($groupBy) {
            'brand' => $this->buildFlatTree($products, $productTotals, $statusBreakdown, 'brandId', 'brandName', 'brand'),
            'uomGroup' => $this->buildFlatTree($products, $productTotals, $statusBreakdown, 'uomGroupId', 'uomGroupName', 'uomGroup'),
            'sector' => $this->buildSectorTree($products, $sectorGroups, $statusBreakdown),
            default => $this->buildCategoryTree($products, $productTotals, $statusBreakdown),
        };

        $grandTotal = $this->sumTotals(array_map(fn ($n) => $n['totals'], $tree));

        return [
            'groupBy' => $groupBy,
            'asOfDate' => now()->toDateTimeString(),
            'tree' => $tree,
            'grandTotal' => $grandTotal,
        ];
    }

    private function fetchProducts(?int $companyId, ?string $search, ?int $categoryId, ?int $brandId, ?int $uomGroupId)
    {
        $query = DB::table('products_view')
            ->select(
                'id as productId',
                'productId as productCode',
                'productName',
                'basePrice',
                'categoryId',
                'categoryName',
                'subCategoryId',
                'subCategoryName',
                'childCategoryId',
                'childCategoryName',
                'brandId',
                'brandName',
                'uomGroupId',
                'uomGroupName'
            );

        if ($companyId) {
            $query->where('companyId', $companyId);
        }
        if ($categoryId) {
            $query->where('categoryId', $categoryId);
        }
        if ($brandId) {
            $query->where('brandId', $brandId);
        }
        if ($uomGroupId) {
            $query->where('uomGroupId', $uomGroupId);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('productName', 'ilike', "%{$search}%")
                    ->orWhere('productId', 'ilike', "%{$search}%")
                    ->orWhere('categoryName', 'ilike', "%{$search}%")
                    ->orWhere('subCategoryName', 'ilike', "%{$search}%")
                    ->orWhere('childCategoryName', 'ilike', "%{$search}%")
                    ->orWhere('brandName', 'ilike', "%{$search}%")
                    ->orWhere('uomGroupName', 'ilike', "%{$search}%");
            });
        }

        return $query->get()->keyBy('productId');
    }

    /**
     * Live per-(product, sector) balance from `stocks`, optionally
     * narrowed to one stock status.
     */
    private function currentStockAggregates(array $productIds, ?int $sectorId, ?int $companyId, ?string $status)
    {
        $query = DB::table('stocks as st')
            ->leftJoin('sectors as se', 'se.id', '=', 'st.sectorId')
            ->select(
                'st.productId as productId',
                'st.sectorId as sectorId',
                'se.name as sectorName'
            )
            ->selectRaw('SUM(st.quantity) as qty')
            ->selectRaw('SUM(st."totalValue") as value')
            ->whereIn('st.productId', $productIds)
            ->whereNull('st.deleted_at');

        if ($sectorId) {
            $query->where('st.sectorId', $sectorId);
        }
        if ($companyId) {
            $query->where('st.companyId', $companyId);
        }
        if ($status === 'expired') {
            $query->whereNotNull('st.expiryDate')->whereDate('st.expiryDate', '<', now()->toDateString());
        } elseif ($status === 'expiring') {
            $query->whereNotNull('st.expiryDate')
                ->whereDate('st.expiryDate', '>=', now()->toDateString())
                ->whereDate('st.expiryDate', '<=', now()->addDays(self::EXPIRY_SOON_DAYS)->toDateString());
        } elseif ($status) {
            $query->where('st.status', $status);
        }

        return $query->groupBy('st.productId', 'st.sectorId', 'se.name')->get();
    }

    private function rollUpProductTotals($stockRows): array
    {
        $totals = [];

        foreach ($stockRows as $row) {
            $pid = $row->productId;
            $totals[$pid]['qty'] = ($totals[$pid]['qty'] ?? 0) + (float) $row->qty;
            $totals[$pid]['value'] = ($totals[$pid]['value'] ?? 0) + (float) $row->value;
        }

        return $totals;
    }

    private function groupBySector($stockRows): array
    {
        $groups = [];

        foreach ($stockRows as $row) {
            $sectorId = $row->sectorId ?? 0;
            $groups[$sectorId]['label'] = $row->sectorName ?? 'Unassigned Sector';
            $groups[$sectorId]['products'][$row->productId] = [
                'qty' => (float) $row->qty,
                'value' => (float) $row->value,
            ];
        }

        return $groups;
    }

    /**
     * Per-product quantity in each stock status and stock condition,
     * always across ALL statuses/conditions (independent of the
     * status filter used for Count/Base Value/Stock Value above).
     */
    private function stockStatusBreakdown(array $productIds, ?int $sectorId, ?int $companyId): array
    {
        $query = DB::table('stocks')->whereIn('productId', $productIds)->whereNull('deleted_at');

        if ($sectorId) {
            $query->where('sectorId', $sectorId);
        }
        if ($companyId) {
            $query->where('companyId', $companyId);
        }

        $query->select('productId');

        foreach (self::STATUS_KEYS as $alias => $value) {
            if ($alias === 'availableQty') {
                // "available" must mean issuable stock: available pool only.
                $query->selectRaw("SUM(CASE WHEN status = ? AND \"stockPool\" = 'available' THEN quantity ELSE 0 END) as \"{$alias}\"", [$value]);
            } else {
                $query->selectRaw("SUM(CASE WHEN status = ? THEN quantity ELSE 0 END) as \"{$alias}\"", [$value]);
            }
        }
        foreach (self::CONDITION_KEYS as $alias => $value) {
            $query->selectRaw("SUM(CASE WHEN \"stockCondition\" = ? THEN quantity ELSE 0 END) as \"{$alias}\"", [$value]);
        }
        foreach (self::POOL_KEYS as $alias => $value) {
            $query->selectRaw("SUM(CASE WHEN \"stockPool\" = ? THEN quantity ELSE 0 END) as \"{$alias}\"", [$value]);
        }

        $today = now()->toDateString();
        $expiringSoonDate = now()->addDays(self::EXPIRY_SOON_DAYS)->toDateString();

        $query->selectRaw(
            'SUM(CASE WHEN "expiryDate" IS NOT NULL AND "expiryDate" >= ? AND "expiryDate" <= ? THEN quantity ELSE 0 END) as "expiringQty"',
            [$today, $expiringSoonDate]
        );
        $query->selectRaw(
            'SUM(CASE WHEN "expiryDate" IS NOT NULL AND "expiryDate" < ? THEN quantity ELSE 0 END) as "expiredQty"',
            [$today]
        );

        return $query->groupBy('productId')
            ->get()
            ->keyBy('productId')
            ->map(fn ($row) => (array) $row)
            ->all();
    }

    private function buildCategoryTree($products, array $productTotals, array $statusBreakdown): array
    {
        $grouped = [];

        foreach ($products as $p) {
            $catId = $p->categoryId ?? 0;
            $subId = $p->subCategoryId ?? 0;
            $childId = $p->childCategoryId ?? 0;

            $grouped[$catId]['label'] = $p->categoryName ?? 'Uncategorized';
            $grouped[$catId]['subs'][$subId]['label'] = $p->subCategoryName ?? 'Uncategorized';
            $grouped[$catId]['subs'][$subId]['children'][$childId]['label'] = $p->childCategoryName ?? 'Uncategorized';
            $grouped[$catId]['subs'][$subId]['children'][$childId]['products'][] = $this->productRow($p, $productTotals, $statusBreakdown);
        }

        $tree = [];

        foreach ($grouped as $catId => $catData) {
            $subNodes = [];

            foreach ($catData['subs'] as $subId => $subData) {
                $childNodes = [];

                foreach ($subData['children'] as $childId => $childData) {
                    $childNodes[] = [
                        'key' => "child-{$subId}-{$childId}",
                        'type' => 'childCategory',
                        'label' => $childData['label'],
                        'children' => $childData['products'],
                        'totals' => $this->sumTotals($childData['products']),
                    ];
                }

                $subNodes[] = [
                    'key' => "sub-{$catId}-{$subId}",
                    'type' => 'subCategory',
                    'label' => $subData['label'],
                    'children' => $childNodes,
                    'totals' => $this->sumTotals(array_map(fn ($n) => $n['totals'], $childNodes)),
                ];
            }

            $tree[] = [
                'key' => "cat-{$catId}",
                'type' => 'category',
                'label' => $catData['label'],
                'children' => $subNodes,
                'totals' => $this->sumTotals(array_map(fn ($n) => $n['totals'], $subNodes)),
            ];
        }

        return $tree;
    }

    private function buildFlatTree($products, array $productTotals, array $statusBreakdown, string $idField, string $nameField, string $typeLabel): array
    {
        $grouped = [];

        foreach ($products as $p) {
            $groupId = $p->$idField ?? 0;
            $groupName = $p->$nameField ?? 'Unassigned';

            $grouped[$groupId]['label'] = $groupName;
            $grouped[$groupId]['products'][] = $this->productRow($p, $productTotals, $statusBreakdown);
        }

        $tree = [];

        foreach ($grouped as $groupId => $data) {
            $tree[] = [
                'key' => "{$typeLabel}-{$groupId}",
                'type' => $typeLabel,
                'label' => $data['label'],
                'children' => $data['products'],
                'totals' => $this->sumTotals($data['products']),
            ];
        }

        usort($tree, fn ($a, $b) => $b['totals']['count'] <=> $a['totals']['count']);

        return $tree;
    }

    private function buildSectorTree($products, array $sectorGroups, array $statusBreakdown): array
    {
        $tree = [];

        foreach ($sectorGroups as $sectorId => $data) {
            $rows = [];

            foreach ($data['products'] as $productId => $slice) {
                $p = $products[$productId] ?? null;
                if (!$p) {
                    continue;
                }

                $rows[] = $this->productRow($p, [$productId => $slice], $statusBreakdown);
            }

            $tree[] = [
                'key' => "sector-{$sectorId}",
                'type' => 'sector',
                'label' => $data['label'],
                'children' => $rows,
                'totals' => $this->sumTotals($rows),
            ];
        }

        usort($tree, fn ($a, $b) => $b['totals']['stockValue'] <=> $a['totals']['stockValue']);

        return $tree;
    }

    private function productRow($p, array $totalsByProductId, array $statusBreakdown): array
    {
        $t = $totalsByProductId[$p->productId] ?? ['qty' => 0, 'value' => 0];
        $qty = (float) $t['qty'];
        $stockValue = (float) $t['value'];
        $basePrice = (float) ($p->basePrice ?? 0);
        $s = $statusBreakdown[$p->productId] ?? [];

        $row = [
            'key' => "product-{$p->productId}",
            'type' => 'product',
            'label' => "{$p->productCode}: {$p->productName}",
            'count' => 1,
            'qty' => round($qty, 2),
            'baseValue' => round($basePrice * $qty, 2),
            'stockValue' => round($stockValue, 2),
        ];

        foreach (array_keys(self::STATUS_KEYS) as $alias) {
            $row[$alias] = round((float) ($s[$alias] ?? 0), 2);
        }
        foreach (array_keys(self::CONDITION_KEYS) as $alias) {
            $row[$alias] = round((float) ($s[$alias] ?? 0), 2);
        }
        foreach (array_keys(self::POOL_KEYS) as $alias) {
            $row[$alias] = round((float) ($s[$alias] ?? 0), 2);
        }
        foreach (self::EXPIRY_KEYS as $alias) {
            $row[$alias] = round((float) ($s[$alias] ?? 0), 2);
        }

        return $row;
    }

    private function sumTotals(array $rows): array
    {
        $totals = $this->emptyTotals();

        foreach ($rows as $r) {
            foreach ($totals as $key => $val) {
                $totals[$key] += $r[$key] ?? 0;
            }
        }

        foreach ($totals as $k => $v) {
            $totals[$k] = round($v, 2);
        }

        return $totals;
    }

    private function emptyTotals(): array
    {
        $totals = ['count' => 0, 'baseValue' => 0, 'stockValue' => 0];

        foreach (array_keys(self::STATUS_KEYS) as $alias) {
            $totals[$alias] = 0;
        }
        foreach (array_keys(self::CONDITION_KEYS) as $alias) {
            $totals[$alias] = 0;
        }
        foreach (array_keys(self::POOL_KEYS) as $alias) {
            $totals[$alias] = 0;
        }
        foreach (self::EXPIRY_KEYS as $alias) {
            $totals[$alias] = 0;
        }

        return $totals;
    }
}
