<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class CountrySeeder extends Seeder
{
    /**
     * Upsert countries by ISO code so re-seeding is safe.
     *
     * @return void
     */
    public function run()
    {
        $json = file_get_contents(public_path('location/country.json'));
        $data = json_decode($json, true);

        foreach ($data['countries'] as $country) {
            $existing = DB::table('countries')
                ->where('code', $country['code'])
                ->first();

            $payload = [
                'name'       => $country['name'],
                'updated_at' => now(),
            ];

            if ($existing) {
                DB::table('countries')
                    ->where('id', $existing->id)
                    ->update($payload);
            } else {
                DB::table('countries')->insert(array_merge($payload, [
                    'code'       => $country['code'],
                    'created_at' => now(),
                ]));
            }
        }
    }
}
