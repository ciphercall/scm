<?php

return [
    'catalog' => [
        [
            'key' => 'vendor_payment.approval_limit',
            'label' => 'Vendor Payment Approval Limit',
            'description' => 'Maximum supplier-invoice payment amount a user can record when payable approval is granted.',
            'parent_permission' => 'payable_queue.approve',
            'value_type' => 'decimal',
            'aggregation_strategy' => 'max',
            'scope_type' => 'company',
            'options' => [
                'min' => 0,
                'step' => 0.01,
                'placeholder' => 'Enter approval limit amount',
            ],
            'is_active' => true,
        ],
    ],
];