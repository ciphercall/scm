<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PoReportPriceHistory extends Model
{
    protected $table = 'audit_po_price_history_view';
    protected $primaryKey = null;
    public $incrementing = false;
    public $timestamps = false;
}
