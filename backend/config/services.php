<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'mailgun' => [
        'domain' => env('MAILGUN_DOMAIN'),
        'secret' => env('MAILGUN_SECRET'),
        'endpoint' => env('MAILGUN_ENDPOINT', 'api.mailgun.net'),
        'scheme' => 'https',
    ],

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'transport' => [
        'base_url' => env('TRANSPORT_API_BASE_URL', 'https://transport.ciphercall.dev'),
        'timeout' => (int) env('TRANSPORT_API_TIMEOUT', 20),
    ],

    'hrm' => [
        'base_url' => env('HRM_API_BASE_URL', 'https://hrm.ciphercall.dev'),
        'timeout' => (int) env('HRM_API_TIMEOUT', 60),
    ],


    'sms' => [
    'sender_id'   => env('SMS_SENDER_ID'),
    'demo_mode'   => env('SMS_DEMO_MODE', false),
    'test_number' => env('SMS_TEST_NUMBER'),
],

    // Public integration endpoints (routes/integration.php).
    // - user_id: users.id stamped on createdBy/requestedBy/approvedBy/issuedBy
    //   for API-created material issues. Defaults to the superadmin account.
    // - diesel_sector / diesel_product: the fixed issuing sector + product used
    //   by the vehicle stock-issue endpoint and the default product for the
    //   sector-stock endpoint (matched by name, not id).
    'integration' => [
        'user_id' => env('SCM_INTEGRATION_USER_ID'),
        'diesel_sector' => env('SCM_INTEGRATION_DIESEL_SECTOR', 'Diesel Store'),
        'diesel_product' => env('SCM_INTEGRATION_DIESEL_PRODUCT', 'Diesel'),
    ],

    // SCM Accounts (sales app) — vendor payable ledger sync.
    // Env vars are optional on the server: every key falls back to the
    // production default, so no .env update is required for the sync to work.
    // Disable explicitly with SALES_SYNC_ENABLED=false.
   'sales' => [
    'enabled' => filter_var(
        env('SALES_SYNC_ENABLED', true),
        FILTER_VALIDATE_BOOL
    ),

    'base_url' => env('SALES_API_BASE_URL')
        ?: 'https://sales.ciphercall.dev',

    'timeout' => (int) (env('SALES_API_TIMEOUT') ?: 20),

    // Optional explicit override. Leave unset in normal operation — the
    // sales-side companyId is now resolved per invoice from the invoice's
    // own companyId (see SalesAccountsClient::salesCompanyId()), not a
    // single hardcoded value. Only set SALES_COMPANY_ID if every invoice
    // must be posted under one fixed sales company regardless of its own
    // company.
    'company_id' => env('SALES_COMPANY_ID') !== null
        ? (int) env('SALES_COMPANY_ID')
        : null,

    // SCM -> Accounts Labour Bill API
    'labour_bill_path' => env(
        'SALES_LABOUR_BILL_PATH',
        '/api/sales/labour-details'
    ),

    // Voucher posted to the sales transactions table
    'voucher_type' => env('SALES_VOUCHER_TYPE')
        ?: 'purchase invoice',

    'tr_category' => env('SALES_TR_CATEGORY') ?: null,

    'purchase_head' => [
        'code' => env('SALES_PURCHASE_HEAD_CODE')
            ?: 'SCM-PURCHASE',

        'name' => env('SALES_PURCHASE_HEAD_NAME')
            ?: 'SCM Purchase',

        'class_id' => (int) (
            env('SALES_PURCHASE_HEAD_CLASS_ID') ?: 5
        ),

        'group_id' => (int) (
            env('SALES_PURCHASE_HEAD_GROUP_ID') ?: 8
        ),

        'sub_group_id' => (int) (
            env('SALES_PURCHASE_HEAD_SUB_GROUP_ID') ?: 11
        ),

        'nature' => env('SALES_PURCHASE_HEAD_NATURE')
            ?: 'Debit',

        'description' => env(
            'SALES_PURCHASE_HEAD_DESCRIPTION'
        ) ?: 'SCM purchase posting head',
    ],


// 'scrap_voucher_type' => env('SALES_SCRAP_VOUCHER_TYPE', 'scrap sale'),

//     // Fixed ledger id of the existing scrap sale income head (never created by SCM)
//     'scrap_sale_head_id' => env('SALES_SCRAP_HEAD_ID') !== null
//         ? (int) env('SALES_SCRAP_HEAD_ID')
//         : null,

//     // Fallback lookup by code, only if no fixed id is set (the head's code is now 3017)
//     'scrap_sale_head' => [
//         'code' => env('SALES_SCRAP_HEAD_CODE', 'SCM-SCRAP-SALE'),
//         'name' => 'SCM Scrap Sale',
//     ],

//     // Where dealer receivable ledgers live; used only to search them
//     'wastage_dealer_head' => [
//         'class_id' => 1,
//         'group_id' => 2,
//         'sub_group_id' => 2,
//         'nature' => 'Debit',
//         'description' => 'Receivable Account',
//         'partyType' => 'D',
//     ],

//     'scrap_timeout' => (int) (env('SALES_SCRAP_TIMEOUT') ?: 6),


    'scrap_voucher_type' => env('SALES_SCRAP_VOUCHER_TYPE', 'scrap sale'),

  
    'scrap_sale_head_ids' => env('SALES_SCRAP_HEAD_IDS', ''),

    // Where dealer receivable ledgers live; used only to search them
    'wastage_dealer_head' => [
        'class_id' => 1,
        'group_id' => 2,
        'sub_group_id' => 2,
        'nature' => 'Debit',
        'description' => 'Receivable Account',
        'partyType' => 'D',
    ],

    'scrap_timeout' => (int) (env('SALES_SCRAP_TIMEOUT') ?: 6),


    
    ],
    'sales_integration' => ['key' => env('SALES_INTEGRATION_KEY')],

];