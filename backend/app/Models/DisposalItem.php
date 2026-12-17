<?php

namespace App\Models;

use App\Models\Sector;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DisposalItem extends Model
{
     protected $guarded = [];

    protected $fillable = [
        'disposalId','productId','wastageItemId',
        'quantity','uom','bookValue','recoveryValue',
        'batchNo','remarks','sectorId'
    ];

    public function disposal() { return $this->belongsTo(Disposal::class, 'disposalId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function wastageItem() { return $this->belongsTo(WastageItem::class, 'wastageItemId'); }
    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }
}