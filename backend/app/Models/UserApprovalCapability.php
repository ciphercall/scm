<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserApprovalCapability extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    public function user()
    {
        return $this->belongsTo(User::class, 'userId');
    }

    public function approvalCapability()
    {
        return $this->belongsTo(ApprovalCapability::class, 'approvalCapabilityId');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }
}