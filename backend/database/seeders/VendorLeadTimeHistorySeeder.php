<?php

namespace Database\Seeders;

use App\Models\VendorLeadTimeHistory;
use Illuminate\Database\Seeder;

class VendorLeadTimeHistorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        VendorLeadTimeHistory::factory()->count(1)->create();
    }
}
