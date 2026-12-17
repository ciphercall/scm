<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RepairReturnItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'returnQty' => 'float',
        'returnedAt' => 'datetime',
    ];

    public function repairOrder(): BelongsTo
    {
        return $this->belongsTo(RepairOrder::class, 'repairOrderId');
    }

    public function repairOrderItem(): BelongsTo
    {
        return $this->belongsTo(RepairOrderItem::class, 'repairOrderItemId');
    }

    public function returnSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'returnSectorId');
    }

    public function returnedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'returnedBy');
    }
}
