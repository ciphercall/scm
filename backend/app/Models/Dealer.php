<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Dealer extends Model
{
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $table = 'dealers';

    protected $fillable = [
        'dealerCode','dealerType', 'tradeName', 'tradeNameBn', 'contactPerson', 'address',
        'addressBn', 'shippingAddress', 'zoneId', 'divisionId', 'districtId',
        'upazilaId', 'phone', 'email', 'tradeLicenseNo', 'isDueable',
        'dueLimit', 'referenceBy', 'guarantor', 'guarantorPerson',
        'guarantorByCheck', 'dealerGroup', 'crBy', 'appBy', 'status',
        'createdBy', 'updatedBy', 'submittedBy',
        'supplierCode', 'vendorType', 'tinNo', 'vatNo', 'binNo', 'tradeLicenseExpiry',
        'bankInfo', 'paymentTerms', 'paymentTermDays', 'creditLimit', 'currentBalance',
        'isApprovedVendor', 'approvalDate', 'approvedBy', 'rating', 'totalOrders',
        'totalDeliveries', 'onTimeDeliveryRate', 'qualityRating', 'defectRate',
        'averageLeadTime', 'minLeadTime', 'maxLeadTime', 'productCategories',
        'isLocalVendor', 'countryOfOrigin', 'primaryContactName', 'primaryContactPhone',
        'primaryContactEmail', 'salesContactName', 'salesContactPhone',
        'accountsContactName', 'accountsContactPhone', 'website', 'billingAddress',
        'internalNotes', 'documents', 'certifications'
    ];

    protected $casts = [
        'guarantorByCheck' => 'array',
        'isDueable' => 'boolean',
        'bankInfo' => 'array',
        'productCategories' => 'array',
        'documents' => 'array',
        'certifications' => 'array',
        'isApprovedVendor' => 'boolean',
        'isLocalVendor' => 'boolean',
    ];

    protected $dates = ['deleted_at'];

    public function createdBy()
    {
        return $this->hasOne(User::class, 'id', 'crBy');
    }

    public function approvedBy()
    {
        return $this->hasOne(User::class, 'id', 'appBy');
    }

    public function approvedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function zone()
    {
        return $this->hasOne(Zone::class, 'id', 'zoneId');
    }

    public function division()
    {
        return $this->hasOne(Division::class, 'id', 'divisionId');
    }

    public function district()
    {
        return $this->hasOne(District::class, 'id', 'districtId');
    }

    public function upazila()
    {
        return $this->hasOne(Upazila::class, 'id', 'upazilaId');
    }

    public function getBankAccountsAttribute(): array
    {
        return $this->bankInfo['accounts'] ?? [];
    }

    //dealer unique code
    public static function boot()
    {
        parent::boot();

        static::creating(function ($model) {

            $model->dealerCode = 'DLR' . date('y') . str_pad(self::max('id') + 1, 4, '0', STR_PAD_LEFT);
        });

        static::saving(function (self $model) {
            if ($model->approvedBy && !$model->appBy) {
                $model->appBy = $model->approvedBy;
            }

            if ($model->appBy && !$model->approvedBy) {
                $model->approvedBy = $model->appBy;
            }
        });
    }

}
