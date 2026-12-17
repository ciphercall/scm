<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;

class SectorSuggestionService
{
    /**
     * Suggest best sector for product putaway.
     */
    public function suggest(Product $product, int $companyId): ?Sector
    {
        //  Sector where product already exists (FIFO logic optional)
        $existingSector = $this->suggestByExistingStock($product, $companyId);
        if ($existingSector) {
            return $existingSector;
        }

        // Product fixed/default sector (if you store it)
        if ($product->defaultSectorId) {
            return Sector::where('id', $product->defaultSectorId)
                ->where('companyId', $companyId)
                ->first();
        }

        //  active  sector

        return Sector::where('companyId', $companyId)
            ->where('isSalesPoint', 0)
            ->whereNull('deleted_at')
            ->first();
    }

    /**
     * Suggest sector where product already has stock
     */
    protected function suggestByExistingStock(Product $product, int $companyId): ?Sector
    {
        return Sector::where('companyId', $companyId)
            ->whereHas('stocks', function ($query) use ($product) {
                $query->where('productId', $product->id);
            })
            ->first();
    }
}