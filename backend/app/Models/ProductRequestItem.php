<?php
// app/Models/ProductRequestItem.php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductRequestItem extends Model
{
    protected $fillable = [
        'requestId',
        'productId',
        'departmentId',
        'requestedQty',
        'approvedQty',
        'issuedQty',
        'pendingQty',
        'uomId',
        'baseQuantity',
        'conversionFactor',
        'estimatedUnitPrice',
        'estimatedAmount',
        'specifications',
        'remarks',
        'image',
        'multiImage',
        'status',
        'rejectionReason',
        'fulfillmentSource',
        'issueId',
        'prItemId',
        'withSample',
    ];

      protected $casts = [
        'multiImage' => 'array', 
        'withSample' => 'boolean',
    ];


    protected static function booted(): void
    {
        static::saving(function (self $item) {
            $item->estimatedAmount = round(
                ($item->requestedQty ?? 0) * ($item->estimatedUnitPrice ?? 0),
                2
            );
        });
    }

    public function setUnitPriceAttribute($value)
    {
        $this->attributes['estimatedUnitPrice'] = $value;
    }

    public function request()
    {
        return $this->belongsTo(ProductRequest::class, 'requestId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function department()
    {
        return $this->belongsTo(Department::class, 'departmentId');
    }

    public function unit()
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    public function updateStatus(string $status): bool
    {
        $this->status = $status;
        return $this->save();
    }
}