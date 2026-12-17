<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuarantineItem extends Model
{
    /** Product condition (UI label). Stored in `condition`. */
    public const PRODUCT_CONDITIONS = [
        'good-intact',
        'good-used',
        'used',
        'damaged',
        'defective',
        'expired',
        'contaminated',
        'suspected',
        'other',
    ];

    protected $guarded = ['id'];

    protected $casts = [
        'expiryDate'  => \App\Casts\DateOnlyCast::class,
        'decidedAt'   => 'datetime',
        'quantity'    => 'float',
        'unitCost'    => 'float',
        'totalCost'   => 'float',
        'decisionQty' => 'float',
    ];

    /* ---------- relationships ---------- */

    public function quarantineEntry(): BelongsTo { return $this->belongsTo(QuarantineEntry::class, 'quarantineEntryId'); }
    public function product(): BelongsTo          { return $this->belongsTo(Product::class, 'productId'); }
    public function stock(): BelongsTo            { return $this->belongsTo(Stock::class, 'stockId'); }
    public function unit(): BelongsTo             { return $this->belongsTo(Unit::class, 'uomId'); }
    public function decider(): BelongsTo          { return $this->belongsTo(User::class, 'decidedBy'); }

    /* ---------- decision helpers ---------- */

    public function decide(string $decision, float $qty, int $userId, ?string $remarks = null): void
    {
        $this->update([
            'decision'        => $decision,
            'decisionQty'     => $qty,
            'decidedBy'       => $userId,
            'decidedAt'       => now(),
            'decisionRemarks' => $remarks,
        ]);
    }

    public function isPending(): bool
    {
        return $this->decision === 'pending';
    }
}
