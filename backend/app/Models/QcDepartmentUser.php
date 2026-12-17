<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\Pivot;

class QcDepartmentUser extends Pivot
{
    protected $table = 'qc_department_users';

    protected $fillable = [
        'qcDepartmentId',
        'userId',
        'canInspect',
        'canApprove',
        'canManage',
        'assignedBy',
    ];

    protected $casts = [
        'canInspect' => 'boolean',
        'canApprove' => 'boolean',
        'canManage' => 'boolean',
    ];

    public function department()
    {
        return $this->belongsTo(QcDepartment::class, 'qcDepartmentId');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'userId');
    }

    public function assignedByUser()
    {
        return $this->belongsTo(User::class, 'assignedBy');
    }
}
