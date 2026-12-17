<?php

namespace Database\Seeders;

use App\Models\SalesEndpoint;
use Illuminate\Database\Seeder;

class SalesEndpointSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        SalesEndpoint::factory()->count(1)->create();
    }
}
