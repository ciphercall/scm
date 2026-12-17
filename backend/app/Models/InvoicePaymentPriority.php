<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InvoicePaymentPriority extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'effectiveFrom' => \App\Casts\DateOnlyCast::class,
        'effectiveTo' => \App\Casts\DateOnlyCast::class,
        'isPinned' => 'boolean',
        'isActive' => 'boolean',
        'setAt' => 'datetime',
        'manualPriority' => 'integer',
    ];

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(SupplierInvoice::class, 'invoiceId');
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(PayableSchedule::class, 'scheduleId');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function setter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'setBy');
    }
}