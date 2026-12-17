<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuarantineReturnItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'returnQty' => 'float',
        'returnedAt' => 'datetime',
    ];

    public function quarantineEntry(): BelongsTo
    {
        return $this->belongsTo(QuarantineEntry::class, 'quarantineEntryId');
    }

    public function quarantineItem(): BelongsTo
    {
        return $this->belongsTo(QuarantineItem::class, 'quarantineItemId');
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
