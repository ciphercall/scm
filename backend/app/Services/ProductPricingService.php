<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Stock;

class ProductPricingService
{
    public function recalculateBasePrice(int $productId): void
    {
        $product = Product::query()->find($productId);

        if (! $product) {
            return;
        }

        // Only available (non-reserved) quantity should drive basePrice —
        // a reservation earmarks existing stock for later use, it doesn't
        // change what that stock actually cost, and reserved units aren't
        // sellable/usable right now, so they shouldn't weight the average.
        $aggregate = Stock::query()
            ->where('productId', $productId)
            ->selectRaw('COALESCE(SUM(GREATEST("quantity" - COALESCE("reservedQty", 0), 0)), 0) as total_qty')
            ->selectRaw('COALESCE(SUM(GREATEST("quantity" - COALESCE("reservedQty", 0), 0) * COALESCE("unitCost", 0)), 0) as total_value')
            ->first();

        $totalQty = (float) ($aggregate->total_qty ?? 0);

        if ($totalQty <= 0.0001) {
            return;
        }

        $totalValue = (float) ($aggregate->total_value ?? 0);
        $basePrice = round($totalValue / $totalQty, 2);

        Product::query()
            ->where('id', $productId)
            ->update(['basePrice' => $basePrice]);
    }
}