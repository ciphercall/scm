<?php

namespace Database\Seeders;

use App\Models\WorkflowApproval;
use Illuminate\Database\Seeder;

class WorkflowApprovalSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        WorkflowApproval::factory()->count(1)->create();
    }
}
