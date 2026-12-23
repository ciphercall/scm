<?php

$pcnsOrigin = env('PCNS_FRONTEND_ORIGIN');
if ($pcnsOrigin === null || $pcnsOrigin === '') {
    foreach (explode(',', (string) env('CORS_ALLOWED_ORIGINS', '')) as $candidate) {
        $candidate = trim($candidate);
        if ($candidate !== '' && $candidate !== '*') {
            $pcnsOrigin = $candidate;
            break;
        }
    }
}
if ($pcnsOrigin === null || $pcnsOrigin === '') {
    $pcnsOrigin = env('FRONTEND_URL', 'http://127.0.0.1:5173');
}

return [
    'enabled' => (bool) env('PCNS_ENABLED', false),
    'sandbox' => (bool) env('PCNS_SANDBOX', true),
    'app' => (string) env('PCNS_APP_CODE', 'scm'),
    'origin' => rtrim((string) $pcnsOrigin, '/'),
    'reverb_url' => env('PCNS_REVERB_URL'),
    'reverb_internal_url' => env('PCNS_REVERB_INTERNAL_URL', 'http://127.0.0.1:8080'),
];
