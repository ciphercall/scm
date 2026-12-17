<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkOrderStockMovement extends Model
{
    protected $table = 'work_order_stock_movements';

    public const REASON_RELEASE_FUND = 'release_fund';
    public const REASON_TOP_UP = 'top_up';
    public const REASON_ISSUE_PLAN = 'issue_plan';
    public const REASON_CONSUME_FINALIZE = 'consume_finalize';
    public const REASON_CONSUME_OUTPUT = 'consume_output';
    public const REASON_CONSUME_REVERSE = 'consume_reverse';
    public const REASON_RETURN_TO_SECTOR = 'return_to_sector';
    public const REASON_CANCEL_RESTORE = 'cancel_restore';
    public const REASON_WASTAGE = 'wastage';

    protected $fillable = [
        'workOrderStockId',
        'workOrderId',
        'productId',
        'qty',
        'unitCost',
        'remainingQty',
        'direction',
        'reason',
        'stockLedgerId',
        'sourceMovementId',
        'productRequestId',
        'productionOutputId',
        'createdBy',
    ];

    protected $casts = [
        'qty' => 'decimal:4',
        'unitCost' => 'decimal:4',
        'remainingQty' => 'decimal:4',
    ];

    public function workOrderStock(): BelongsTo
    {
        return $this->belongsTo(WorkOrderStock::class, 'workOrderStockId');
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class, 'workOrderId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function sourceMovement(): BelongsTo
    {
        return $this->belongsTo(self::class, 'sourceMovementId');
    }

    public function stockLedger(): BelongsTo
    {
        return $this->belongsTo(StockLedger::class, 'stockLedgerId');
    }
}
