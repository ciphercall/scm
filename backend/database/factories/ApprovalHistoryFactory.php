<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\WorkflowApproval;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\ApprovalHistory>
 */
class ApprovalHistoryFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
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
            'workflowApprovalId' => WorkflowApproval::factory(),
            'action' => $this->faker->randomElement(['submitted', 'approved', 'rejected', 'returned', 'escalated', 'delegated', 'cancelled']),
            'actionByUserId' => User::factory(),
            'comments' => $this->faker->sentence(),
            'previousData' => null,
            'ipAddress' => $this->faker->ipv4(),
            'userAgent' => $this->faker->userAgent(),
        ];
    }
}
