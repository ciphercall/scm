<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DistrictSeeder extends Seeder
{
    /**
     * Upsert Bangladesh districts by English name so existing IDs
     * (and zone_has_districts FKs) stay valid when names match.
     *
     * @return void
     */
    public function run()
    {
        $json = file_get_contents(public_path('location/bd-districts.json'));
        $data = json_decode($json, true);

        foreach ($data['districts'] as $district) {
            $existing = DB::table('districts')
                ->where('name', $district['name'])
                ->first();

            $payload = [
                'division_id' => $district['division_id'],
                'bn_name'     => $district['bn_name'],
                'lat'         => $district['lat'] ?: null,
                'long'        => $district['long'] ?: null,
                'updated_at'  => now(),
            ];

            if ($existing) {
                DB::table('districts')
                    ->where('id', $existing->id)
                    ->update($payload);
            } else {
                DB::table('districts')->insert(array_merge($payload, [
                    'name'       => $district['name'],
                    'created_at' => now(),
                ]));
            }
        }
    }
}
