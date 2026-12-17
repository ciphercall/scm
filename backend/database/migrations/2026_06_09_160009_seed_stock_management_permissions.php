<?php

use App\Models\Permission;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = [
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

        foreach ($permissions as $name) {
            Permission::query()->firstOrCreate(['name' => $name]);
        }
    }

    public function down(): void
    {
        Permission::query()->whereIn('name', [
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
        ])->delete();
    }
};
