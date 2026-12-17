<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class QcDepartment extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'qc_departments';

    protected $fillable = [
        'code',
        'name',
        'nameBn',
        'description',
        'icon',
        'color',
        'isActive',
        'createdBy',
        'updatedBy',
        'submittedBy',
        'approvedBy',
    ];

    protected $casts = [
        'isActive' => 'boolean',
    ];

    /* ─── Relations ──────────────────────────────── */

    public function categories()
    {
        return $this->belongsToMany(Category::class, 'qc_department_categories', 'qcDepartmentId', 'categoryId')
                    ->withTimestamps();
    }

    public function users()
    {
        return $this->belongsToMany(User::class, 'qc_department_users', 'qcDepartmentId', 'userId')
                    ->withPivot('canInspect', 'canApprove', 'canManage', 'assignedBy')
                    ->withTimestamps();
    }

    public function inspections()
    {
        return $this->hasMany(QcInspection::class, 'qcDepartmentId');
    }

    public function parameters()
    {
        return $this->hasMany(QcParameter::class, 'qcDepartmentId');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter()
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function approver()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    /* ─── Helpers ────────────────────────────────── */

    public function activate(): void
    {
        $this->update(['isActive' => true]);
    }

    public function deactivate(): void
    {
        $this->update(['isActive' => false]);
    }

    /**
     * Resolve the department for a given category.
     */
    public static function forCategory(int $categoryId): ?self
    {
        return static::query()
            ->where('isActive', true)
            ->whereHas('categories', fn ($q) => $q->where('categories.id', $categoryId))
            ->first();
    }

    /**
     * Check if a user belongs to this department.
     */
    public function hasUser(int $userId): bool
    {
        return $this->users()->where('users.id', $userId)->exists();
    }

    /**
     * Check if a user can inspect within this department.
     */
    public function userCanInspect(int $userId): bool
    {
        return $this->users()
            ->where('users.id', $userId)
            ->wherePivot('canInspect', true)
            ->exists();
    }

    /**
     * Check if a user can approve within this department.
     */
    public function userCanApprove(int $userId): bool
    {
        return $this->users()
            ->where('users.id', $userId)
            ->wherePivot('canApprove', true)
            ->exists();
    }
}
