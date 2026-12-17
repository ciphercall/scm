<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Sector;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class Batch18SmokeSeeder extends Seeder
{
    public function run(): void
    {
        $company = Company::query()->firstOrCreate([
            'nameEn' => 'Demo Local Smoke Company',
        ]);

        Sector::query()->firstOrCreate(
            [
                'companyId' => $company->id,
                'name' => 'Main Store',
            ],
            [
                'status' => 'approved',
            ]
        );

        $user = User::query()->firstOrCreate(
            [
                'email' => 'admin@demo.local',
            ],
            [
                'name' => 'Local Admin',
                'username' => 'admin',
                'password' => Hash::make('password'),
                'status' => 1,
                'isBanned' => 0,
                'email_verified_at' => now(),
            ]
        );

        $user->forceFill([
            'name' => 'Local Admin',
            'username' => 'admin',
            'password' => Hash::make('password'),
            'status' => 1,
            'isBanned' => 0,
        ])->save();

        Vendor::query()->firstOrCreate(
            [
                'vendor_code' => 'VEND-SMOKE-001',
            ],
            [
                'company_id' => $company->id,
                'legal_name' => 'Smoke Vendor',
                'display_name' => 'Smoke Vendor',
                'status' => 'active',
                'approval_status' => 'approved',
                'created_by' => $user->id,
            ]
        );
    }
}