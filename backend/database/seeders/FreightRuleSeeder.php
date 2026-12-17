<?php

namespace Database\Seeders;

use App\Models\FreightRule;
use Illuminate\Database\Seeder;

class FreightRuleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        FreightRule::factory()->count(1)->create();
    }
}
