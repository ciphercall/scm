<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ProductStockMovementReportService
{
    /**
     * Generate the category > subCategory > childCategory > product
     * stock movement report (opening / in / out / net / closing,
     * both quantity and value) for the given filters.
     */
    public function generate(array $filters): array
    {
        $to = !empty($filters['to'])
            ? Carbon::parse($filters['to'])->endOfDay()
            : Carbon::now()->endOfDay();

        $from = !empty($filters['from'])
            ? Carbon::parse($filters['from'])->startOfDay()
            : $to->copy()->startOfMonth();

        $companyId = $filters['companyId'] ?? null;
        $sectorId = $filters['sectorId'] ?? null;
        $search = $filters['search'] ?? null;

        $products = $this->fetchProducts($companyId, $search);

        if ($products->isEmpty()) {
            return [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'tree' => [],
                'grandTotal' => $this->emptyTotals(),
            ];
        }

        $productIds = $products->keys()->all();

        // Ledger-derived physical balances: custody (in_custody) stock is still
        // physical on-hand, so opening/closing include custody movements.
        // Last ledger row strictly before the period start = opening balance
        $opening = $this->balanceAsOf($productIds, $from->toDateString(), '<', $sectorId, $companyId);

        // Last ledger row on/before the period end = closing balance
        $closing = $this->balanceAsOf($productIds, $to->toDateString(), '<=', $sectorId, $companyId);

        // In/out activity that happened inside the period
        $movement = $this->periodMovement($productIds, $from, $to, $sectorId, $companyId);

        $productRows = $this->mergeRows($products, $opening, $closing, $movement);
        $tree = $this->buildTree($productRows);
        $grandTotal = $this->sumTotals(array_map(fn ($n) => $n['totals'], $tree));

        return [
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'tree' => $tree,
            'grandTotal' => $grandTotal,
        ];
    }

    private function fetchProducts(?int $companyId, ?string $search)
    {
        $query = DB::table('products_view')
            ->select(
                'id as productId',
                'productId as productCode',
                'productName',
                'categoryId',
                'categoryName',
                'subCategoryId',
                'subCategoryName',
                'childCategoryId',
                'childCategoryName'
            );

        if ($companyId) {
            $query->where('companyId', $companyId);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('productName', 'ilike', "%{$search}%")
                    ->orWhere('productId', 'ilike', "%{$search}%")
                    ->orWhere('categoryName', 'ilike', "%{$search}%")
                    ->orWhere('subCategoryName', 'ilike', "%{$search}%")
                    ->orWhere('childCategoryName', 'ilike', "%{$search}%");
            });
        }

        return $query->get()->keyBy('productId');
    }

    /**
     * Grabs each product's most recent ledger row relative to a date
     * boundary (Postgres DISTINCT ON), and reads its running
     * balanceQty / balanceValue as the balance "as of" that point.
     *
     * @return array<int, array{qty: float, value: float}>
     */
    private function balanceAsOf(
        array $productIds,
        string $date,
        string $operator,
        ?int $sectorId,
        ?int $companyId
    ): array {
        $query = DB::table('stock_ledgers')
            ->select(DB::raw('DISTINCT ON ("productId") "productId", "balanceQty" as qty, "balanceValue" as value'))
            ->whereIn('productId', $productIds)
            ->where('transactionDate', $operator, $date);

        if ($sectorId) {
            $query->where('sectorId', $sectorId);
        }

        if ($companyId) {
            $query->where('companyId', $companyId);
        }

        $query->orderBy('productId')
            ->orderBy('transactionDate', 'desc')
            ->orderBy('id', 'desc');

        return $query->get()
            ->keyBy('productId')
            ->map(fn ($row) => (array) $row)
            ->all();
    }

    /**
     * Sums in/out quantity and value for transactions that occurred
     * inside the selected date range (inclusive).
     *
     * @return array<int, array{inQty: float, inValue: float, outQty: float, outValue: float}>
     */
    private function periodMovement(
        array $productIds,
        Carbon $from,
        Carbon $to,
        ?int $sectorId,
        ?int $companyId
    ): array {
        $query = DB::table('stock_ledgers')
            ->select('productId')
            ->selectRaw('SUM("inQty") as "inQty"')
            ->selectRaw('SUM(CASE WHEN "inQty" > 0 THEN "totalCost" ELSE 0 END) as "inValue"')
            ->selectRaw('SUM("outQty") as "outQty"')
            ->selectRaw('SUM(CASE WHEN "outQty" > 0 THEN "totalCost" ELSE 0 END) as "outValue"')
            ->whereIn('productId', $productIds)
            ->whereBetween('transactionDate', [$from->toDateString(), $to->toDateString()]);

        if ($sectorId) {
            $query->where('sectorId', $sectorId);
        }

        if ($companyId) {
            $query->where('companyId', $companyId);
        }

        return $query->groupBy('productId')
            ->get()
            ->keyBy('productId')
            ->map(fn ($row) => (array) $row)
            ->all();
    }

    private function mergeRows($products, array $opening, array $closing, array $movement): array
    {
        $rows = [];

        foreach ($products as $pid => $p) {
            $o = $opening[$pid] ?? ['qty' => 0, 'value' => 0];
            // If nothing posted on/before "to", closing carries forward from opening
            $c = $closing[$pid] ?? $o;
            $m = $movement[$pid] ?? [];

            $openingQty = (float) $o['qty'];
            $openingValue = (float) $o['value'];
            $closingQty = (float) $c['qty'];
            $closingValue = (float) $c['value'];

            $inQty = (float) ($m['inQty'] ?? 0);
            $inValue = (float) ($m['inValue'] ?? 0);
            $outQty = (float) ($m['outQty'] ?? 0);
            $outValue = (float) ($m['outValue'] ?? 0);

            $rows[] = [
                'key' => "product-{$pid}",
                'type' => 'product',
                'label' => "{$p->productCode}: {$p->productName}",
                'categoryId' => $p->categoryId,
                'categoryName' => $p->categoryName ?? 'Uncategorized',
                'subCategoryId' => $p->subCategoryId,
                'subCategoryName' => $p->subCategoryName ?? 'Uncategorized',
                'childCategoryId' => $p->childCategoryId,
                'childCategoryName' => $p->childCategoryName ?? 'Uncategorized',
                'openingQty' => round($openingQty, 2),
                'openingValue' => round($openingValue, 2),
                'inQty' => round($inQty, 2),
                'inValue' => round($inValue, 2),
                'outQty' => round($outQty, 2),
                'outValue' => round($outValue, 2),
                'netQty' => round($inQty - $outQty, 2),
                'netValue' => round($inValue - $outValue, 2),
                'closingQty' => round($closingQty, 2),
                'closingValue' => round($closingValue, 2),
            ];
        }

        return $rows;
    }

    private function buildTree(array $productRows): array
    {
        $grouped = [];

        foreach ($productRows as $row) {
            $catId = $row['categoryId'] ?? 0;
            $subId = $row['subCategoryId'] ?? 0;
            $childId = $row['childCategoryId'] ?? 0;
            $grouped[$catId]['label'] = $row['categoryName'];
            $grouped[$catId]['subs'][$subId]['label'] = $row['subCategoryName'];
            $grouped[$catId]['subs'][$subId]['children'][$childId]['label'] = $row['childCategoryName'];
            $grouped[$catId]['subs'][$subId]['children'][$childId]['products'][] = $row;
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
        return [
            'openingQty' => 0, 'openingValue' => 0,
            'inQty' => 0, 'inValue' => 0,
            'outQty' => 0, 'outValue' => 0,
            'netQty' => 0, 'netValue' => 0,
            'closingQty' => 0, 'closingValue' => 0,
        ];
    }
}