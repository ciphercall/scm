<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WarrantyClaimReturnItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'returnQty' => 'float',
        'returnedAt' => 'datetime',
    ];

    public function warrantyClaim(): BelongsTo
    {
        return $this->belongsTo(WarrantyClaim::class, 'warrantyClaimId');
    }

    public function warrantyClaimItem(): BelongsTo
    {
        return $this->belongsTo(WarrantyClaimItem::class, 'warrantyClaimItemId');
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
