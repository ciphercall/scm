<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Unit;
use App\Models\UomGroup;
use App\Models\UomGroupUnit;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class UomGroupSeeder extends Seeder
{
    public function run(): void
    {
        if (UomGroup::query()->exists()) {
            return;
        }

        $companyId = Company::query()->orderBy('id')->value('id');

        DB::transaction(function () use ($companyId) {
            $this->seedWeightGroup($companyId);
            $this->seedLengthGroup($companyId);
        });
    }

    private function seedWeightGroup(?int $companyId): void
    {
        $gram = $this->findUnit(['g', 'gram', 'grams']);
        $kg = $this->findUnit(['kg', 'kilogram', 'kilograms']);

        if (!$gram && !$kg) {
            return;
        }

        $reference = $gram ?? $kg;
        $group = UomGroup::create([
            'name' => 'Weight',
            'code' => 'WEIGHT',
            'referenceUnitId' => $reference->id,
            'companyId' => $companyId,
            'status' => 'active',
            'note' => 'Seeded weight conversion group (reference unit = smallest available).',
        ]);

        if ($gram) {
            UomGroupUnit::create([
                'uomGroupId' => $group->id,
                'unitId' => $gram->id,
                'conversionFactorToReference' => 1,
                'isActive' => true,
            ]);
        }

        if ($kg && (!$gram || $kg->id !== $gram->id)) {
            UomGroupUnit::create([
                'uomGroupId' => $group->id,
                'unitId' => $kg->id,
                'conversionFactorToReference' => $gram ? 1000 : 1,
                'isActive' => true,
            ]);
        }
    }

    private function seedLengthGroup(?int $companyId): void
    {
        $meter = $this->findUnit(['m', 'meter', 'metre', 'meters', 'metres']);
        $km = $this->findUnit(['km', 'kilometer', 'kilometre', 'kilometers', 'kilometres']);

        if (!$meter && !$km) {
            return;
        }

        $reference = $meter ?? $km;
        $group = UomGroup::create([
            'name' => 'Length',
            'code' => 'LENGTH',
            'referenceUnitId' => $reference->id,
            'companyId' => $companyId,
            'status' => 'active',
            'note' => 'Seeded length conversion group (reference unit = smallest available).',
        ]);

        if ($meter) {
            UomGroupUnit::create([
                'uomGroupId' => $group->id,
                'unitId' => $meter->id,
                'conversionFactorToReference' => 1,
                'isActive' => true,
            ]);
        }

        if ($km && (!$meter || $km->id !== $meter->id)) {
            UomGroupUnit::create([
                'uomGroupId' => $group->id,
                'unitId' => $km->id,
                'conversionFactorToReference' => $meter ? 1000 : 1,
                'isActive' => true,
            ]);
        }
    }

    private function findUnit(array $names): ?Unit
    {
        $normalized = array_map(static fn (string $name) => strtolower(trim($name)), $names);

        return Unit::query()
            ->where(function ($query) use ($normalized) {
                foreach ($normalized as $name) {
                    $query->orWhereRaw('LOWER(name) = ?', [$name]);
                }
            })
            ->orderBy('id')
            ->first();
    }
}
