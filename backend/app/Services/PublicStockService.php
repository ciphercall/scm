<?php

namespace App\Services;

use App\Models\Sector;
use App\Models\Stock;
use App\Models\UserManagesSectors;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Read-only stock queries for the public API.
 *
 * - Only GOOD condition stock with quantity > 0.
 * - One row = one stock record = one batch (productId, sectorId, batchNo, lotNo, condition, pool).
 * - Never exposes cost / valuation fields.
 */
class PublicStockService
{
    /** Change if your products table uses a different name column. */
    private const PRODUCT_NAME_COLUMN = 'productName';

    private const EXPIRING_SOON_DAYS = 30;
    private const MAX_PER_PAGE = 200;

    /* ------------------------------------------------------------------ */
    /*  Sector access                                                      */
    /* ------------------------------------------------------------------ */

    /**
     * Sector ids the user may see.
     * Returns null for "all sectors" (admin), otherwise an array (possibly empty).
     */
    public function resolveAccessibleSectorIds(int $userId, bool $isAdmin): ?array
    {
        if ($isAdmin) {
            return null;
        }

        return UserManagesSectors::where('userId', $userId)
            ->pluck('sectorId')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    /**
     * Approved sectors the user can access (for the sector dropdown).
     */
    public function getAccessibleSectors(?array $sectorIds): array
    {
        $query = Sector::approved()
            ->select('id', 'name', 'companyId', 'isFarm', 'isSalesPoint', 'salesPointName', 'storeType');

        if ($sectorIds !== null) {
            $sectorIds === []
                ? $query->whereRaw('1 = 0')
                : $query->whereIn('id', $sectorIds);
        }

        return $query->orderBy('name')->get()->toArray();
    }

    /* ------------------------------------------------------------------ */
    /*  Stock list                                                         */
    /* ------------------------------------------------------------------ */

    /**
     * @param  array<string,mixed>  $filters
     * @param  array<int>|null      $sectorIds  null = unrestricted
     */
    public function getGoodStock(array $filters, ?array $sectorIds): LengthAwarePaginator
    {
        $query = $this->baseQuery($sectorIds);
        $this->applyFilters($query, $filters);

        $perPage = min(max((int) ($filters['perPage'] ?? 50), 1), self::MAX_PER_PAGE);

        $paginator = $query
            // FEFO: earliest expiry first, no-expiry last
            ->orderByRaw('"expiryDate" ASC NULLS LAST')
            ->orderBy('sectorId')
            ->orderBy('productId')
            ->orderBy('batchNo')
            ->paginate($perPage);

        $paginator->getCollection()->transform(fn (Stock $stock) => $this->transform($stock));

        return $paginator;
    }

    /**
     * Totals for the same filter set (not paginated).
     */
    public function getGoodStockSummary(array $filters, ?array $sectorIds): array
    {
        $query = $this->baseQuery($sectorIds);
        $this->applyFilters($query, $filters);

        $row = $query->reorder()
            ->selectRaw('COUNT(*) AS "batchCount"')
            ->selectRaw('COUNT(DISTINCT "productId") AS "productCount"')
            ->selectRaw('COALESCE(SUM("quantity"), 0) AS "totalQuantity"')
            ->selectRaw('COALESCE(SUM("availableQty"), 0) AS "availableQuantity"')
            ->first();

        return [
            'batchCount'        => (int) ($row->batchCount ?? 0),
            'productCount'      => (int) ($row->productCount ?? 0),
            'totalQuantity'     => (float) ($row->totalQuantity ?? 0),
            'availableQuantity' => (float) ($row->availableQuantity ?? 0),
        ];
    }

    /* ------------------------------------------------------------------ */
    /*  Internals                                                          */
    /* ------------------------------------------------------------------ */

    private function baseQuery(?array $sectorIds): Builder
    {
        $query = Stock::query()
            ->with([
                'product',
                'product.category',
                'product.subCategory',
                'sector:id,name',
            ])
            ->where('stockCondition', Stock::CONDITION_GOOD)
            ->where('quantity', '>', 0);

        if ($sectorIds !== null) {
            $sectorIds === []
                ? $query->whereRaw('1 = 0')
                : $query->whereIn('sectorId', $sectorIds);
        }

        return $query;
    }

    private function applyFilters(Builder $query, array $f): void
    {
        if (!empty($f['sectorId'])) {
            $query->where('sectorId', (int) $f['sectorId']);
        }

        if (!empty($f['productId'])) {
            $query->where('productId', (int) $f['productId']);
        }

        if (!empty($f['stockPool'])) {
            $query->where('stockPool', $f['stockPool']);
        }

        if (!empty($f['batchNo'])) {
            $query->where('batchNo', 'ilike', '%' . trim($f['batchNo']) . '%');
        }

        // Category / sub-category live on the product
        if (!empty($f['categoryId'])) {
            $query->whereHas('product', fn ($q) => $q->where('categoryId', (int) $f['categoryId']));
        }
        if (!empty($f['subCategoryId'])) {
            $query->whereHas('product', fn ($q) => $q->where('subCategoryId', (int) $f['subCategoryId']));
        }

        if (!empty($f['search'])) {
            $s = '%' . trim($f['search']) . '%';
            $query->where(function ($q) use ($s) {
                $q->where('batchNo', 'ilike', $s)
                  ->orWhereHas('product', fn ($p) => $p->where(self::PRODUCT_NAME_COLUMN, 'ilike', $s));
            });
        }

        // Expiry range
        if (!empty($f['expiryFrom'])) {
            $query->whereDate('expiryDate', '>=', $f['expiryFrom']);
        }
        if (!empty($f['expiryTo'])) {
            $query->whereDate('expiryDate', '<=', $f['expiryTo']);
        }

        // Stock date range (acquiredAt, falling back to created_at)
        if (!empty($f['stockDateFrom'])) {
            $query->whereRaw('COALESCE("acquiredAt"::date, "created_at"::date) >= ?', [$f['stockDateFrom']]);
        }
        if (!empty($f['stockDateTo'])) {
            $query->whereRaw('COALESCE("acquiredAt"::date, "created_at"::date) <= ?', [$f['stockDateTo']]);
        }

        // Expiry shortcuts
        if (!empty($f['expiringInDays'])) {
            $query->whereNotNull('expiryDate')
                ->whereDate('expiryDate', '>=', now()->toDateString())
                ->whereDate('expiryDate', '<=', now()->addDays((int) $f['expiringInDays'])->toDateString());
        }

        $expiredMode = $f['expired'] ?? null; // 'only' | 'exclude' | null
        if ($expiredMode === 'only') {
            $query->whereNotNull('expiryDate')->whereDate('expiryDate', '<', now()->toDateString());
        } elseif ($expiredMode === 'exclude') {
            $query->where(function ($q) {
                $q->whereNull('expiryDate')->orWhereDate('expiryDate', '>=', now()->toDateString());
            });
        }
    }

    private function transform(Stock $stock): array
    {
        $product = $stock->product;
        $expiry  = $stock->expiryDate ? Carbon::parse($stock->expiryDate) : null;
        $stockDt = $stock->acquiredAt ?: $stock->created_at;

        return [
            'stockId'  => $stock->id,

            'sector'   => [
                'id'   => $stock->sectorId,
                'name' => $stock->sector?->name,
            ],

            'product'  => [
                'id'   => $stock->productId,
                'name' => $product?->{self::PRODUCT_NAME_COLUMN} ?? $product?->name,
                'code' => $product?->productId ?? $product?->sku,
            ],
            'category' => [
                'id'   => $product?->categoryId,
                'name' => $product?->category?->name,
            ],
            'subCategory' => [
                'id'   => $product?->subCategoryId,
                'name' => $product?->subCategory?->name,
            ],

            'batchNo'         => $stock->batchNo,
            'lotNo'           => $stock->lotNo,
            'stockPool'       => $stock->stockPool,
            'stockDate'       => $stockDt ? Carbon::parse($stockDt)->toDateString() : null,
            'manufactureDate' => $stock->manufactureDate ? Carbon::parse($stock->manufactureDate)->toDateString() : null,
            'expiryDate'      => $expiry?->toDateString(),
            'daysToExpiry'    => $expiry ? (int) now()->startOfDay()->diffInDays($expiry->startOfDay(), false) : null,
            'expiryStatus'    => $this->expiryStatus($expiry),

            'uomId'           => $stock->uomId,
            'quantity'        => (float) $stock->quantity,
            'reservedQty'     => (float) $stock->reservedQty,
            'availableQty'    => (float) $stock->availableQty,
        ];
    }

    private function expiryStatus(?Carbon $expiry): string
    {
        if (!$expiry) {
            return 'no_expiry';
        }

        $days = (int) now()->startOfDay()->diffInDays($expiry->copy()->startOfDay(), false);

        if ($days < 0) {
            return 'expired';
        }

        return $days <= self::EXPIRING_SOON_DAYS ? 'expiring_soon' : 'valid';
    }
}
