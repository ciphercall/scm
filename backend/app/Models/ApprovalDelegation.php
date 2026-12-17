<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

class ApprovalDelegation extends Model
{
    /** @use HasFactory<\Database\Factories\ApprovalDelegationFactory> */
    use HasFactory, SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'documentTypes' => 'array',
        'isActive' => 'boolean',
    ];

    public function fromUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'fromUserId');
    }

    public function toUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'toUserId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function scopeActive(Builder $query): Builder
    {
        $today = Carbon::today()->toDateString();

        return $query->where('isActive', true)
            ->whereDate('startDate', '<=', $today)
            ->whereDate('endDate', '>=', $today);
    }

    public function isCurrentlyActive(): bool
    {
        $today = Carbon::today()->toDateString();

        return (bool) $this->isActive
            && $this->startDate <= $today
            && $this->endDate >= $today;
    }
}
