<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PoApproval extends Model
{
    public function purchaseOrder() { return $this->belongsTo(PurchaseOrder::class, 'poId'); }
    public function assignedTo() { return $this->belongsTo(User::class, 'assignedToUserId'); }
    public function actedBy() { return $this->belongsTo(User::class, 'actedByUserId'); }
}
