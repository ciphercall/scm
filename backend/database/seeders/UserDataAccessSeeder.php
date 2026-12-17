<?php

namespace Database\Seeders;

use App\Models\UserDataAccess;
use Illuminate\Database\Seeder;

class UserDataAccessSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        UserDataAccess::factory()->count(1)->create();
    }
}
