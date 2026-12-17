<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Workflow;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class WorkflowSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $user = User::query()->first();

        if (!$user) {
            $user = User::query()->create([
                'name' => 'System Admin',
                'username' => 'admin',
                'email' => 'admin@demo.local',
                'password' => Hash::make('password'),
                'status' => 1,
                'isSuperAdmin' => '1',
                'isAdmin' => '1',
                'isBanned' => '0',
            ]);
        }

        $workflows = [
            [
                'workflowCode' => 'PR_REQ',
                'workflowName' => 'Product Request Workflow',
                'documentType' => 'product_request',
                'steps' => [
                    ['stepOrder' => 1, 'stepName' => 'Initial Review', 'approverType' => 'user', 'userId' => $user->id],
                    ['stepOrder' => 2, 'stepName' => 'Final Approval', 'approverType' => 'user', 'userId' => $user->id],
                ],
            ],
            [
                'workflowCode' => 'PR',
                'workflowName' => 'Purchase Requisition Workflow',
                'documentType' => 'purchase_requisition',
                'steps' => [
                    ['stepOrder' => 1, 'stepName' => 'Procurement Review', 'approverType' => 'user', 'userId' => $user->id],
                    ['stepOrder' => 2, 'stepName' => 'Finance Approval', 'approverType' => 'user', 'userId' => $user->id],
                ],
            ],
            [
                'workflowCode' => 'PO',
                'workflowName' => 'Purchase Order Workflow',
                'documentType' => 'purchase_order',
                'steps' => [
                    ['stepOrder' => 1, 'stepName' => 'PO Approval', 'approverType' => 'user', 'userId' => $user->id],
                ],
            ],
            [
                'workflowCode' => 'PAY',
                'workflowName' => 'Payment Workflow',
                'documentType' => 'payment',
                'steps' => [
                    ['stepOrder' => 1, 'stepName' => 'Payment Approval', 'approverType' => 'user', 'userId' => $user->id],
                ],
            ],
        ];

        foreach ($workflows as $workflowData) {
            $workflow = Workflow::query()->updateOrCreate(
                ['workflowCode' => $workflowData['workflowCode']],
                [
                    'workflowName' => $workflowData['workflowName'],
                    'documentType' => $workflowData['documentType'],
                    'companyId' => null,
                    'description' => null,
                    'isActive' => true,
                    'createdBy' => $user->id,
                ]
            );

            $workflow->steps()->delete();
            $workflow->steps()->createMany($workflowData['steps']);
        }
    }
}
