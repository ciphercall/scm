<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\FreightRule>
 */
class FreightRuleFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'ruleCode' => strtoupper($this->faker->unique()->lexify('FR???')),
            'ruleName' => $this->faker->words(2, true),
            'chargeType' => $this->faker->randomElement(['flat', 'percentage', 'weight_based', 'volume_based', 'per_unit']),
            'chargeValue' => $this->faker->randomFloat(2, 1, 500),
            'minOrderValue' => null,
            'maxWeight' => null,
            'vendorId' => null,
            'zoneId' => null,
            'companyId' => null,
            'description' => $this->faker->sentence(),
            'status' => 'active',
            'createdBy' => User::factory(),
        ];
    }
}
