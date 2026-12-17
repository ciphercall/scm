<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RepairOrderItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'quantity'            => 'float',
        'unitCost'            => 'float',
        'estimatedRepairCost' => 'float',
        'actualRepairCost'    => 'float',
        'repairedQty'         => 'float',
        'failedQty'           => 'float',
    ];

    /* ---------- relationships ---------- */

    public function repairOrder(): BelongsTo    { return $this->belongsTo(RepairOrder::class, 'repairOrderId'); }
    public function quarantineItem(): BelongsTo { return $this->belongsTo(QuarantineItem::class, 'quarantineItemId'); }
    public function product(): BelongsTo        { return $this->belongsTo(Product::class, 'productId'); }
    public function unit(): BelongsTo           { return $this->belongsTo(Unit::class, 'uomId'); }
    public function materials(): HasMany
    {
        return $this->hasMany(RepairOrderMaterial::class, 'repairOrderItemId');
    }

    /* ---------- outcome helpers ---------- */

    public function markRepaired(float $repairedQty, float $failedQty, float $actualCost, ?string $notes = null, ?string $disposition = null): void
    {
        $this->update([
            // Nothing repaired: the whole line is routed by the chosen disposition (scrap_sale | wastage).
            'repairOutcome'    => $repairedQty > 0
                ? ($failedQty > 0 ? 'partially_repaired' : 'repaired')
                : (in_array($disposition, ['scrap_sale', 'wastage'], true) ? $disposition : 'wastage'),
            'repairedQty'      => $repairedQty,
            'failedQty'        => $failedQty,
            // What happens to the failed units: scrap_sale | wastage | return_to_sector.
            'failedDisposition' => $failedQty > 0
                ? (in_array($disposition, ['scrap_sale', 'wastage', 'return_to_sector'], true) ? $disposition : 'wastage')
                : null,
            'actualRepairCost' => $actualCost,
            'repairNotes'      => $notes,
        ]);
    }
}