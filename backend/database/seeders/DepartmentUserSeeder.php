<?php

namespace Database\Seeders;

use App\Models\DepartmentUser;
use Illuminate\Database\Seeder;

class DepartmentUserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        DepartmentUser::factory()->count(1)->create(['isHead' => true]);
    }
}
