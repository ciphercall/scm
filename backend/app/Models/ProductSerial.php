<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One row per physical serial number per product — the queryable source of
 * truth for serial traceability. Rows are upserted by ProductSerialService
 * whenever a serial-bearing flow persists a serialNo string; the legacy
 * comma-separated columns are still written in parallel.
 *
 * `status` mirrors the stock pools for live serials and adds terminal states:
 * in_stock | in_custody | quarantine | in_repair | warranty_hold | qc_failed |
 * wip | vendor_returned | scrapped | sold | disposed | unknown.
 *
 * `stockId`/`stockCondition` are plain columns (no FK — stocks is partitioned
 * on a composite key and serials outlive stock-row merges/deletes). They point
 * at the stock row the serialized unit last landed in.
 *
 * @property int $id
 * @property int $productId
 * @property int|null $companyId
 * @property string $serialNo
 * @property string $status
 * @property int|null $stockId
 * @property string|null $stockCondition
 * @property int|null $sectorId
 * @property string|null $batchNo
 * @property string|null $lotNo
 */
class ProductSerial extends Model
{
    use HasFactory;

    protected $table = 'product_serials';

    protected $guarded = ['id'];

    // Live statuses (mirror Stock::POOL_*)
    public const STATUS_IN_STOCK = 'in_stock';
    public const STATUS_IN_CUSTODY = 'in_custody';
    public const STATUS_QUARANTINE = 'quarantine';
    public const STATUS_IN_REPAIR = 'in_repair';
    public const STATUS_WARRANTY_HOLD = 'warranty_hold';
    public const STATUS_QC_FAILED = 'qc_failed';
    public const STATUS_WIP = 'wip';

    // Terminal statuses
    public const STATUS_VENDOR_RETURNED = 'vendor_returned';
    public const STATUS_SCRAPPED = 'scrapped';
    public const STATUS_SOLD = 'sold';
    public const STATUS_DISPOSED = 'disposed';
    public const STATUS_UNKNOWN = 'unknown';

    public const TERMINAL_STATUSES = [
        self::STATUS_VENDOR_RETURNED,
        self::STATUS_SCRAPPED,
        self::STATUS_SOLD,
        self::STATUS_DISPOSED,
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function stock(): BelongsTo
    {
        return $this->belongsTo(Stock::class, 'stockId');
    }

    public function scopeForProduct(Builder $query, int $productId): Builder
    {
        return $query->where('productId', $productId);
    }

    public function scopeInStatus(Builder $query, string|array $status): Builder
    {
        return $query->whereIn('status', (array) $status);
    }

    public function scopeSearch(Builder $query, string $term): Builder
    {
        $term = trim($term);
        if ($term === '') {
            return $query;
        }

        return $query->where('serialNo', 'ilike', '%' . $term . '%');
    }

    public function isTerminal(): bool
    {
        return in_array($this->status, self::TERMINAL_STATUSES, true);
    }
}
