<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CompanyMainInventorySector extends Model
{
    protected $fillable = [
        'companyId',
        'sectorId',
    ];

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }
}