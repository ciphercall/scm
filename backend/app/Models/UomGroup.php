<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class UomGroup extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'referenceUnitId' => 'integer',
        'companyId' => 'integer',
    ];

    public function referenceUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'referenceUnitId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function groupUnits(): HasMany
    {
        return $this->hasMany(UomGroupUnit::class, 'uomGroupId');
    }

    public function units(): HasMany
    {
        return $this->groupUnits();
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'uomGroupId');
    }
}
