<?php

return [
    'cache_ttl_default' => 60,
    'max_date_span_days' => 366,
    'date_presets' => [
        ['key' => 'today', 'label' => 'Today', 'days' => 0],
        ['key' => 'last_3_days', 'label' => 'Last 3 days', 'days' => 2],
        ['key' => 'last_7_days', 'label' => 'Last 7 days', 'days' => 6],
        ['key' => 'last_15_days', 'label' => 'Last 15 days', 'days' => 14],
        ['key' => 'last_30_days', 'label' => 'Last 30 days', 'days' => 29],
    ],
    'legacy_permission_map' => [
        'scm_dashboard.read' => [
            'tabs' => ['overview'],
            'sections' => [
                'overview.summary_cards',
                'overview.pipeline_chart',
                'overview.activity_table',
            ],
        ],
        'stock.read' => [
            'tabs' => ['inventory'],
            'sections' => [
                'inventory.summary_cards',
                'inventory.value_chart',
                'inventory.sector_table',
                'inventory.expiring_table',
            ],
        ],
        'accDashboard.read' => [
            'tabs' => ['accounts'],
            'sections' => [
                'accounts.summary_cards',
                'accounts.bank_flow_chart',
                'accounts.monthly_trend_chart',
                'accounts.dealer_balance_table',
            ],
        ],
        'scm_report.read' => [
            'tabs' => ['reports'],
            'sections' => [
                'reports.summary_cards',
                'reports.compliance_chart',
                'reports.summary_table',
            ],
        ],
    ],
    'tabs' => [
        'overview' => [
            'label' => 'Overview',
            'icon' => 'heroicons-outline:home',
            'tab_permission' => 'dashboard_hub.tab.overview',
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.overview.summary_cards', 'cache_ttl' => 30],
                'pipeline_chart' => ['permission' => 'dashboard_hub.section.overview.pipeline_chart', 'cache_ttl' => 60],
                'activity_table' => ['permission' => 'dashboard_hub.section.overview.activity_table', 'cache_ttl' => 30],
            ],
        ],
        'procurement' => [
            'label' => 'Procurement',
            'icon' => 'heroicons-outline:shopping-cart',
            'tab_permission' => 'dashboard_hub.tab.procurement',
            'tab_gate_permissions' => [
                'product_request.read',
                'purchase_requisition.read',
                'rfq.read',
                'quotation.read',
                'purchase_order.read',
            ],
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.procurement.summary_cards', 'cache_ttl' => 60],
                'pipeline_chart' => ['permission' => 'dashboard_hub.section.procurement.pipeline_chart', 'cache_ttl' => 60],
                'pending_table' => ['permission' => 'dashboard_hub.section.procurement.pending_table', 'cache_ttl' => 30],
            ],
        ],
        'receiving' => [
            'label' => 'Receiving & QC',
            'icon' => 'heroicons-outline:clipboard-document-check',
            'tab_permission' => 'dashboard_hub.tab.receiving',
            'tab_gate_permissions' => ['qc_inspection.read', 'grn.read', 'supplier_invoice.read'],
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.receiving.summary_cards', 'cache_ttl' => 60],
                'outcomes_chart' => ['permission' => 'dashboard_hub.section.receiving.outcomes_chart', 'cache_ttl' => 60],
                'backlog_table' => ['permission' => 'dashboard_hub.section.receiving.backlog_table', 'cache_ttl' => 30],
            ],
        ],
        'inventory' => [
            'label' => 'Inventory',
            'icon' => 'heroicons-outline:cube',
            'tab_permission' => 'dashboard_hub.tab.inventory',
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.inventory.summary_cards', 'cache_ttl' => 90],
                'value_chart' => ['permission' => 'dashboard_hub.section.inventory.value_chart', 'cache_ttl' => 90],
                'sector_table' => ['permission' => 'dashboard_hub.section.inventory.sector_table', 'cache_ttl' => 90],
                'expiring_table' => ['permission' => 'dashboard_hub.section.inventory.expiring_table', 'cache_ttl' => 90],
            ],
        ],
        'production' => [
            'label' => 'Production',
            'icon' => 'heroicons-outline:cog-6-tooth',
            'tab_permission' => 'dashboard_hub.tab.production',
            'tab_gate_permissions' => ['work_order.read', 'bom.read'],
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.production.summary_cards', 'cache_ttl' => 60],
                'output_chart' => ['permission' => 'dashboard_hub.section.production.output_chart', 'cache_ttl' => 60],
                'work_orders_table' => ['permission' => 'dashboard_hub.section.production.work_orders_table', 'cache_ttl' => 30],
            ],
        ],
        'recovery' => [
            'label' => 'Loss & Recovery',
            'icon' => 'heroicons-outline:arrow-path',
            'tab_permission' => 'dashboard_hub.tab.recovery',
            'tab_gate_permissions' => ['repair_order.read', 'wastage.read', 'quarantine.read', 'vendor_return.read'],
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.recovery.summary_cards', 'cache_ttl' => 60],
                'status_chart' => ['permission' => 'dashboard_hub.section.recovery.status_chart', 'cache_ttl' => 60],
                'exceptions_table' => ['permission' => 'dashboard_hub.section.recovery.exceptions_table', 'cache_ttl' => 30],
            ],
        ],
        'accounts' => [
            'label' => 'Accounts',
            'icon' => 'heroicons-outline:banknotes',
            'tab_permission' => 'dashboard_hub.tab.accounts',
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.accounts.summary_cards', 'cache_ttl' => 60],
                'bank_flow_chart' => ['permission' => 'dashboard_hub.section.accounts.bank_flow_chart', 'cache_ttl' => 60],
                'monthly_trend_chart' => ['permission' => 'dashboard_hub.section.accounts.monthly_trend_chart', 'cache_ttl' => 60],
                'dealer_balance_table' => ['permission' => 'dashboard_hub.section.accounts.dealer_balance_table', 'cache_ttl' => 60],
            ],
        ],
        'reports' => [
            'label' => 'Reports & Compliance',
            'icon' => 'heroicons-outline:document-chart-bar',
            'tab_permission' => 'dashboard_hub.tab.reports',
            'sections' => [
                'summary_cards' => ['permission' => 'dashboard_hub.section.reports.summary_cards', 'cache_ttl' => 30],
                'compliance_chart' => ['permission' => 'dashboard_hub.section.reports.compliance_chart', 'cache_ttl' => 30],
                'summary_table' => ['permission' => 'dashboard_hub.section.reports.summary_table', 'cache_ttl' => 30],
            ],
        ],
    ],
];
