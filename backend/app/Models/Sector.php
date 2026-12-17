<?php

namespace App\Models;

use App\Traits\HasDataAccess;
use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Sector extends Model
{
    use HasDataAccess, HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'isMainInventory' => 'boolean',
        'isFarm' => 'boolean',
        'isSalesPoint' => 'boolean',
        'sectorCode' => 'integer',
        'synced_at' => 'datetime',
    ];

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function stocks(): HasMany
    {
        return $this->hasMany(Stock::class, 'sectorId');
    }

    public function mainInventoryCompanyMappings(): HasMany
    {
        return $this->hasMany(CompanyMainInventorySector::class, 'sectorId');
    }

    // Scope for approved sectors
    public function scopeApproved($query)
    {
        return $query->where('status', 'approved');
    }

    // Scope for sales points
    public function scopeSalesPoints($query)
    {
        return $query->approved()->where('isSalesPoint', true);
    }

    // Scope for farms
    public function scopeFarms($query)
    {
        return $query->approved()->where('isFarm', true);
    }

    /** Approved sectors flagged as company main inventory (PR planner / replenishment). */
    public function scopeMainInventory($query)
    {
        return $query->approved()->where('isMainInventory', true);
    }

    protected function getAccessType(): string
    {
        return 'sector';
    }
}
