<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VendorProductScore extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'rawValue' => 'float',
        'scoreValue' => 'float',
    ];

    public function scorecard(): BelongsTo
    {
        return $this->belongsTo(VendorScorecard::class, 'scorecardId');
    }

    public function factor(): BelongsTo
    {
        return $this->belongsTo(VendorScoreFactor::class, 'factorId');
    }
}