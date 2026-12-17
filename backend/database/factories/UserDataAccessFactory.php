<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\UserDataAccess>
 */
class UserDataAccessFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'userId' => User::factory(),
            'accessType' => $this->faker->randomElement(['sector', 'zone', 'company', 'project']),
            'accessId' => $this->faker->numberBetween(1, 50),
            'canView' => true,
            'canCreate' => $this->faker->boolean(),
            'canEdit' => $this->faker->boolean(),
            'canDelete' => $this->faker->boolean(),
            'canApprove' => $this->faker->boolean(),
            'createdBy' => User::factory(),
        ];
    }
}
