<?php

namespace Database\Seeders;

use App\Models\ApprovalDelegation;
use Illuminate\Database\Seeder;

class ApprovalDelegationSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        ApprovalDelegation::factory()->count(1)->create();
    }
}
