<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\{BelongsTo, HasMany};
use Illuminate\Support\Facades\DB;
use App\Models\User;
// use App\Models\LabourGroup;
// use App\Models\AccountLedgerName;
use App\Models\ProductRequest;

class StockTransfer extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Statuses a transfer can be in while stock may still be received
     * against it. Single source of truth shared by the receive service
     * validation and the receivable listing filter so the two can never
     * drift apart again.
     */
    public const RECEIVABLE_STATUSES = ['in_transit', 'partially_received'];

    protected $fillable = [
        'transferNo', 'companyId', 'fromSectorId', 'toSectorId',
        'transferDate', 'expectedArrivalDate',
        'loadBy',
    'labourBill',
    'labourGroupId',
    'transportType',
    'accountHeadId',
    'requestId',
    'quarantineId',
        'actualArrivalDate', 'totalItems', 'totalQty', 'totalValue',
        'transferType', 'transferReason', 'remarks', 'status',
        'requestedBy', 'approvedBy', 'approvedAt', 'dispatchedBy',
        'dispatchedAt', 'vehicleNo', 'driverName', 'receivedBy',
        'receivedAt', 'createdBy',
    ];

    protected $casts = [
        'transferDate' => \App\Casts\DateOnlyCast::class,
        'expectedArrivalDate' => \App\Casts\DateOnlyCast::class,
        'actualArrivalDate' => \App\Casts\DateOnlyCast::class,
        'approvedAt' => 'datetime',
        'dispatchedAt' => 'datetime',
        'receivedAt' => 'datetime',
        'totalQty' => 'decimal:4',
        'totalValue' => 'decimal:2',
    ];

    // Relationships
    public function items(): HasMany
    {
        return $this->hasMany(StockTransferItem::class, 'transferId');
    }

    public function fromSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'fromSectorId');
    }

    public function toSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'toSectorId');
    }
    public function loader()
    {
        return $this->belongsTo(User::class, 'loadBy');
    }

// public function labourGroup()
// {
//     return $this->belongsTo(LabourGroup::class, 'labourGroupId');
// }

// public function accountHead()
// {
//     return $this->belongsTo(AccountLedgerName::class, 'accountHeadId');
// }

public function productRequest()
{
    return $this->belongsTo(ProductRequest::class, 'requestId');
}

public function quarantine()
{
    return $this->belongsTo(QuarantineEntry::class, 'quarantineId');
}
   
   

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requestedBy');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function dispatcher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dispatchedBy');
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'receivedBy');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

        // Business Logic Methods
    public static function generateTransferNo()
    {
        $prefix = 'ST-' . date('Ymd');
        $last = self::where('transferNo', 'like', $prefix . '%')->latest()->first();
        $number = $last ? ((int) substr($last->transferNo, -4)) + 1 : 1;
        return $prefix . str_pad($number, 4, '0', STR_PAD_LEFT);
    }

    public function approve($userId)
    {
        if ($this->status !== 'pending_approval') return false;
        
        return $this->update([
            'status' => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now()
        ]);
    }

    public function dispatch($userId, array $details)
    {
        return DB::transaction(function () use ($userId, $details) {
            $this->update(array_merge($details, [
                'status' => 'in_transit',
                'dispatchedBy' => $userId,
                'dispatchedAt' => now()
            ]));

            foreach ($this->items as $item) {
                // Logic: Deduct from source sector/bin stock here
                $item->update(['status' => 'in_transit']);
            }
            return true;
        });
    }

    public function receive($userId)
    {
        return DB::transaction(function () use ($userId) {
            $allReceived = true;
            foreach ($this->items as $item) {
                if ($item->receivedQty < $item->dispatchedQty) $allReceived = false;
                // Logic: Add to destination sector/bin stock here
            }

            $this->update([
                'status' => $allReceived ? 'received' : 'partially_received',
                'receivedBy' => $userId,
                'receivedAt' => now(),
                'actualArrivalDate' => now()
            ]);
            return true;
        });
    }

    // Scopes
    public function scopeDraft($query)
    {
        return $query->where('status', 'draft');
    }

    public function scopePendingApproval($query)
    {
        return $query->where('status', 'pending_approval');
    }

    public function scopeInTransit($query)
    {
        return $query->where('status', 'in_transit');
    }


    public function canEdit(): bool
    {
        return in_array($this->status, ['draft', 'pending_approval']);
    }

    public function canApprove(): bool
    {
        return $this->status === 'pending_approval';
    }

    public function canDispatch(): bool
    {
        return $this->status === 'approved';
    }

    public function canReceive(): bool
    {
        return in_array($this->status, ['in_transit', 'partially_received']);
    }

    public function updateTotals(): void
    {
        $this->totalItems = $this->items()->count();
        $this->totalQty = $this->items()->sum('requestedQty');
        $this->totalValue = $this->items()->sum('totalCost');
        $this->save();
    }
}
