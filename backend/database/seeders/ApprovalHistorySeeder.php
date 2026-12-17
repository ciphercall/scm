<?php

namespace Database\Seeders;

use App\Models\ApprovalHistory;
use Illuminate\Database\Seeder;

class ApprovalHistorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        ApprovalHistory::factory()->count(1)->create();
    }
}
