<?php

namespace App\Services;

use App\Models\ProductSerial;
use App\Models\Stock;
use Illuminate\Support\Facades\DB;

/**
 * Write choke point for the per-serial registry (product_serials).
 *
 * Every flow that persists a comma-separated serialNo string funnels through
 * here so each physical serial gets its own row keyed UNIQUE(productId,
 * serialNo). Location/status always reflect where the serialized unit last
 * landed; terminal statuses (vendor_returned / scrapped / sold / disposed)
 * are only ever set explicitly via transition().
 *
 * The legacy comma-separated columns continue to be written by the callers —
 * this service only maintains the new table.
 */
class ProductSerialService
{
    /**
     * Parse a free-text serial list ("SN1, SN2;SN3\nSN4") into a clean,
     * deduplicated list. First occurrence wins; tokens >255 chars are
     * truncated to match the varchar storage convention.
     *
     * @return array<int, string>
     */
    public function parseSerials(?string $raw): array
    {
        if ($raw === null || trim($raw) === '') {
            return [];
        }

        $serials = [];
        foreach (preg_split('/[,;\r\n]+/', $raw) ?: [] as $token) {
            $token = trim($token);
            if ($token === '') {
                continue;
            }
            $serials[$token] = mb_substr($token, 0, 255);
        }

        return array_values($serials);
    }

    /**
     * Map a stockPool value onto the serial status vocabulary.
     */
    public function poolToStatus(?string $pool): string
    {
        return match ($pool) {
            Stock::POOL_AVAILABLE => ProductSerial::STATUS_IN_STOCK,
            Stock::POOL_IN_CUSTODY => ProductSerial::STATUS_IN_CUSTODY,
            Stock::POOL_QUARANTINE => ProductSerial::STATUS_QUARANTINE,
            Stock::POOL_IN_REPAIR => ProductSerial::STATUS_IN_REPAIR,
            Stock::POOL_WARRANTY_HOLD => ProductSerial::STATUS_WARRANTY_HOLD,
            Stock::POOL_QC_FAILED => ProductSerial::STATUS_QC_FAILED,
            Stock::POOL_WIP => ProductSerial::STATUS_WIP,
            default => ProductSerial::STATUS_UNKNOWN,
        };
    }

    /**
     * Upsert every serial in $raw onto the given stock row — the serialized
     * units now live there with a status derived from the row's pool.
     * Called wherever a stock-landing write carries a serialNo string
     * (StockService::addStock, StockObserver, backfill).
     */
    public function syncListToStock(Stock $stock, ?string $raw): int
    {
        $serials = $this->parseSerials($raw);
        if ($serials === [] || !$stock->productId) {
            return 0;
        }

        return $this->upsertSerials((int) $stock->productId, $serials, [
            'companyId' => $stock->companyId,
            'status' => $this->poolToStatus($stock->stockPool),
            'stockId' => (int) $stock->id,
            'stockCondition' => $stock->stockCondition,
            'sectorId' => $stock->sectorId,
            'batchNo' => $stock->batchNo,
            'lotNo' => $stock->lotNo,
        ]);
    }

    /**
     * Full upsert: insert missing serial rows or overwrite location/status
     * attributes on existing ones. "Latest source wins" semantics — used by
     * stock sync and by the backfill's later (stronger) passes.
     *
     * @param array<int, string>|string $serials  Parsed serial list or raw string.
     * @param array{companyId?:?int,sectorId?:?int,stockId?:?int,stockCondition?:?string,batchNo?:?string,lotNo?:?string,status?:?string} $attrs
     */
    public function upsertSerials(int $productId, array|string $serials, array $attrs = []): int
    {
        $list = is_array($serials) ? array_values(array_filter($serials, 'is_string')) : $this->parseSerials($serials);
        if ($list === [] || $productId <= 0) {
            return 0;
        }

        $now = now();
        $rows = array_map(fn (string $serial) => [
            'productId' => $productId,
            'companyId' => $attrs['companyId'] ?? null,
            'serialNo' => $serial,
            'status' => $attrs['status'] ?? ProductSerial::STATUS_UNKNOWN,
            'stockId' => $attrs['stockId'] ?? null,
            'stockCondition' => $attrs['stockCondition'] ?? null,
            'sectorId' => $attrs['sectorId'] ?? null,
            'batchNo' => $attrs['batchNo'] ?? null,
            'lotNo' => $attrs['lotNo'] ?? null,
            'created_at' => $now,
            'updated_at' => $now,
        ], $list);

        ProductSerial::query()->upsert(
            $rows,
            ['productId', 'serialNo'],
            ['companyId', 'status', 'stockId', 'stockCondition', 'sectorId', 'batchNo', 'lotNo', 'updated_at']
        );

        return count($list);
    }

    /**
     * Register serials seen on a non-stock document (QC chunk log, GRN item,
     * warranty, custody assignment, putaway/vendor-return items ...).
     * Known serials are NOT downgraded — only the supplied attributes are
     * filled in where the row lacks them; unknown serials are created with
     * the given defaults (status falls back to 'unknown').
     *
     * @param array{companyId?:?int,sectorId?:?int,stockId?:?int,stockCondition?:?string,batchNo?:?string,lotNo?:?string,status?:?string} $attrs
     */
    public function register(int $productId, ?string $raw, array $attrs = []): int
    {
        $serials = $this->parseSerials($raw);
        if ($serials === [] || $productId <= 0) {
            return 0;
        }

        $now = now();
        $defaults = [
            'companyId' => $attrs['companyId'] ?? null,
            'status' => $attrs['status'] ?? ProductSerial::STATUS_UNKNOWN,
            'stockId' => $attrs['stockId'] ?? null,
            'stockCondition' => $attrs['stockCondition'] ?? null,
            'sectorId' => $attrs['sectorId'] ?? null,
            'batchNo' => $attrs['batchNo'] ?? null,
            'lotNo' => $attrs['lotNo'] ?? null,
        ];

        // Insert only: never overwrite location/status that a stronger
        // source (stock sync / custody / terminal transition) already set.
        $rows = array_map(fn (string $serial) => $defaults + [
            'productId' => $productId,
            'serialNo' => $serial,
            'created_at' => $now,
            'updated_at' => $now,
        ], $serials);

        ProductSerial::query()->upsert($rows, ['productId', 'serialNo'], ['updated_at']);

        return count($serials);
    }

    /**
     * Explicit status change for serials named by a flow — used by terminal
     * documents (vendor return posted, scrap sale finalized, disposal /
     * write-off) and by moves that name a specific serial subset.
     *
     * @param array{sectorId?:?int,stockId?:?int,stockCondition?:?string,batchNo?:?string,lotNo?:?string} $location
     */
    public function transition(int $productId, string|array $serials, string $status, array $location = []): int
    {
        $list = is_array($serials) ? array_values(array_filter($serials, 'is_string')) : $this->parseSerials($serials);
        if ($list === [] || $productId <= 0) {
            return 0;
        }

        $update = ['status' => $status, 'updated_at' => now()];
        foreach (['sectorId', 'stockId', 'stockCondition', 'batchNo', 'lotNo'] as $column) {
            if (array_key_exists($column, $location)) {
                $update[$column] = $location[$column];
            }
        }

        return ProductSerial::query()
            ->where('productId', $productId)
            ->whereIn('serialNo', $list)
            ->update($update);
    }
}
