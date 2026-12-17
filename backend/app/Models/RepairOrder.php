<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

class RepairOrder extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'repairDate'             => \App\Casts\DateOnlyCast::class,
        'expectedCompletionDate' => \App\Casts\DateOnlyCast::class,
        'actualCompletionDate'   => \App\Casts\DateOnlyCast::class,
        'approvedAt'             => 'datetime',
        'completedAt'            => 'datetime',
        'attachments'            => 'array',
        'totalQty'               => 'float',
        'estimatedCost'          => 'float',
        'actualCost'             => 'float',
        'materialCost'           => 'float',
    ];

    /* ---------- relationships ---------- */

    public function company(): BelongsTo         { return $this->belongsTo(Company::class, 'companyId'); }
    public function quarantineEntry(): BelongsTo { return $this->belongsTo(QuarantineEntry::class, 'quarantineEntryId'); }
    public function repairVendor(): BelongsTo    { return $this->belongsTo(Vendor::class, 'repairVendorId'); }
    public function returnSector(): BelongsTo    { return $this->belongsTo(Sector::class, 'returnSectorId'); }
    public function approver(): BelongsTo        { return $this->belongsTo(User::class, 'approvedBy'); }
    public function completer(): BelongsTo       { return $this->belongsTo(User::class, 'completedBy'); }
    public function creator(): BelongsTo         { return $this->belongsTo(User::class, 'createdBy'); }
    public function items(): HasMany             { return $this->hasMany(RepairOrderItem::class, 'repairOrderId'); }
    public function returnItems(): HasMany       { return $this->hasMany(RepairReturnItem::class, 'repairOrderId'); }
    public function materials(): HasMany         { return $this->hasMany(RepairOrderMaterial::class, 'repairOrderId'); }

    /* ---------- number generator ---------- */

   public static function generateRepairNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "RPR-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = RepairOrder::withTrashed()
                ->where('repairNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->repairNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }

    /* ---------- totals ---------- */

    public function calculateTotals(): void
    {
        $this->totalItems     = $this->items()->count();
        $this->totalQty       = (float) $this->items()->sum('quantity');
        $this->estimatedCost  = (float) $this->items()->sum('estimatedRepairCost');
        $this->actualCost     = (float) $this->items()->sum('actualRepairCost');
        $this->materialCost   = (float) $this->materials()->whereIn('status', ['reserved', 'consumed'])->sum('totalCost');
        $this->save();
    }

    /* ---------- status helpers ---------- */

    public function submit(): void
    {
        $this->update(['status' => 'pending_approval']);
    }

    public function approve(int $userId): void
    {
        $this->update([
            'status'     => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);
    }

    public function startRepair(): void
    {
        $this->update(['status' => 'in_repair']);
    }

    public function complete(int $userId): void
    {
        $this->update([
            'status'               => 'completed',
            'completedBy'          => $userId,
            'completedAt'          => now(),
            'actualCompletionDate' => now()->toDateString(),
        ]);
    }

    public function markReturnedToStock(): void
    {
        $this->update(['status' => 'returned_to_stock']);
    }

    public function markFailed(): void
    {
        $this->update(['status' => 'failed']);
    }

    public function cancel(): void
    {
        $this->update(['status' => 'cancelled']);
    }
}
