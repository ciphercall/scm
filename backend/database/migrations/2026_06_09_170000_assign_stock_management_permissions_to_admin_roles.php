<?php

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    private array $permissionNames = [
        'stock_custody.create',
        'stock_custody.read',
        'stock_custody.return',
        'stock_custody.update',
        'sector_stock.adjust',
        'sector_stock.read',
        'sector_stock.update',
        'vehicle.create',
        'vehicle.read',
        'vehicle.update',
    ];

    public function up(): void
    {
        $permissionIds = Permission::query()
            ->whereIn('name', $this->permissionNames)
            ->pluck('id')
            ->all();

        if (empty($permissionIds)) {
            return;
        }

        $roles = Role::query()
            ->whereIn('roleName', ['Admin', 'Super Admin'])
            ->get();

        foreach ($roles as $role) {
            $role->permissions()->syncWithoutDetaching($permissionIds);
        }
    }

    public function down(): void
    {
        $permissionIds = Permission::query()
            ->whereIn('name', $this->permissionNames)
            ->pluck('id')
            ->all();

        if (empty($permissionIds)) {
            return;
        }

        Role::query()
            ->whereIn('roleName', ['Admin', 'Super Admin'])
            ->each(function (Role $role) use ($permissionIds) {
                $role->permissions()->detach($permissionIds);
            });
    }
};
