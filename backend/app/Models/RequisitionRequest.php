<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RequisitionRequest extends Model
{
    protected $fillable = ['prId', 'requestId'];

    public function purchaseRequisition()
    {
        return $this->belongsTo(PurchaseRequisition::class, 'prId');
    }

    public function productRequest()
    {
        return $this->belongsTo(ProductRequest::class, 'requestId');
    }
}
