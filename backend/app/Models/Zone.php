<?php

namespace App\Models;

use App\Traits\HasDataAccess;
use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Zone extends Model
{
    use HasDataAccess, HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    public function districts()
    {
        return $this->belongsToMany(District::class, 'zone_has_districts', 'zoneId', 'districtId');
    }

    protected function getAccessType(): string
    {
        return 'zone';
    }
}
