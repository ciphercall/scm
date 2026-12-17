<?php

use App\Models\Permission;
use App\Models\RoleHasPermissions;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $newPermission = 'quarantine.vehicle_stock_record';

        $permission = Permission::query()->firstOrCreate(
            ['name' => $newPermission],
            ['name' => $newPermission]
        );

        $existingPermissions = [
            'quarantine.create',
            'quarantine.update',
            'stock_custody.create',
        ];

        $roleIds = DB::table('role_has_permissions')
            ->distinct()
            ->select('roleId')
            ->whereIn('permissionId', function ($query) use ($existingPermissions) {
                $query->select('id')
                    ->from('permissions')
                    ->whereIn('name', $existingPermissions);
            })
            ->pluck('roleId')
            ->filter(fn ($id) => !is_null($id))
            ->unique()
            ->all();

        foreach ($roleIds as $roleId) {
            $exists = RoleHasPermissions::query()
                ->where('roleId', $roleId)
                ->where('permissionId', $permission->id)
                ->exists();

            if (! $exists) {
                RoleHasPermissions::query()->create([
                    'roleId' => $roleId,
                    'permissionId' => $permission->id,
                ]);
            }
        }
    }

    public function down(): void
    {
        $permission = Permission::query()
            ->where('name', 'quarantine.vehicle_stock_record')
            ->first();

        if ($permission) {
            RoleHasPermissions::query()
                ->where('permissionId', $permission->id)
                ->delete();
        }
    }
};
