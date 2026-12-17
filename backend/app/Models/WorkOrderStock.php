<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkOrderStock extends Model
{
    protected $table = 'work_order_stocks';

    protected $fillable = [
        'workOrderId',
        'companyId',
        'sectorId',
        'productId',
        'quantity',
        'issuedToProductionQty',
        'consumedQty',
        'returnedQty',
    ];

    protected $casts = [
        'quantity' => 'decimal:4',
        'issuedToProductionQty' => 'decimal:4',
        'consumedQty' => 'decimal:4',
        'returnedQty' => 'decimal:4',
    ];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class, 'workOrderId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function movements(): HasMany
    {
        return $this->hasMany(WorkOrderStockMovement::class, 'workOrderStockId');
    }

    /** Qty still on-hand in WO local after returns. */
    public function remainingQty(): float
    {
        return max((float) $this->quantity - (float) $this->returnedQty, 0);
    }

    /** Qty funded but not yet consumed or returned. */
    public function unusedReturnableQty(): float
    {
        $onHand = $this->remainingQty();

        return max($onHand - (float) $this->consumedQty, 0);
    }

    public function shortfallAgainstRequired(float $requiredQty): float
    {
        return max($requiredQty - (float) $this->quantity, 0);
    }
}
