<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class DebitNote extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'debitNoteNo', 'vendorId', 'invoiceId', 'companyId',
        'debitNoteDate', 'reason',
        'amount', 'taxAmount', 'totalAmount',
        'paidAmount', 'balanceAmount',
        'description', 'attachments',
        'status', 'createdBy'
    ];

    protected $casts = [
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

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function confirm(): void
    {
        $this->update(['status' => 'confirmed']);
    }
}
