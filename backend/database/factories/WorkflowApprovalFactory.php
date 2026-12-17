<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\Workflow;
use App\Models\WorkflowStep;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\WorkflowApproval>
 */
class WorkflowApprovalFactory extends Factory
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
            'workflowStepId' => WorkflowStep::factory(),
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
            'documentId' => $this->faker->numberBetween(1, 1000),
            'documentNo' => strtoupper($this->faker->unique()->lexify('DOC???')),
            'stepOrder' => 1,
            'status' => 'pending',
            'assignedToUserId' => User::factory(),
            'actedByUserId' => null,
            'comments' => null,
            'assignedAt' => now(),
            'actedAt' => null,
            'dueAt' => null,
            'delegatedFromUserId' => null,
        ];
    }
}
