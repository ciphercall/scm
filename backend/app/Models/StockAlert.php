<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StockAlert extends Model
{

use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'isSnoozed' => 'boolean',
        'snoozedUntil' => 'datetime',
        'acknowledgedAt' => 'datetime',
        'resolvedAt' => 'datetime',
    ];

    public function product(): BelongsTo { return $this->belongsTo(Product::class, 'productId'); }
    public function sector(): BelongsTo { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function company(): BelongsTo { return $this->belongsTo(Company::class, 'companyId'); }
    public function acknowledgedBy(): BelongsTo { return $this->belongsTo(User::class, 'acknowledgedBy'); }
    public function resolvedBy(): BelongsTo { return $this->belongsTo(User::class, 'resolvedBy'); }
    public function snoozes(): HasMany { return $this->hasMany(StockAlertSnooze::class, 'alertId'); }
    public function lastSnoozedByUser(): BelongsTo { return $this->belongsTo(User::class, 'lastSnoozedBy'); }

    public function getIsActiveAttribute(): bool
    {
        return $this->status === 'active';
    }

    public function getIsAcknowledgedAttribute(): bool
    {
        return $this->status === 'acknowledged';
    }

    public function getIsResolvedAttribute(): bool
    {
        return $this->status === 'resolved';
    }

    public function getIsSnoozedAttribute(): bool
    {
        return (bool) ($this->attributes['isSnoozed'] ?? false);
    }

    public function acknowledge(int $userId): void
    {
        $this->update(['status' => 'acknowledged', 'acknowledgedBy' => $userId, 'acknowledgedAt' => now()]);
    }

    public function resolve(int $userId): void
    {
        $this->update(['status' => 'resolved', 'resolvedBy' => $userId, 'resolvedAt' => now(), 'isSnoozed' => false, 'snoozedUntil' => null, 'snoozeReason' => null]);
    }

    public function ignore(?int $userId = null): void
    {
        $payload = ['status' => 'ignored', 'isSnoozed' => false, 'snoozedUntil' => null, 'snoozeReason' => null];

        if ($userId !== null && !$this->acknowledgedBy) {
            $payload['acknowledgedBy'] = $userId;
            $payload['acknowledgedAt'] = now();
        }

        $this->update($payload);
    }
  

    public static function generateAlerts(): void 
    {
        // This would typically be called by a Scheduled Job
        $lowStocks = Stock::whereColumn('quantity', '<=', 'reorderLevel')->get();
        foreach ($lowStocks as $stock) {
            self::updateOrCreate(
                ['productId' => $stock->productId, 'sectorId' => $stock->sectorId, 'status' => 'active'],
                ['alertType' => 'low_stock', 'currentQty' => $stock->quantity, 'severity' => 'high']
            );
        }
    }
}