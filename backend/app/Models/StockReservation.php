<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class StockReservation extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'reservedQty' => 'float',
        'issuedQty' => 'float',
        'pendingQty' => 'float',
        'additionalOverheadCost' => 'float',
        'requiredDate' => \App\Casts\DateOnlyCast::class,
        'expiresAt' => 'datetime',
    ];

    public function stock(): BelongsTo { return $this->belongsTo(Stock::class, 'stockId'); }
    public function product(): BelongsTo { return $this->belongsTo(Product::class, 'productId'); }
    public function sector(): BelongsTo { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'createdBy'); }

    public function getDocument(): MorphTo
    {
        return $this->morphTo(null, 'documentType', 'documentId');
    }

    public function getRemainingQtyAttribute(): float
    {
        return (float) ($this->pendingQty ?? max(0, (float) $this->reservedQty - (float) $this->issuedQty));
    }

    public function getIsActiveAttribute(): bool
    {
        return in_array($this->status, ['active', 'partially_issued'], true) && !$this->getIsExpiredAttribute();
    }

    public function getIsExpiredAttribute(): bool
    {
        return $this->expiresAt !== null
            && now()->isAfter($this->expiresAt)
            && !in_array($this->status, ['fulfilled', 'cancelled'], true);
    }

    public function getIsFulfilledAttribute(): bool
    {
        return $this->status === 'fulfilled';
    }

    public function getIsCancelledAttribute(): bool
    {
        return $this->status === 'cancelled';
    }

    public function isPartiallyIssued(): bool
    {
        return $this->status === 'partially_issued'
            || ((float) $this->issuedQty > 0 && $this->remainingQty > 0);
    }

    public function scopeExpired($query)
    {
        return $query
            ->whereNotNull('expiresAt')
            ->where('expiresAt', '<', now())
            ->whereNotIn('status', ['fulfilled', 'cancelled']);
    }

   public function issue(float $qty): void 
    {
        $this->issuedQty += $qty;
        $this->pendingQty = max(0, $this->reservedQty - $this->issuedQty);
        
        if ($this->pendingQty <= 0) {
            $this->status = 'fulfilled';
        } else {
            $this->status = 'partially_issued';
        }
        $this->save();
    }

    public function cancel(?int $userId = null, bool $releaseStock = true): void 
    {
        if (in_array($this->status, ['fulfilled', 'cancelled'], true)) {
            return;
        }

        if ($releaseStock && $this->remainingQty > 0) {
            $stock = Stock::find($this->stockId);
            if ($stock) {
                $stock->release($this->remainingQty);
            }
        }

        $this->status = 'cancelled';
        $this->save();
    }

    public function isExpired(): bool 
    {
        return $this->expiresAt && now()->isAfter($this->expiresAt);
    }

    public function checkExpiry(): bool
    {
        if (!$this->getIsExpiredAttribute()) {
            return false;
        }

        $this->cancel(null, true);

        return true;
    }
}