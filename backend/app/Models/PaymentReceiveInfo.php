<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentReceiveInfo extends Model
{
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    protected $fillable = [
        'voucherNo',
        'companyId',
        'recType',
        'chartOfHeadId',
        'amount',
        'recDate',
        'invoiceType',
        'checkNo',
        'checkDate',
        'trxId',
        'ref',
        'status',
        'createdBy',
        'updatedBy',
        'submittedBy',
        'approvedBy',
        'modifiedBy',
        'deletedBy',
        'paymentType',
        'paymentMode',
        'paymentFor',
        'note',
        'appBy',
    ];

    public function company()
    {
        return $this->hasOne(Company::class, 'id', 'companyId');
    }

    public function dealer()
    {
        return $this->hasOne(Dealer::class, 'id', 'chartOfHeadId');
    }

    public function employee()
    {
        return $this->hasOne(Employee::class, 'id', 'chartOfHeadId');
    }

    public function bank()
    {
        return $this->hasOne(BankList::class, 'id', 'paymentType');
    }

    public function pFor()
    {
        return $this->hasOne(PaymentType::class, 'id', 'paymentFor');
    }

    public function createBy()
    {
        return $this->hasOne(User::class, 'id', 'createdBy');
    }

    /** Legacy relation for appBy (controllers still eager-load approvedBy) */
    public function approvedBy()
    {
        return $this->hasOne(User::class, 'id', 'appBy');
    }

    public function invoicePaymentReceivesList(): HasMany
    {
        return $this->hasMany(InvoiceWisePaymentReceive::class, 'paymentReceiveId', 'id');
    }

    public static function boot()
    {
        parent::boot();

        static::creating(function ($model) {
            $model->voucherNo = 'PRI' . date('y') . date('m') . str_pad(self::max('id') + 1, 4, '0', STR_PAD_LEFT);
        });
    }
}
