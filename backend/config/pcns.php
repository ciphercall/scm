<?php

/*
|--------------------------------------------------------------------------
| PCNS — Peoples Chain Notification Service (project side)
|--------------------------------------------------------------------------
|
| Every project instance runs its own isolated PCNS Hub. This application is
| registered on that hub under its own app code, and every event_key /
| route_key exchanged with the hub is prefixed with that code:
|
|   generalized demo (scm) .... PCNS_APP_CODE=scm_demo -> scm_demo.purchase_order.approved
|   office SCM ................ PCNS_APP_CODE=scm      -> scm.purchase_order.approved
|
| Permissions never carry the app prefix: they live in the local RBAC tables
| (notification.manage plus <module>.<action>.notify per event).
|
*/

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

    // Master switch: when false the outbox never fills and the inbox proxy 503s.
    'enabled' => (bool) env('PCNS_ENABLED', false),

    // Sandbox writes outbox rows as status=sandbox and never calls the hub.
    'sandbox' => (bool) env('PCNS_SANDBOX', true),

    // Instance app code used to prefix every event_key / route_key.
    'app' => (string) env('PCNS_APP_CODE', 'scm_demo'),

    // Hub base URL (private network allowed over http only with allow_http).
    'url' => (string) env('PCNS_URL', 'http://127.0.0.1:8011'),

    // Service credential issued by the hub (pcns:provision-app).
    'key' => env('PCNS_KEY_ID'),
    'secret' => env('PCNS_SECRET'),

    // Browser-facing Reverb endpoint + public app key (never the hub secret).
    'reverb_url' => env('PCNS_REVERB_URL'),
    'reverb_key' => env('PCNS_REVERB_KEY'),

    // Browser origin the hub links are resolved against (deep-link guard).
    'origin' => rtrim((string) $pcnsOrigin, '/'),

    // Allow plain http hub URLs for private/internal deployments.
    'allow_http' => (bool) env('PCNS_ALLOW_HTTP', false),

];
