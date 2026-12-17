<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QcChallanLot extends Model
{
    protected $table = 'qc_challan_lots';

    protected $fillable = [
        'companyId',
        'challanNo',
        'lotNo',
    ];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }
}
