<?php

namespace App\Http\Middleware;

use Illuminate\Http\Middleware\TrustProxies as Middleware;
use Illuminate\Http\Request;

class TrustProxies extends Middleware
{
    /**
     * The trusted proxies for this application.
     *
     * @var array<int, string>|string|null
     */
    protected $proxies;

    /**
     * The headers that should be used to detect proxies.
     *
     * @var int
     */
    protected $headers =
        Request::HEADER_X_FORWARDED_FOR |
        Request::HEADER_X_FORWARDED_HOST |
        Request::HEADER_X_FORWARDED_PORT |
        Request::HEADER_X_FORWARDED_PROTO |
        Request::HEADER_X_FORWARDED_PREFIX |
        Request::HEADER_X_FORWARDED_AWS_ELB;

    public function __construct()
    {
        $this->proxies = $this->normalizeTrustedProxies(config('app.trusted_proxies'));
    }

    /**
     * @param  mixed  $raw
     * @return array<int, string>|string|null
     */
    protected function normalizeTrustedProxies($raw): array|string|null
    {
        if ($raw === null || $raw === '') {
            return null;
        }

        if ($raw === '*') {
            return '*';
        }

        if (is_array($raw)) {
            return array_values(array_filter(array_map('strval', $raw)));
        }

        $parts = array_filter(array_map('trim', explode(',', (string) $raw)));

        return $parts === [] ? null : array_values($parts);
    }
}
