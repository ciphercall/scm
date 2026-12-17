<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One physical unit. This row holds only the CURRENT state (sector, stock, holder, status);
 * everything that ever happened to it is in inventory_serials_transactions.
 */
class InventorySerial extends Model
{
    use SoftDeletes;

    protected $table = 'inventory_serials';

    public const STATUS_IN_STOCK = 'in_stock';
    public const STATUS_ISSUED = 'issued';
    public const STATUS_IN_USE = 'in_use';
    public const STATUS_IN_TRANSFER = 'in_transfer';
    public const STATUS_IN_RECEIVE = 'in_receive';
    public const STATUS_UNDER_REPAIR = 'under_repair';
    public const STATUS_UNDER_WARRANTY = 'under_warranty';
    public const STATUS_RETURNED = 'returned';
    public const STATUS_SCRAPPED = 'scrapped';
    public const STATUS_DISPOSED = 'disposed';
    public const STATUS_LOST = 'lost';
    /** Held in a quarantine entry (set/cleared by QuarantineSerialLedgerService). Not user-selectable, so not in STATUSES. */
    public const STATUS_QUARANTINE = 'quarantine';

    /**
     * System-managed statuses. The transfer / receive / quarantine flows set them
     * automatically; the serial edit form may also set them by hand.
     */
    public const SYSTEM_STATUSES = [
        self::STATUS_IN_TRANSFER,
        self::STATUS_IN_RECEIVE,
        self::STATUS_QUARANTINE,
    ];

    /** Every status the edit form accepts: manual statuses plus the system ones. */
    public const ALL_STATUSES = [
        self::STATUS_IN_STOCK,
        self::STATUS_ISSUED,
        self::STATUS_IN_USE,
        self::STATUS_IN_TRANSFER,
        self::STATUS_IN_RECEIVE,
        self::STATUS_UNDER_REPAIR,
        self::STATUS_UNDER_WARRANTY,
        self::STATUS_QUARANTINE,
        self::STATUS_RETURNED,
        self::STATUS_SCRAPPED,
        self::STATUS_DISPOSED,
        self::STATUS_LOST,
    ];

    public const STATUSES = [
        self::STATUS_IN_STOCK,
        self::STATUS_ISSUED,
        self::STATUS_IN_USE,
        self::STATUS_UNDER_REPAIR,
        self::STATUS_UNDER_WARRANTY,
        self::STATUS_RETURNED,
        self::STATUS_SCRAPPED,
        self::STATUS_DISPOSED,
        self::STATUS_LOST,
    ];

    /** What holderId points to for each holderType. 'other' has no target table. */
    public const HOLDER_TABLES = [
        'sector'     => 'sectors',
        'department' => 'departments',
        'employee'   => 'employees',
        'project'    => 'projects',
        'vehicle'    => 'vehicles',
        'flock'      => 'flock_info',
        'asset'      => 'assets',
    ];

    public const HOLDER_TYPES = ['sector', 'department', 'employee', 'project', 'vehicle', 'flock', 'asset', 'other'];

    /** Legacy custody rows use 'user'; the serial vocabulary uses 'employee'. */
    public const HOLDER_TYPE_ALIASES = ['user' => 'employee', 'custody' => 'employee'];

    protected $fillable = [
        'companyId', 'productId', 'vendorId', 'batchId',
        'serial_no', 'barcode_no',
        'sectorId', 'stockId', 'holderType', 'holderId', 'custodyAssignmentId',
        'purchase_date', 'activation_date', 'warranty_months', 'expiry_date',
        'isSoftGen', 'status',
        'created_by', 'updated_by',
    ];

    protected $casts = [
        'isSoftGen'       => 'boolean',
        'purchase_date'   => 'date:Y-m-d',
        'activation_date' => 'date:Y-m-d',
        'expiry_date'     => 'date:Y-m-d',
        'warranty_months' => 'integer',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(InventorySerialTransaction::class, 'serialId');
    }

    public function scopeInStock(Builder $q): Builder
    {
        return $q->where('status', self::STATUS_IN_STOCK);
    }

    public function scopeWarrantyExpiringWithin(Builder $q, int $days): Builder
    {
        return $q->whereNotNull('expiry_date')
            ->whereBetween('expiry_date', [now()->toDateString(), now()->addDays($days)->toDateString()]);
    }

    public function getIsUnderWarrantyAttribute(): bool
    {
        return $this->expiry_date !== null && $this->expiry_date->isFuture();
    }
}