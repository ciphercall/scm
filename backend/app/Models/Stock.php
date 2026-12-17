<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Stock extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = ['id'];


protected $casts = [
    'manufactureDate' => \App\Casts\DateOnlyCast::class,
    'expiryDate'      => \App\Casts\DateOnlyCast::class,
    'acquiredAt'      => \App\Casts\DateOnlyCast::class,
    'lastMovementAt'  => 'datetime',
    'lastDepreciationAppliedAt' => 'datetime',
    'quantity'        => 'float',
    'availableQty'    => 'float',
    'reservedQty'     => 'float',
    'originalUnitCost' => 'float',
    'bookValue'       => 'float',
];

    public const POOL_AVAILABLE = 'available';
    public const POOL_QUARANTINE = 'quarantine';
    public const POOL_IN_REPAIR = 'in_repair';
    public const POOL_WARRANTY_HOLD = 'warranty_hold';
    public const POOL_QC_FAILED = 'qc_failed';
    public const POOL_WIP = 'wip';
    public const POOL_IN_CUSTODY = 'in_custody';

    public const CONDITION_GOOD = 'good';
    public const CONDITION_USED = 'used';

    /**
     * Relationships
     */
    public function product(): BelongsTo { return $this->belongsTo(Product::class, 'productId'); }
    public function unit(): BelongsTo { return $this->belongsTo(Unit::class, 'uomId'); }
    public function sector(): BelongsTo { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function company(): BelongsTo { return $this->belongsTo(Company::class, 'companyId'); }
    public function ledgerEntries(): HasMany { return $this->hasMany(StockLedger::class, 'stockId'); }
    public function reservations(): HasMany { return $this->hasMany(StockReservation::class, 'stockId'); }
    public function custodyAssignments(): HasMany { return $this->hasMany(StockCustodyAssignment::class, 'stockId'); }
    public function valuation(): HasOne { return $this->hasOne(StockValuation::class, 'productId', 'productId'); }

    /**
     * Methods
     */
   public function getAvailableQty(): float 
    {
        return (float) ($this->quantity - $this->reservedQty);
    }

    public function reserve(float $qty): void 
    {
        $this->reservedQty += $qty;
        $this->availableQty = $this->getAvailableQty();
        $this->save();
    }

    public function release(float $qty): void 
    {
        $this->reservedQty = max(0, $this->reservedQty - $qty);
        $this->availableQty = $this->getAvailableQty();
        $this->save();
    }

// public function addQty($qty, $unitCost)
// {
//     $this->quantity += $qty;
//     $this->availableQty += $qty;
//     $this->unitCost = $unitCost;
//     $this->totalValue = $this->quantity * $unitCost;
//     return $this->save(); 
// }

public function addQty(float $qty, float $unitCost = 0): void
{
    $this->quantity += $qty;
    $this->availableQty += $qty;
    $this->totalValue += ($qty * $unitCost);

    if ($this->quantity > 0) {
        $this->unitCost = $this->totalValue / $this->quantity;
    }

    $this->save();
}

public function removeQuantity(float $qty): void
{
    $this->quantity = max(0, $this->quantity - $qty);
    $this->availableQty = max(0, $this->quantity - $this->reservedQty);
    $this->totalValue = max(0, $this->totalValue - ($qty * $this->unitCost));

    if ($this->quantity > 0) {
        $this->unitCost = $this->totalValue / $this->quantity;
    } else {
        $this->unitCost = 0;
    }

    $this->save();
}

    public function deductQty(float $qty): void 
    {
        $this->quantity -= $qty;
        $this->availableQty = $this->getAvailableQty();
        $this->save();
    }
    

    public function transfer(int $newSectorId, float $qty): bool 
    {
        if ($this->getAvailableQty() < $qty) return false;
        
        $this->deductQty($qty);
        return true;
    }


    public function isLowStock(): bool 
    {
        return $this->product && $this->quantity <= ($this->product->reorderLevel ?? 0);
    }

    public function isExpiringSoon(int $days = 30): bool 
    {
        return $this->expiryDate && now()->diffInDays($this->expiryDate, false) <= $days;
    }

    public function isExpired(): bool 
    {
        return $this->expiryDate && now()->isAfter($this->expiryDate);
    }

    public function daysToExpiry(): ?int
{
    if (!$this->expiryDate) {
        return null;
    }

    // Returns the difference in days between now and the expiry date
    return (int) now()->diffInDays($this->expiryDate, false);
}

    /** Scopes **/
    public function scopeExpiring(Builder $query, int $days = 30): Builder
    {
        return $query
            ->whereNotNull('expiryDate')
            ->whereBetween('expiryDate', [now(), now()->addDays($days)]);
    }

    public function scopeExpired(Builder $query): Builder
    {
        return $query
            ->whereNotNull('expiryDate')
            ->where('expiryDate', '<', now());
    }

    public function scopeGetExpiringStock(Builder $query, int $days = 30): Builder
    {
        return $this->scopeExpiring($query, $days);
    }

    public function scopeGetExpiredStock(Builder $query): Builder
    {
        return $this->scopeExpired($query);
    }
}