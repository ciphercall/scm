<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class UpazilaSeeder extends Seeder
{
    /**
     * Upsert upazilas by district_id + English name so re-seeding is safe.
     *
     * @return void
     */
    public function run()
    {
        $json = file_get_contents(public_path('location/bd-upazilas.json'));
        $data = json_decode($json, true);

        foreach ($data['upazilas'] as $upazila) {
            $existing = DB::table('upazilas')
                ->where('district_id', $upazila['district_id'])
                ->where('name', $upazila['name'])
                ->first();

            $payload = [
                'bn_name'     => $upazila['bn_name'],
                'updated_at'  => now(),
            ];

            if ($existing) {
                DB::table('upazilas')
                    ->where('id', $existing->id)
                    ->update($payload);
            } else {
                DB::table('upazilas')->insert(array_merge($payload, [
                    'district_id' => $upazila['district_id'],
                    'name'        => $upazila['name'],
                    'created_at'  => now(),
                ]));
            }
        }
    }
}
