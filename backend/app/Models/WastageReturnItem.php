<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WastageReturnItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'returnQty' => 'float',
        'returnedAt' => 'datetime',
    ];

    public function wastage(): BelongsTo
    {
        return $this->belongsTo(Wastage::class, 'wastageId');
    }

    public function wastageItem(): BelongsTo
    {
        return $this->belongsTo(WastageItem::class, 'wastageItemId');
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
