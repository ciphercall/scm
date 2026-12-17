<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RequestApproval extends Model
{
    protected $fillable = [
        'requestId','stepOrder','stepName',
        'assignedToUserId','actedByUserId',
        'status','comments','assignedAt','actedAt'
    ];

    public function request()
    {
        return $this->belongsTo(ProductRequest::class, 'requestId');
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
