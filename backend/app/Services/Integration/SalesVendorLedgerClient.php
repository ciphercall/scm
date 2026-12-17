<?php

namespace App\Services\Integration;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * HTTP client for the SCM Accounts (sales) vendor payable ledger API.
 *
 * Endpoints (public, no auth — see SalesToScmController on the sales side):
 *   POST {base}/api/sales-to-scm/vendor-ledger            create ledger
 *   POST {base}/api/sales-to-scm/vendor-ledger/{vendorId} update ledger
 *     ({vendorId} is matched against account_ledger_name.partyId + partyType 'V')
 *
 * This client never throws: every method returns a result array and lets the
 * caller decide how to handle failure (vendor sync is best-effort).
 *
 * Vendor ledger create/update/delete only run on the live backend
 * (https://scm.ciphercall.dev). On local or any other URL they are skipped
 * and return `skipped: true`.
 *
 * Result shape: {ok: bool, status: int|null, message: string,
 *                data: array|null, not_found: bool, skipped: bool}
 *
 * @internal Subclasses may use the protected getJson()/postJson()/result()
 *           helpers for other public integration endpoints.
 */
class SalesVendorLedgerClient
{
    /**
     * Production failsafe — used when the env key is missing/empty or the
     * cached config predates the `services.sales` section, so the server
     * deployment never depends on .env being updated.
     */
    private const DEFAULT_BASE_URL = 'https://scm.ciphercall.dev';
    private const DEFAULT_TIMEOUT = 20;

    /**
     * The only host allowed to sync vendor ledgers.
     */
    private const LIVE_HOST = 'scm.ciphercall.dev';

    public function baseUrl(): string
    {
        return rtrim((string) (config('services.sales.base_url') ?: self::DEFAULT_BASE_URL), '/');
    }

    public function timeout(): int
    {
        return (int) (config('services.sales.timeout') ?: self::DEFAULT_TIMEOUT);
    }

    public function isConfigured(): bool
    {
        // `services.sales.enabled` may be absent in a stale cached config —
        // treat missing as enabled. Explicit opt-out: SALES_SYNC_ENABLED=false.
        $enabled = config('services.sales.enabled');

        return ($enabled === null ? true : (bool) $enabled) && $this->baseUrl() !== '';
    }

    /**
     * Vendor ledger sync only runs on the live backend.
     * Local / staging / any other URL is skipped.
     */
    public function isLiveEnvironment(): bool
    {
        $appHost = strtolower((string) parse_url((string) config('app.url'), PHP_URL_HOST));

        if ($appHost !== self::LIVE_HOST) {
            return false;
        }

        // In a web request, also verify the actual host being served.
        // (Console commands and queue workers have no real request, so app.url decides.)
        if (! app()->runningInConsole()) {
            return strtolower(request()->getHost()) === self::LIVE_HOST;
        }

        return true;
    }

    private function skippedNotLive(): array
    {
        return $this->result(
            ok: false,
            status: null,
            message: 'Vendor ledger sync skipped: not running on the live backend.',
            skipped: true,
        );
    }

    /**
     * POST /api/sales-to-scm/vendor-ledger
     *
     * @param  array{vendorId:int, vendorCode:string, vendorName:string, openingBalance:float|int}  $payload
     *
     * Deliberately no companyId — vendor payable ledgers are shared across
     * companies; only the transactions posted against them are company-scoped.
     */
    public function createVendorLedger(array $payload): array
    {
        if (! $this->isLiveEnvironment()) {
            return $this->skippedNotLive();
        }

        return $this->postJson('/api/sales-to-scm/vendor-ledger', $payload);
    }

    /**
     * POST /api/sales-to-scm/vendor-ledger/{vendorId}
     *
     * @param  array{vendorCode:string, vendorName:string, openingBalance:float|int}  $payload
     *
     * Deliberately no companyId — see createVendorLedger().
     */
    public function updateVendorLedger(int $vendorId, array $payload): array
    {
        if (! $this->isLiveEnvironment()) {
            return $this->skippedNotLive();
        }

        return $this->postJson('/api/sales-to-scm/vendor-ledger/' . $vendorId, $payload);
    }

    /**
     * DELETE /api/public/account-ledger-names/{ledgerId}
     *
     * Returns `blocked: true` when the ledger has transactions (409/422).
     * Returns `skipped: true` when not running on the live backend.
     */
    public function deleteVendorLedger(int $ledgerId): array
    {
        if (! $this->isLiveEnvironment()) {
            return $this->skippedNotLive() + [
                'blocked' => false,
            ];
        }

        $response = Http::timeout(15)->delete(
            rtrim($this->baseUrl(), '/') . "/api/public/account-ledger-names/{$ledgerId}"
        );

        return [
            'ok'        => $response->successful(),
            'not_found' => $response->status() === 404,
            'blocked'   => in_array($response->status(), [409, 422], true), // ledger has transactions
            'skipped'   => false,
            'status'    => $response->status(),
            'message'   => $response->json('message'),
        ];
    }

    /**
     * GET a public sales endpoint. Subclass helper.
     */
    protected function getJson(string $path, array $query = []): array
    {
        $base = $this->baseUrl();

        if ($base === '') {
            return $this->result(
                ok: false,
                status: null,
                message: 'SALES_API_BASE_URL is not configured; sales API request skipped.',
                skipped: true,
            );
        }

        try {
            $response = Http::timeout($this->timeout())
                ->acceptJson()
                ->get($base . $path, $query);
        } catch (Throwable $exception) {
            Log::warning('Sales API GET request failed to send', [
                'path' => $path,
                'error' => $exception->getMessage(),
            ]);

            return $this->result(
                ok: false,
                status: null,
                message: 'Sales API request failed: ' . $exception->getMessage(),
            );
        }

        return $this->parseResponse($response, 'Sales API GET request');
    }

    /**
     * POST a JSON payload to a public sales endpoint. Subclass helper.
     */
    protected function postJson(string $path, array $payload): array
    {
        $base = $this->baseUrl();

        if ($base === '') {
            return $this->result(
                ok: false,
                status: null,
                message: 'SALES_API_BASE_URL is not configured; sales API request skipped.',
                skipped: true,
            );
        }

        try {
            $response = Http::timeout($this->timeout())
                ->acceptJson()
                ->asJson()
                ->post($base . $path, $payload);
        } catch (Throwable $exception) {
            Log::warning('Sales API POST request failed to send', [
                'path' => $path,
                'error' => $exception->getMessage(),
            ]);

            return $this->result(
                ok: false,
                status: null,
                message: 'Sales API request failed: ' . $exception->getMessage(),
            );
        }

        return $this->parseResponse($response, 'Sales API POST request');
    }

    private function parseResponse($response, string $context): array
    {
        $body = $response->json();
        $message = is_array($body)
            ? (string) ($body['message'] ?? $body['error'] ?? '')
            : '';

        if ($response->successful() && is_array($body) && ($body['success'] ?? true) !== false && ($body['ok'] ?? true) !== false && !in_array($body['status'] ?? null, ['error', 'failed'], true)) {
            return $this->result(
                ok: true,
                status: $response->status(),
                message: $message !== '' ? $message : $context . ' succeeded.',
                data: is_array($body) ? (is_array($body['data'] ?? null) ? $body['data'] : null) : null,
            );
        }

        if ($message === '') {
            $message = 'Sales API returned HTTP ' . $response->status() . '.';
        }

        // Surface field-level validation errors (e.g. duplicate vendorCode).
        if (is_array($body['errors'] ?? null)) {
            $message .= ' ' . collect($body['errors'])->flatten()->implode(' ');
        }

        Log::warning('Sales API request rejected', [
            'context' => $context,
            'status' => $response->status(),
            'message' => trim($message),
        ]);

        return $this->result(
            ok: false,
            status: $response->status(),
            message: trim($message),
            data: is_array($body) ? (is_array($body['data'] ?? null) ? $body['data'] : null) : null,
            notFound: $response->status() === 404,
        );
    }

    protected function result(
        bool $ok,
        ?int $status,
        string $message,
        ?array $data = null,
        bool $notFound = false,
        bool $skipped = false
    ): array {
        return [
            'ok' => $ok,
            'status' => $status,
            'message' => $message,
            'data' => $data,
            'not_found' => $notFound,
            'skipped' => $skipped,
        ];
    }
}