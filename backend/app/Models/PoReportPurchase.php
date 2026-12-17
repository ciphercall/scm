<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PoReportPurchase extends Model
{
    protected $table = 'audit_po_purchase_view';
    protected $primaryKey = null;
    public $incrementing = false;
    public $timestamps = false;
}
