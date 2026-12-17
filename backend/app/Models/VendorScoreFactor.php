<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VendorScoreFactor extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'weightPercent' => 'float',
        'isActive' => 'boolean',
    ];

    public function scores(): HasMany
    {
        return $this->hasMany(VendorProductScore::class, 'factorId');
    }
}