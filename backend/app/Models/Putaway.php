<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;

class Putaway extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    
    protected function casts(): array
    {
        return [
            'putawayDate' => \App\Casts\DateOnlyCast::class,
            'completedAt' => 'datetime',
            'totalItems'  => 'integer',
            'totalQty'    => 'float',
            'status'      => 'string',
        ];
    }

    /* ========= RELATIONSHIPS ========= */

    public function grn(): BelongsTo
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'grnId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PutawayItem::class, 'putawayId');
    }

    public function assignedToUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignedTo');
    }

    public function completedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completedBy');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    /* ========= METHODS ========= */

    /**
     * Transitions status to in_progress.
     */
    public function start(): void
    {
        $this->update(['status' => 'in_progress']);
    }

    /**
     * Transitions status to completed and sets completion timestamp.
     */
    public function complete(): void
    {
        $this->update([
            'status' => 'completed',
            'completedAt' => now()
        ]);
    }

    /**
     * Transitions status to cancelled.
     */
    public function cancel(): void
    {
        $this->update(['status' => 'cancelled']);
    }

    /**
     * Calculates sum of all item quantities.
     */
    public function getTotalPutawayQty(): float
    {
        return (float) $this->items()->sum('putawayQty');
    }

    /**
     * Retrieves all items currently in pending status.
     */
    public function getPendingItems(): Collection
    {
        return $this->items()->where('status', 'pending')->get();
    }

    /* ========= BOOT METHOD ========= */

    /**
     * Auto-generate Putaway Numbers consistent with Product and QC flow.
     */
    public static function boot()
    {
        parent::boot();

        static::creating(function ($model) {
            if (empty($model->putawayNo)) {
                // Generates format: PA-2600001
                $prefix = 'PA-' . date('y');
                $nextId = self::withTrashed()->max('id') + 1;
                $model->putawayNo = $prefix . str_pad($nextId, 5, '0', STR_PAD_LEFT);
            }
        });
    }
}