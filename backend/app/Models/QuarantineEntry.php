<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class QuarantineEntry extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'entryDate'  => \App\Casts\DateOnlyCast::class,
        'reviewedAt' => 'datetime',
        'photos'     => 'array',
        'attachments'=> 'array',
        'totalQty'   => 'float',
        'totalValue'  => 'float',
        'stockMoved' => 'boolean',
    ];

    protected $appends = [
        'replacementTransferSent',
    ];

    protected $hidden = [
        'replacement_transfer_sent',
    ];

    /* ---------- relationships ---------- */

    public function company(): BelongsTo { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector(): BelongsTo  { return $this->belongsTo(Sector::class, 'sectorId'); }
    /** Reference-only destination sector; no stock transfer is performed to this sector. */
    public function quarantineSector(): BelongsTo { return $this->belongsTo(Sector::class, 'quarantineSectorId'); }
    public function reviewer(): BelongsTo { return $this->belongsTo(User::class, 'reviewedBy'); }
    public function creator(): BelongsTo  { return $this->belongsTo(User::class, 'createdBy'); }
    public function items(): HasMany      { return $this->hasMany(QuarantineItem::class, 'quarantineEntryId'); }
    public function returnItems(): HasMany { return $this->hasMany(QuarantineReturnItem::class, 'quarantineEntryId'); }
    public function repairOrders(): HasMany { return $this->hasMany(RepairOrder::class, 'quarantineEntryId'); }
    public function scrapSales(): HasMany   { return $this->hasMany(ScrapSale::class, 'quarantineEntryId'); }

    /** Linked stock transfers used as replacement movements for this quarantine entry. */
    public function stockTransfers(): HasMany
    {
        return $this->hasMany(StockTransfer::class, 'quarantineId');
    }

    /**
     * True when a replacement stock transfer was already created for this entry
     * (stock_transfers.quarantineId). Exposed on API as replacementTransferSent.
     */
    public function getReplacementTransferSentAttribute(): bool
    {
        if (array_key_exists('replacement_transfer_sent', $this->attributes)) {
            return (bool) $this->attributes['replacement_transfer_sent'];
        }

        if ($this->relationLoaded('stockTransfers')) {
            return $this->stockTransfers->isNotEmpty();
        }

        return $this->stockTransfers()->exists();
    }

    /* ---------- number generator ---------- */

    public static function generateEntryNo(): string
{
    return DB::transaction(function () {
        $year = now()->format('y');
        $month = now()->format('m');
        $prefix = "QRN-{$year}{$month}";
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = QuarantineEntry::withTrashed()
            ->where('entryNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $nextSequence = $last
            ? ((int) substr($last->entryNo, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
    });
}
    /* ---------- totals ---------- */

    public function calculateTotals(): void
    {
        $this->totalItems = $this->items()->count();
        $this->totalQty   = (float) $this->items()->sum('quantity');
        $this->totalValue  = (float) $this->items()->sum('totalCost');
        $this->save();
    }

    /* ---------- status helpers ---------- */

    public function submit(): void
    {
        $this->update(['status' => 'pending_review']);
    }

    public function startReview(int $userId): void
    {
        $this->update([
            'status'     => 'under_review',
            'reviewedBy' => $userId,
            'reviewedAt' => now(),
        ]);
    }

    public function markDecided(): void
    {
        $this->update(['status' => 'decided']);
    }

    public function close(): void
    {
        $this->update(['status' => 'closed']);
    }

    public function cancel(): void
    {
        $this->update(['status' => 'cancelled']);
    }

    /* ---------- queries ---------- */

    public function hasPendingItems(): bool
    {
        return $this->items()
            ->where(function ($query) {
                $query->where('decision', 'pending')
                    ->orWhereColumn('decisionQty', '<', 'quantity');
            })
            ->exists();
    }

    public function allItemsDecided(): bool
    {
        return !$this->hasPendingItems();
    }
}