<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\WarehouseType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class WarehouseTypeSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $user = User::query()->first();

        if (!$user) {
            $user = User::query()->create([
                'name' => 'System Admin',
                'username' => 'admin',
                'email' => 'admin@demo.local',
                'password' => Hash::make('password'),
                'status' => 1,
                'isSuperAdmin' => '1',
                'isAdmin' => '1',
                'isBanned' => '0',
            ]);
        }

        $types = [
            ['typeCode' => 'main', 'typeName' => 'Main Warehouse'],
            ['typeCode' => 'sub_store', 'typeName' => 'Sub Store'],
            ['typeCode' => 'local_sector', 'typeName' => 'Local Sector Store'],
            ['typeCode' => 'quarantine', 'typeName' => 'Quarantine'],
            ['typeCode' => 'scrap', 'typeName' => 'Scrap Location'],
            ['typeCode' => 'transit', 'typeName' => 'Transit'],
        ];

        foreach ($types as $type) {
            WarehouseType::query()->updateOrCreate(
                ['typeCode' => $type['typeCode']],
                [
                    'typeName' => $type['typeName'],
                    'typeNameBn' => null,
                    'description' => null,
                    'status' => 'active',
                    'createdBy' => $user->id,
                ]
            );
        }
    }
}
