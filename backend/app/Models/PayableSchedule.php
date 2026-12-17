<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PayableSchedule extends Model
{
    use HasFactory;

    protected $table = 'payable_schedules';

    protected $fillable = [
        'invoiceId',
        'companyId',
        'vendorId',
        'grnId',
        'ruleId',
        'baseDate',
        'calculatedDueDate',
        'plannedPaymentDate',
        'termDays',
        'extraDays',
        'status',
        'calculationMeta',
        'remarks',
        'calculatedBy',
        'calculatedAt'
    ];

    protected $casts = [
        'baseDate' => \App\Casts\DateOnlyCast::class,
        'calculatedDueDate' => \App\Casts\DateOnlyCast::class,
        'plannedPaymentDate' => \App\Casts\DateOnlyCast::class,
        'calculationMeta' => 'array',
        'calculatedAt' => 'datetime'
    ];

    /*
    |--------------------------------------------------------------------------
    | Relationships
    |--------------------------------------------------------------------------
    */

    public function invoice()
    {
        return $this->belongsTo(SupplierInvoice::class, 'invoiceId');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function grn()
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'grnId');
    }

    public function rule()
    {
        return $this->belongsTo(PaymentDateRule::class, 'ruleId');
    }

    public function calculatedUser()
    {
        return $this->belongsTo(User::class, 'calculatedBy');
    }
}