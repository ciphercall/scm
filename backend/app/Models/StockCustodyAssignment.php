<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class StockCustodyAssignment extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'assignedQty' => 'float',
        'returnedQty' => 'float',
        'unitCost' => 'float',
        'bookValue' => 'float',
        'assignedAt' => 'datetime',
        'expectedReturnAt' => 'datetime',
        'returnedAt' => 'datetime',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function stock(): BelongsTo
    {
        return $this->belongsTo(Stock::class, 'stockId');
    }

    public function assignedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignedBy');
    }

    public function balanceQty(): float
    {
        return max(0, (float) $this->assignedQty - (float) $this->returnedQty);
    }
}
