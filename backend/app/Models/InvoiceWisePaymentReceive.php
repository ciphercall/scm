<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InvoiceWisePaymentReceive extends Model
{
    protected $guarded = ['id'];


    public function saleInvoice()
    {
        return $this->belongsTo(Invoice::class, 'invoice_id');
    }
}
