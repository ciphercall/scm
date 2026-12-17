<?php

namespace Database\Seeders;

use App\Models\TaxRule;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class TaxRuleSeeder extends Seeder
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

        $today = now()->toDateString();

        $rules = [
            ['taxCode' => 'VAT15', 'taxName' => 'VAT 15%', 'taxType' => 'vat', 'rate' => 15.00],
            ['taxCode' => 'VAT7_5', 'taxName' => 'VAT 7.5%', 'taxType' => 'vat', 'rate' => 7.50],
            ['taxCode' => 'AIT5', 'taxName' => 'AIT 5%', 'taxType' => 'ait', 'rate' => 5.00],
            ['taxCode' => 'CUST', 'taxName' => 'Customs Duty', 'taxType' => 'customs', 'rate' => 10.00],
        ];

        foreach ($rules as $rule) {
            TaxRule::query()->updateOrCreate(
                ['taxCode' => $rule['taxCode']],
                [
                    'taxName' => $rule['taxName'],
                    'taxNameBn' => null,
                    'taxType' => $rule['taxType'],
                    'rate' => $rule['rate'],
                    'isInclusive' => false,
                    'categoryId' => null,
                    'companyId' => null,
                    'effectiveFrom' => $today,
                    'effectiveTo' => null,
                    'description' => null,
                    'status' => 'active',
                    'createdBy' => $user->id,
                ]
            );
        }
    }
}
