<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoleApprovalCapability extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    public function role()
    {
        return $this->belongsTo(Role::class, 'roleId');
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