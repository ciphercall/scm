<?php

return [

    'base_url' => env('HRM_BASE_URL', 'https://hrm.ciphercall.dev'),

    'token' => env('HRM_API_TOKEN', ''),

    'timeout' => (int) env('HRM_TIMEOUT', 60),

    'sync_enabled' => env('HRM_SECTOR_SYNC_ENABLED', true),

];
