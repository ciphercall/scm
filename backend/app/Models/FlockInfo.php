<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FlockInfo extends Model
{
    use HasFactory;

    protected $table = 'flock_info';

    protected $fillable = [
        'flockName',
        'flockType',
        'breed',
        'origin',
        'startDate',
        'male',
        'female',
        'priceM',
        'priceF',
        'note',
        'sectorId',
        'chicksType',
        'others',
        'crBy',
        'appBy',
    ];

    protected $casts = [
        'startDate' => \App\Casts\DateOnlyCast::class,
        'male'      => 'double',
        'female'    => 'double',
        'priceM'    => 'double',
        'priceF'    => 'double',
    ];

    /**
     * Relationship with Sector
     */
    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }
}