<?php

namespace Database\Seeders;

use App\Models\PurchasePriceHistory;
use Illuminate\Database\Seeder;

class PurchasePriceHistorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        PurchasePriceHistory::factory()->count(1)->create();
    }
}
