<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ApprovalCapability extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'options' => 'array',
        'isActive' => 'boolean',
    ];

    public function roleAssignments()
    {
        return $this->hasMany(RoleApprovalCapability::class, 'approvalCapabilityId');
    }

    public function userAssignments()
    {
        return $this->hasMany(UserApprovalCapability::class, 'approvalCapabilityId');
    }
}