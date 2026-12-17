<?php

$configuredOrigins = env('CORS_ALLOWED_ORIGINS');
$allowedOrigins = [];

if ($configuredOrigins !== null && $configuredOrigins !== '') {
    $allowedOrigins = array_values(array_filter(array_map(
        static fn (string $origin) => rtrim(trim($origin), '/'),
        explode(',', (string) $configuredOrigins)
    )));
}

if ($allowedOrigins === [] && env('FRONTEND_URL')) {
    $allowedOrigins = [rtrim((string) env('FRONTEND_URL'), '/')];
}

if ($allowedOrigins === []) {
    $allowedOrigins = ['*'];
}

$configuredPatterns = env('CORS_ALLOWED_ORIGIN_PATTERNS');
$allowedOriginsPatterns = [];

if ($configuredPatterns !== null && $configuredPatterns !== '') {
    $allowedOriginsPatterns = array_values(array_filter(array_map(
        static fn (string $pattern) => trim($pattern),
        explode(',', (string) $configuredPatterns)
    )));
}

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Here you may configure your settings for cross-origin resource sharing
    | or "CORS". This determines what cross-origin operations may execute
    | in web browsers. You are free to adjust these settings as needed.
    |
    | To learn more: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => $allowedOriginsPatterns,

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
