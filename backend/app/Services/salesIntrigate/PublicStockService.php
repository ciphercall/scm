<?php

namespace App\Services\salesIntrigate;

use App\Models\Stock;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class PublicStockService
{
    /**
     * Paginated good-stock rows (one row per stock record, i.e. per batch).
     *
     * @param array<string, mixed> $filters
     * @param array<int>|null      $sectorIds null = no sector restriction
     */
    public function getGoodStock(array $filters, ?array $sectorIds = null): LengthAwarePaginator
    {
        $perPage = (int) ($filters['perPage'] ?? 50);

        return $this->baseQuery($filters, $sectorIds)
            ->select([
                's.id as stockId',
                's.productId as productId',
                's.sectorId as sectorId',
                's.batchNo as batchNo',
                's.lotNo as lotNo',
                's.manufactureDate as manufactureDate',
                's.acquiredAt as stockDate',
                's.expiryDate as expiryDate',
                's.quantity as quantity',
                's.reservedQty as reservedQty',
                's.availableQty as availableQty',
                's.unitCost as unitCost',
                's.stockCondition as stockCondition',
                's.stockPool as stockPool',
                'cat.id as categoryId',
                'cat.name as categoryName',
                'sub.id as subCategoryId',
                'sub.subCategoryName as subCategoryName',
                'u.name as uom',
            ])
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as sku')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->orderBy('productName')
            ->orderByRaw('s."expiryDate" ASC NULLS LAST')
            ->orderBy('s.id')
            ->paginate($perPage)
            ->through(fn ($row) => [
                'stockId'         => (int) $row->stockId,
                'productId'       => (int) $row->productId,
                'productName'     => (string) $row->productName,
                'sku'             => (string) $row->sku,
                'categoryId'      => $row->categoryId ? (int) $row->categoryId : null,
                'categoryName'    => $row->categoryName,
                'subCategoryId'   => $row->subCategoryId ? (int) $row->subCategoryId : null,
                'subCategoryName' => $row->subCategoryName,
                'sectorId'        => (int) $row->sectorId,
                'sectorName'      => (string) ($row->sectorName ?? '-'),
                'batchNo'         => $row->batchNo,
                'lotNo'           => $row->lotNo,
                'stockDate'       => $row->stockDate,
                'manufactureDate' => $row->manufactureDate,
                'expiryDate'      => $row->expiryDate,
                'quantity'        => (float) $row->quantity,
                'reservedQty'     => (float) $row->reservedQty,
                'availableQty'    => (float) $row->availableQty,
                'unitCost'        => (float) $row->unitCost,
                'uom'             => $row->uom,
                'stockCondition'  => $row->stockCondition,
                'stockPool'       => $row->stockPool,
            ]);
    }

    /**
     * Totals across ALL rows matching the filters (not just the current page).
     */
    public function getGoodStockSummary(array $filters, ?array $sectorIds = null): array
    {
        $row = $this->baseQuery($filters, $sectorIds)
            ->selectRaw('COUNT(*) as "stockRows"')
            ->selectRaw('COUNT(DISTINCT s."productId") as "products"')
            ->selectRaw('COUNT(DISTINCT s."sectorId") as "sectors"')
            ->selectRaw('COALESCE(SUM(s."availableQty"), 0) as "totalAvailableQty"')
            ->selectRaw('COALESCE(SUM(s."availableQty" * COALESCE(s."unitCost", 0)), 0) as "totalAvailableValue"')
            ->first();

        return [
            'stockRows'           => (int) ($row->stockRows ?? 0),
            'products'            => (int) ($row->products ?? 0),
            'sectors'             => (int) ($row->sectors ?? 0),
            'totalAvailableQty'   => (float) ($row->totalAvailableQty ?? 0),
            'totalAvailableValue' => (float) ($row->totalAvailableValue ?? 0),
        ];
    }

    /**
     * Sectors the caller may see. null = all sectors (public/no user scope).
     *
     * @param array<int>|null $sectorIds
     * @return array<int, array{id:int,name:string}>
     */
    public function getAccessibleSectors(?array $sectorIds = null): array
    {
        return DB::table('sectors as sec')
            ->selectRaw('sec.id as id, COALESCE(sec.name, sec."salesPointName") as name')
            ->when($sectorIds !== null, fn ($q) => $q->whereIn('sec.id', $sectorIds ?: [0]))
            ->orderBy('name')
            ->get()
            ->map(fn ($r) => ['id' => (int) $r->id, 'name' => (string) ($r->name ?? '-')])
            ->values()
            ->all();
    }

    /**
     * Shared joins + filters. Defaults to available / good / non-expired,
     * which is what the controller forces anyway.
     */
    private function baseQuery(array $filters, ?array $sectorIds): Builder
    {
        $today = now()->toDateString();

        $q = DB::table('stocks as s')
            ->join('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('sub_categories as sub', 'sub.id', '=', 'p.subCategoryId')
            ->leftJoin('categories as cat', 'cat.id', '=', 'sub.categoryId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->whereNull('s.deleted_at')
            ->where('s.availableQty', '>', 0)
            ->where('s.stockPool', $filters['stockPool'] ?? Stock::POOL_AVAILABLE)
            ->where('s.stockCondition', $filters['stockCondition'] ?? Stock::CONDITION_GOOD);

        // Sector scope (null => unrestricted)
        if ($sectorIds !== null) {
            $q->whereIn('s.sectorId', $sectorIds ?: [0]);
        }

        // Expiry handling: exclude (default) | only | include
        $expired = $filters['expired'] ?? 'exclude';
        if ($expired === 'exclude') {
            $q->where(fn ($w) => $w->whereNull('s.expiryDate')->orWhere('s.expiryDate', '>=', $today));
        } elseif ($expired === 'only') {
            $q->whereNotNull('s.expiryDate')->where('s.expiryDate', '<', $today);
        }

        $q->when(!empty($filters['sectorId']),      fn ($w) => $w->where('s.sectorId', $filters['sectorId']))
          ->when(!empty($filters['productId']),     fn ($w) => $w->where('s.productId', $filters['productId']))
          ->when(!empty($filters['categoryId']),    fn ($w) => $w->where('cat.id', $filters['categoryId']))
          ->when(!empty($filters['subCategoryId']), fn ($w) => $w->where('sub.id', $filters['subCategoryId']))
          ->when(!empty($filters['batchNo']),       fn ($w) => $w->where('s.batchNo', $filters['batchNo']))
          ->when(!empty($filters['stockDateFrom']), fn ($w) => $w->whereDate('s.acquiredAt', '>=', $filters['stockDateFrom']))
          ->when(!empty($filters['stockDateTo']),   fn ($w) => $w->whereDate('s.acquiredAt', '<=', $filters['stockDateTo']))
          ->when(!empty($filters['expiryFrom']),    fn ($w) => $w->whereDate('s.expiryDate', '>=', $filters['expiryFrom']))
          ->when(!empty($filters['expiryTo']),      fn ($w) => $w->whereDate('s.expiryDate', '<=', $filters['expiryTo']));

        if (!empty($filters['expiringInDays'])) {
            $q->whereNotNull('s.expiryDate')
              ->whereBetween('s.expiryDate', [$today, now()->addDays((int) $filters['expiringInDays'])->toDateString()]);
        }

        if (!empty($filters['search'])) {
            $term = '%' . $filters['search'] . '%';
            $q->where(function ($w) use ($term) {
                $w->where('p.productName', 'ilike', $term)
                  ->orWhere('p.productId', 'ilike', $term)
                  ->orWhere('s.batchNo', 'ilike', $term);
            });
        }

        return $q;
    }
}