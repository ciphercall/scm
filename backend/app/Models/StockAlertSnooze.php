<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockAlertSnooze extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'startDate' => \App\Casts\DateOnlyCast::class,
        'reviewDate' => \App\Casts\DateOnlyCast::class,
        'endDate' => \App\Casts\DateOnlyCast::class,
        'endedAt' => 'datetime',
    ];

    public function alert(): BelongsTo
    {
        return $this->belongsTo(StockAlert::class, 'alertId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function snoozedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'snoozedBy');
    }

    public function endedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'endedBy');
    }
}