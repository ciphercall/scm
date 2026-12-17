<?php

namespace Database\Factories;

use App\Models\Company;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\SalesEndpoint>
 */
class SalesEndpointFactory extends Factory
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
            'endpointCode' => strtoupper($this->faker->unique()->lexify('SE???')),
            'endpointName' => $this->faker->company(),
            'companyId' => $company->id,
            'address' => $this->faker->address(),
            'status' => 'active',
        ];
    }
}
