<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\TaxRule>
 */
class TaxRuleFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'taxCode' => strtoupper($this->faker->unique()->lexify('TAX???')),
            'taxName' => $this->faker->words(2, true),
            'taxNameBn' => null,
            'taxType' => $this->faker->randomElement(['vat', 'income_tax', 'customs', 'ait', 'excise', 'other']),
            'rate' => $this->faker->randomFloat(2, 1, 20),
            'isInclusive' => false,
            'categoryId' => null,
            'companyId' => null,
            'effectiveFrom' => now()->toDateString(),
            'effectiveTo' => null,
            'description' => $this->faker->sentence(),
            'status' => 'active',
            'createdBy' => User::factory(),
        ];
    }
}
