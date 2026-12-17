<?php

use App\Models\Permission;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['qc_failed_item.read', 'qc_failed_item.return'] as $name) {
            Permission::query()->firstOrCreate(['name' => $name]);
        }
    }

    public function down(): void
    {
        Permission::query()->whereIn('name', [
            'qc_failed_item.read',
            'qc_failed_item.return',
        ])->delete();
    }
};
