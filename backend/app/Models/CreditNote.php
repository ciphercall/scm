<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class CreditNote extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'creditNoteNo', 'vendorId', 'invoiceId', 'grnId', 'companyId',
        'creditNoteDate', 'reason',
        'amount', 'taxAmount', 'totalAmount',
        'usedAmount', 'balanceAmount',
        'description', 'items', 'attachments',
        'status', 'createdBy', 'approvedBy'
    ];

    protected $casts = [
        'items' => 'array',
        'attachments' => 'array'
    ];

    

    public function vendor()
{
    return $this->belongsTo(Vendor::class, 'vendorId');
}

public function company()
{
    return $this->belongsTo(Company::class, 'companyId');
}

public function invoice()
{
    return $this->belongsTo(SupplierInvoice::class, 'invoiceId');
}

public function grn()
{
    return $this->belongsTo(GoodsReceiveNote::class, 'grnId');
}

public function creator()
{
    return $this->belongsTo(User::class, 'createdBy');
}

public function approver()
{
    return $this->belongsTo(User::class, 'approvedBy');
}

    public function getUsableAmount(): float
    {
        return $this->balanceAmount;
    }

    public function confirm(): void
    {
        $this->update(['status' => 'confirmed']);
    }

    public function apply(float $amount): void
    {
        $this->increment('usedAmount', $amount);
        $this->decrement('balanceAmount', $amount);
        $this->update(['status' => 'applied']);
    }
}
