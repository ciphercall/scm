<?php

namespace App\Services;

use App\Models\Inventory;
use App\Models\Product;
use App\Models\Stock;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection as SupportCollection;

class ProductStockService
{
    /**
     * @return Collection<int, Product>
     */
    public function getLowStockProducts(): Collection
    {
        return $this->buildStockQuery('reorderLevel');
    }

    /**
     * @return Collection<int, Product>
     */
    public function getSafetyStockBreaches(): Collection
    {
        return $this->buildStockQuery('safetyStock');
    }

    /**
     * @return Collection<int, Product>
     */
    public function getNearExpiryProducts(int $days): Collection
    {
        $products = Product::query()
            ->where('hasExpiryTracking', true)
            ->whereNotNull('shelfLifeDays')
            ->get();

        return $products->filter(function (Product $product) use ($days) {
            if (!$product->created_at) {
                return false;
            }

            $expiryDate = $product->created_at->copy()->addDays((int) $product->shelfLifeDays);

            return $expiryDate->lessThanOrEqualTo(now()->addDays($days));
        })->values();
    }

    public function getProductIdsWithStock(int $sectorId, ?string $batchNo = null, ?string $lotNo = null): array
{
    return Stock::query()
        ->where('sectorId', $sectorId)
        ->where('stockPool', Stock::POOL_AVAILABLE)
        ->when($batchNo, fn ($q) => $q->where('batchNo', 'LIKE', "%{$batchNo}%"))
        ->when($lotNo, fn ($q) => $q->where('lotNo', 'LIKE', "%{$lotNo}%"))
        ->get()
        ->filter(fn ($stock) => $stock->getAvailableQty() > 0)
        ->pluck('productId')
        ->unique()
        ->values()
        ->all();
}

    /**
     * @return SupportCollection<int, object>
     */
    public function getLatestProductStocksByChildCategory(?int $sectorId, int $childCategoryId): SupportCollection
    {
        return $this->getStockTotalsForProducts($sectorId, function ($query) use ($childCategoryId) {
            $query->where('products.childCategoryId', $childCategoryId);
        });
    }

    /**
     * @return SupportCollection<int, object>
     */
    public function getFeedLatestProductStocksByChildCategory(?int $sectorId, int $childCategoryId): SupportCollection
    {
        return $this->getLatestProductStocksByChildCategory($sectorId, $childCategoryId);
    }

    /**
     * @return SupportCollection<int, object>
     */
    public function getFeedLatestProductStocksByCategory(?int $sectorId, int $categoryId): SupportCollection
    {
        return $this->getStockTotalsForProducts($sectorId, function ($query) use ($categoryId) {
            $query->where('products.categoryId', $categoryId);
        });
    }

    /**
     * @return SupportCollection<int, object>
     */
    public function getChicksLatestProductStocksByChildCategory(?int $sectorId, int $childCategoryId): SupportCollection
    {
        return $this->getLatestProductStocksByChildCategory($sectorId, $childCategoryId);
    }

    /**
     * @return Collection<int, Product>
     */
   private function buildStockQuery(string $thresholdColumn): Collection
{
    $inventoryTotals = Inventory::query()
        ->select('productId', DB::raw('SUM(quantity) as totalQuantity'))
        ->groupBy('productId');

    return Product::query()
        ->leftJoinSub($inventoryTotals, 'inventory_totals', function (JoinClause $join) {
            $join->on('products.id', '=', 'inventory_totals.productId');
        })
        // Wrap the dynamic column name in double quotes for PostgreSQL compatibility
        ->where("products.{$thresholdColumn}", '>', 0)
        ->whereRaw('COALESCE(inventory_totals.totalQuantity, 0) < products."' . $thresholdColumn . '"')
        ->select('products.*', DB::raw('COALESCE(inventory_totals.totalQuantity, 0) as currentStock'))
        ->get();
}

    /**
     * @return SupportCollection<int, object>
     */
    private function getStockTotalsForProducts(?int $sectorId, callable $filter): SupportCollection
    {
        $inventoryTotals = Inventory::query()
            ->select('productId', DB::raw('SUM(quantity) as totalQuantity'))
            ->when($sectorId, function ($query) use ($sectorId) {
                $query->where('sales_endpoint_id', $sectorId);
            })
            ->groupBy('productId');

        $query = Product::query()
            ->leftJoinSub($inventoryTotals, 'inventory_totals', function (JoinClause $join) {
                $join->on('products.id', '=', 'inventory_totals.productId');
            })
            ->select([
                'products.id as productId',
                DB::raw('COALESCE(inventory_totals.totalQuantity, 0) as closingBalance'),
                DB::raw('0 as lockquantity'),
            ]);

        $filter($query);

        return $query->get();
    }
}
