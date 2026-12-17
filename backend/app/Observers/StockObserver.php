<?php

namespace App\Observers;

use App\Models\Stock;
use App\Services\ProductPricingService;
use App\Services\ProductSerialService;

class StockObserver
{
    public function __construct(private ProductPricingService $pricing) {}

    public function saved(Stock $stock): void
    {
        if ($stock->productId) {
            $this->pricing->recalculateBasePrice((int) $stock->productId);
        }

        // Per-serial registry: when a stock row is created or the fields that
        // locate/describe its serials change, (re)point the serial rows at it.
        // Covers writers that bypass StockService::addStock (StockPoolService,
        // direct Stock::create in importers/repair tooling).
        $locationColumns = ['serialNo', 'stockPool', 'stockCondition', 'sectorId', 'batchNo', 'lotNo'];
        if (
            !empty($stock->serialNo)
            && ($stock->wasRecentlyCreated || $stock->wasChanged($locationColumns))
        ) {
            app(ProductSerialService::class)->syncListToStock($stock, (string) $stock->serialNo);
        }
    }

    public function deleted(Stock $stock): void
    {
        if ($stock->productId) {
            $this->pricing->recalculateBasePrice((int) $stock->productId);
        }
    }

    public function restored(Stock $stock): void
    {
        if ($stock->productId) {
            $this->pricing->recalculateBasePrice((int) $stock->productId);
        }
    }
}
