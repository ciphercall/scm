<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorQuotationApproval extends Model
{
    protected $fillable = [
        'quotationId',
        'stepOrder',
        'stepName',
        'assignedToUserId',
        'actedByUserId',
        'status',
        'comments',
        'assignedAt',
        'actedAt',
    ];

    protected $casts = [
        'assignedAt' => 'datetime',
        'actedAt' => 'datetime',
    ];

    public function quotation()
    {
        return $this->belongsTo(VendorQuotation::class, 'quotationId');
    }

    public function assignedTo()
    {
        return $this->belongsTo(User::class, 'assignedToUserId');
    }

    public function actedBy()
    {
        return $this->belongsTo(User::class, 'actedByUserId');
    }
}
