<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use PHPOpenSourceSaver\JWTAuth\Contracts\JWTSubject;

class User extends Authenticatable implements JWTSubject
{
    use HasFactory, Notifiable;

    /** @var array<int, array<int, string>> */
    private static array $rolePermissionNamesCache = [];



    protected $guarded = [];


    protected $hidden = [
        'password',
        'remember_token',
    ];


    protected $casts = [
        'email_verified_at' => 'datetime',
    ];
//    public function employee(){
//        return $this->hasOne(Employee::class,'id','employee_id');
//    }
    public function roles()
    {
        return $this->hasMany(UserHasRoles::class, 'userId');
    }


    public function roles2() {
        return $this->belongsToMany(Role::class, 'user_has_roles', 'userId', 'roleId');
    }

    public function rolePermissionNames(): array
    {
        if (array_key_exists($this->id, self::$rolePermissionNamesCache)) {
            return self::$rolePermissionNamesCache[$this->id];
        }

        $roles = $this->relationLoaded('roles2')
            ? $this->roles2
            : $this->roles2()->with('permissions')->get();

        self::$rolePermissionNamesCache[$this->id] = collect($roles)
            ->flatMap(function ($role) {
                $permissions = $role->relationLoaded('permissions')
                    ? $role->permissions
                    : $role->permissions()->get();

                return collect($permissions)->pluck('name');
            })
            ->filter(fn ($permission) => is_string($permission) && $permission !== '')
            ->unique()
            ->values()
            ->all();

        return self::$rolePermissionNamesCache[$this->id];
    }

    public function hasRolePermission(string $permission): bool
    {
        $permission = trim($permission);

        if ($permission === '') {
            return false;
        }

        if ((bool) ($this->isSuperAdmin ?? false)) {
            return true;
        }

        return in_array($permission, $this->rolePermissionNames(), true);
    }

    public function sectors()
    {
        return $this->hasMany(UserManagesSectors::class, 'userId');
    }

    public function categories()
    {
        return $this->hasMany(UserManageProduct::class, 'userId');
    }

    public function approvalCapabilityAssignments()
    {
        return $this->hasMany(UserApprovalCapability::class, 'userId');
    }

    public function empSalesGroup()
    {
        return $this->hasOne(EmployeeSalesGroup::class, 'id', 'groupId');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function getJWTIdentifier()
    {
        return $this->getKey();
    }
    public function getJWTCustomClaims()
    {
        return [];
    }

}
