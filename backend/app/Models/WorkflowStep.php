<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkflowStep extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    public function workflow(): BelongsTo
    {
        return $this->belongsTo(Workflow::class, 'workflowId');
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'roleId');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'userId');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'departmentId');
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }

    public function escalateTo(): BelongsTo
    {
        return $this->belongsTo(User::class, 'escalateToUserId');
    }

    public function getApprover(): ?Model
    {
        return match ($this->approverType) {
            'user' => $this->user,
            'role' => $this->role,
            'department_head' => DepartmentUser::query()
                ->where('departmentId', $this->departmentId)
                ->where('isHead', true)
                ->with('user')
                ->first()
                ?->user,
            'sector_head' => UserManagesSectors::query()
                ->where('sectorId', $this->sectorId)
                ->with('user')
                ->first()
                ?->user,
            'manager' => $this->sector && $this->sector->managerId
                ? User::query()->where('employeeId', $this->sector->managerId)->first()
                : null,
            default => $this->user,
        };
    }
}
