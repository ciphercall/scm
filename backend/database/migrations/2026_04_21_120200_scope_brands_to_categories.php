<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('brands')) {
            return;
        }

        if (!Schema::hasColumn('brands', 'categoryId')) {
            Schema::table('brands', function (Blueprint $table) {
                $table->foreignId('categoryId')->nullable()->after('id')->constrained('categories')->nullOnDelete();
            });
        }

        DB::statement('ALTER TABLE brands DROP CONSTRAINT IF EXISTS brands_name_unique');
        DB::statement('DROP INDEX IF EXISTS brands_category_name_index');

        $brands = DB::table('brands')
            ->select('id', 'name', 'contactNumber', 'description', 'created_at', 'updated_at', 'deleted_at')
            ->orderBy('id')
            ->get();

        foreach ($brands as $brand) {
            $categoryIds = DB::table('products')
                ->where('brandId', $brand->id)
                ->pluck('categoryId');

            $scopedCategoryIds = $categoryIds
                ->filter(static fn ($categoryId) => $categoryId !== null)
                ->map(static fn ($categoryId) => (int) $categoryId)
                ->unique()
                ->sort()
                ->values();

            if ($scopedCategoryIds->isEmpty()) {
                continue;
            }

            $hasUncategorizedProducts = $categoryIds->contains(static fn ($categoryId) => $categoryId === null);

            if ($hasUncategorizedProducts) {
                foreach ($scopedCategoryIds as $categoryId) {
                    $scopedBrandId = $this->findOrCreateScopedBrand($brand, $categoryId);

                    DB::table('products')
                        ->where('brandId', $brand->id)
                        ->where('categoryId', $categoryId)
                        ->update([
                            'brandId' => $scopedBrandId,
                            'brand' => $brand->name,
                        ]);
                }

                continue;
            }

            $primaryCategoryId = (int) $scopedCategoryIds->shift();

            DB::table('brands')
                ->where('id', $brand->id)
                ->update([
                    'categoryId' => $primaryCategoryId,
                    'updated_at' => now(),
                ]);

            foreach ($scopedCategoryIds as $categoryId) {
                $scopedBrandId = $this->findOrCreateScopedBrand($brand, (int) $categoryId);

                DB::table('products')
                    ->where('brandId', $brand->id)
                    ->where('categoryId', $categoryId)
                    ->update([
                        'brandId' => $scopedBrandId,
                        'brand' => $brand->name,
                    ]);
            }
        }

        Schema::table('brands', function (Blueprint $table) {
            $table->index(['categoryId', 'name'], 'brands_category_name_index');
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('brands')) {
            return;
        }

        $brandsByName = DB::table('brands')
            ->select('id', 'name')
            ->orderBy('id')
            ->get()
            ->groupBy(static fn ($brand) => strtolower(trim((string) $brand->name)));

        $brandsByName->each(function (Collection $group): void {
            $primary = $group->first();

            if (!$primary) {
                return;
            }

            $duplicateIds = $group
                ->slice(1)
                ->pluck('id')
                ->filter()
                ->values();

            if ($duplicateIds->isEmpty()) {
                return;
            }

            DB::table('products')
                ->whereIn('brandId', $duplicateIds->all())
                ->update([
                    'brandId' => $primary->id,
                    'brand' => $primary->name,
                ]);

            DB::table('brands')
                ->whereIn('id', $duplicateIds->all())
                ->delete();
        });

        DB::statement('DROP INDEX IF EXISTS brands_category_name_index');

        if (Schema::hasColumn('brands', 'categoryId')) {
            Schema::table('brands', function (Blueprint $table) {
                $table->dropConstrainedForeignId('categoryId');
            });
        }

        Schema::table('brands', function (Blueprint $table) {
            $table->unique('name');
        });
    }

    private function findOrCreateScopedBrand(object $brand, int $categoryId): int
    {
        $existingId = DB::table('brands')
            ->where('categoryId', $categoryId)
            ->whereRaw('LOWER(name) = ?', [strtolower(trim((string) $brand->name))])
            ->value('id');

        if ($existingId) {
            return (int) $existingId;
        }

        return (int) DB::table('brands')->insertGetId([
            'categoryId' => $categoryId,
            'name' => $brand->name,
            'contactNumber' => $brand->contactNumber,
            'description' => $brand->description,
            'created_at' => $brand->created_at,
            'updated_at' => now(),
            'deleted_at' => $brand->deleted_at,
        ]);
    }
};