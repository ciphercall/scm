<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Project>
 */
class ProjectFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $company = Company::query()->first() ?? Company::query()->create(['nameEn' => $this->faker->company()]);

        return [
            'projectCode' => strtoupper($this->faker->unique()->lexify('PRJ???')),
            'projectName' => $this->faker->words(3, true),
            'projectNameBn' => null,
            'companyId' => $company->id,
            'sectorId' => null,
            'startDate' => $this->faker->date(),
            'endDate' => null,
            'budget' => $this->faker->randomFloat(2, 5000, 200000),
            'spent' => 0,
            'description' => $this->faker->sentence(),
            'status' => 'planning',
            'managerId' => null,
            'createdBy' => User::factory(),
        ];
    }
}
