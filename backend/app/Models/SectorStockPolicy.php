<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SectorStockPolicy extends Model
{
    use HasUserAttribution;

    protected $guarded = ['id'];

    protected $casts = [
        'minQty' => 'float',
        'maxQty' => 'float',
        'reorderLevel' => 'float',
        'safetyStock' => 'float',
        'isActive' => 'boolean',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function updatedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }
}
