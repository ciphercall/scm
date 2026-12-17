<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\{BelongsTo, HasMany};

class StockReceive extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'transferId', 'transferFrom', 'receiveHead', 'receiveStore',
        'invoiceNo', 'invoiceDate', 'unloadBy', 'labourId',
        'labourBill', 'isLabourBill', 'billingHead', 'remark',
        'createdBy', 'approvedBy', 'status'
    ];

    protected $casts = [
        'invoiceDate' => \App\Casts\DateOnlyCast::class,
        'isLabourBill' => 'boolean',
        'labourBill' => 'decimal:2',
    ];

    // Relationships
    public function details(): HasMany
    {
        return $this->hasMany(StockReceiveDetails::class, 'receiveId');
    }

    public function transfer(): BelongsTo
    {
        return $this->belongsTo(StockTransfer::class, 'transferId');
    }

    public function sourceSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'transferFrom');
    }

    public function receiverHead(): BelongsTo
    {
        return $this->belongsTo(User::class, 'receiveHead');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'receiveStore');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    // Scopes
    public function scopeDraft($query)
    {
        return $query->where('status', 'draft');
    }

    public function scopePending($query)
    {
        return $query->where('status', 'pending');
    }

    public function scopeApproved($query)
    {
        return $query->where('status', 'approved');
    }

    // Business Rules
    public function canEdit(): bool
    {
        return in_array($this->status, ['draft', 'pending']);
    }

    public function canApprove(): bool
    {
        return $this->status === 'pending';
    }
}