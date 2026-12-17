<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\Workflow;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\WorkflowStep>
 */
class WorkflowStepFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workflowId' => Workflow::factory(),
            'stepOrder' => $this->faker->numberBetween(1, 5),
            'stepName' => $this->faker->words(2, true),
            'approverType' => 'user',
            'roleId' => null,
            'userId' => User::factory(),
            'departmentId' => null,
            'sectorId' => null,
            'categoryId' => null,
            'amountThreshold' => null,
            'amountCeiling' => null,
            'canSkip' => false,
            'requiresComment' => false,
            'timeoutHours' => null,
            'escalateToUserId' => null,
            'isActive' => true,
        ];
    }
}
