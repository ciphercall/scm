<?php

use App\Models\Permission;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = collect(config('rbac_permissions.catalog', []))
            ->filter(fn ($permission) => is_string($permission) && str_starts_with($permission, 'dashboard_hub.'))
            ->unique()
            ->values();

        foreach ($permissions as $permission) {
            Permission::query()->firstOrCreate(['name' => $permission]);
        }
    }

    public function down(): void
    {
        Permission::query()
            ->where('name', 'like', 'dashboard_hub.%')
            ->delete();
    }
};
