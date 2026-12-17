<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Workflow>
 */
class WorkflowFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workflowCode' => strtoupper($this->faker->unique()->lexify('WF???')),
            'workflowName' => $this->faker->words(3, true),
            'documentType' => $this->faker->randomElement([
                'product_request',
                'purchase_requisition',
                'rfq',
                'purchase_order',
                'grn',
                'qc',
                'payment',
                'transfer',
                'wastage',
                'disposal',
                'material_issue',
                'material_return',
                'stock_adjustment',
                'vendor_return',
            ]),
            'companyId' => null,
            'description' => $this->faker->sentence(),
            'isActive' => true,
            'createdBy' => User::factory(),
        ];
    }
}
