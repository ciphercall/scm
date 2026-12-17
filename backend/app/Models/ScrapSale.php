<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Casts\Attribute;

class ScrapSale extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'quarantineEntryIds' => 'array',
        'saleDate'           => \App\Casts\DateOnlyCast::class,
        'attachments'        => 'array',
        'totalQty'           => 'float',
        'saleTotalAmount' => 'float',
        'totalAmount'        => 'float',
        'receivedAmount'     => 'float',
        'pendingAmount'      => 'float',
    ];

    
    protected function quarantineEntryIds(): Attribute
    {
        return Attribute::make(
            get: fn ($value) => $value ? json_decode($value, true) : [],
            set: fn ($value) => is_array($value) ? json_encode(array_map('intval', $value)) : json_encode([])
        );
    }

    public function company(): BelongsTo         { return $this->belongsTo(Company::class, 'companyId'); }
    public function disposal(): BelongsTo        { return $this->belongsTo(Disposal::class, 'disposalId'); }
    public function quarantineEntry(): BelongsTo { return $this->belongsTo(QuarantineEntry::class, 'quarantineEntryId'); }
    public function buyer(): BelongsTo           { return $this->belongsTo(ScrapBuyer::class, 'buyerId'); }
    public function items(): HasMany             { return $this->hasMany(ScrapSaleItem::class, 'scrapSaleId'); }
    public function returnItems(): HasMany             { return $this->hasMany(ScrapSaleReturnItem::class, 'scrapSaleItemId'); }
    public function creator(): BelongsTo         { return $this->belongsTo(User::class, 'createdBy'); }

    // public function calculateTotals(): void
    // {
    //     $this->totalItems    = $this->items()->count();
    //     $this->totalQty      = (float) $this->items()->sum('quantity');
    //     $this->totalAmount   = (float) $this->items()->sum('totalAmount');
    //     $this->pendingAmount = max(0, $this->totalAmount - (float) $this->receivedAmount);
    //     $this->save();
    // }

    public function calculateTotals(): void
{
    $this->totalItems  = $this->items()->count();
    $this->totalQty    = (float) $this->items()->sum('quantity');
    $this->totalAmount = (float) $this->items()->sum('totalAmount');

    $payable = $this->saleTotalAmount !== null
        ? (float) $this->saleTotalAmount
        : $this->totalAmount;

    $this->pendingAmount = max(0, $payable - (float) $this->receivedAmount);
    $this->save();
}
}