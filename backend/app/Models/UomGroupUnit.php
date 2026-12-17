<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UomGroupUnit extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'conversionFactorToReference' => 'float',
        'isActive' => 'boolean',
    ];

    public function group(): BelongsTo
    {
        return $this->belongsTo(UomGroup::class, 'uomGroupId');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'unitId');
    }
}
