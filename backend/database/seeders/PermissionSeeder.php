<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\RoleHasPermissions;
use Illuminate\Database\Seeder;

class PermissionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $permissions = collect(config('rbac_permissions.catalog', []))
            ->filter(fn ($permission) => is_string($permission) && trim($permission) !== '')
            ->map(fn ($permission) => trim($permission))
            ->unique()
            ->sort()
            ->values();

        foreach ($permissions as $permission) {
            Permission::query()->firstOrCreate(['name' => $permission]);
        }

        if ($permissions->isEmpty()) {
            return;
        }

        $stalePermissions = Permission::query()
            ->whereNotIn('name', $permissions->all())
            ->get(['id']);

        if ($stalePermissions->isEmpty()) {
            return;
        }

        $staleIds = $stalePermissions->pluck('id');

        RoleHasPermissions::query()
            ->whereIn('permissionId', $staleIds)
            ->delete();

        Permission::query()
            ->whereIn('id', $staleIds)
            ->delete();
    }
}
