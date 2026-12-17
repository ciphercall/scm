<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;

class RbacBootstrapSeeder extends Seeder
{
    public function run(): void
    {
        $permissionIds = Permission::query()->pluck('id')->all();

        if (empty($permissionIds)) {
            return;
        }

        $adminRole = Role::query()->firstOrCreate([
            'roleName' => 'Admin',
        ]);

        $superAdminRole = Role::query()->firstOrCreate([
            'roleName' => 'Super Admin',
        ]);

        if (!$adminRole->permissions()->exists()) {
            $adminRole->permissions()->sync($permissionIds);
        }

        if (!$superAdminRole->permissions()->exists()) {
            $superAdminRole->permissions()->sync($permissionIds);
        }

        User::query()
            ->where('isAdmin', 1)
            ->each(function (User $user) use ($adminRole) {
                $user->roles2()->syncWithoutDetaching([$adminRole->id]);
            });

        User::query()
            ->where('isSuperAdmin', 1)
            ->each(function (User $user) use ($superAdminRole) {
                $user->roles2()->syncWithoutDetaching([$superAdminRole->id]);
            });
    }
}