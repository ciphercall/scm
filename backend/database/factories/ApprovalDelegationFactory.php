<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\ApprovalDelegation>
 */
class ApprovalDelegationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'fromUserId' => User::factory(),
            'toUserId' => User::factory(),
            'startDate' => now()->toDateString(),
            'endDate' => now()->addDays(7)->toDateString(),
            'reason' => $this->faker->sentence(),
            'documentTypes' => ['product_request'],
            'isActive' => true,
            'createdBy' => User::factory(),
        ];
    }
}
