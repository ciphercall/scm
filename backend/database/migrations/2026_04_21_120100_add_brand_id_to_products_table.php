<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('products', 'brandId')) {
            Schema::table('products', function (Blueprint $table) {
                $table->foreignId('brandId')->nullable()->after('brand')->constrained('brands')->nullOnDelete();
            });
        }

        if (!Schema::hasTable('brands')) {
            return;
        }

        $namesByKey = [];

        DB::table('products')
            ->select('brand')
            ->whereNotNull('brand')
            ->orderBy('id')
            ->get()
            ->each(function ($row) use (&$namesByKey) {
                $name = preg_replace('/\s+/', ' ', trim((string) $row->brand)) ?: trim((string) $row->brand);

                if ($name === '') {
                    return;
                }

                $key = strtolower($name);

                if (!array_key_exists($key, $namesByKey)) {
                    $namesByKey[$key] = $name;
                }
            });

        foreach ($namesByKey as $key => $name) {
            $brandId = DB::table('brands')
                ->whereRaw('LOWER(name) = ?', [$key])
                ->value('id');

            if (!$brandId) {
                $brandId = DB::table('brands')->insertGetId([
                    'name' => $name,
                    'contactNumber' => null,
                    'description' => null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            DB::table('products')
                ->whereRaw('LOWER(TRIM(brand)) = ?', [$key])
                ->update([
                    'brandId' => $brandId,
                    'brand' => $name,
                ]);
        }
    }

    public function down(): void
    {
        if (!Schema::hasColumn('products', 'brandId')) {
            return;
        }

        Schema::table('products', function (Blueprint $table) {
            $table->dropConstrainedForeignId('brandId');
        });
    }
};